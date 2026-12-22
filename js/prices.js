// Reads one auction house at a time from Umbral Market's free feed of Blizzard's data.
// Their rules: about one request per house per hour, a visible credit link, no resale.
// Blizzard's own API cannot be used here: it needs a secret key, and everything on a static site is public.
import { REALMS } from './houses.js';
import { normName } from './parse.js';

const API = 'https://umbralmarket.com/api/forever/v1';
const TTL = 3600e3;
const STORE = 'coinpurse-prices-v1';
const memory = new Map(), searches = new Map();

// The browser's Cache storage keeps a copy between visits. It can be missing or blocked, which is fine.
async function readSaved(url) {
  try { return await (await (await caches.open(STORE)).match(url))?.json() ?? null; } catch { return null; }
}
async function save(url, record) {
  try { await (await caches.open(STORE)).put(url, new Response(JSON.stringify(record))); } catch { /* private mode or full */ }
}

export function matchVariant(bonus, keys) {
  const have = new Set(bonus.map(String));
  let best = null, size = 0;
  for (const key of keys) {
    const parts = key.split(/\D+/).filter(Boolean);
    if (parts.length > size && parts.every((p) => have.has(p))) { best = key; size = parts.length; }
  }
  return best;
}

export function indexHouse(body, fetchedAt) {
  if (!Array.isArray(body?.fields) || !Array.isArray(body?.rows)) throw new Error('unexpected data format');
  const col = Object.fromEntries(body.fields.map((f, i) => [f, i]));
  for (const f of ['id', 'bkey', 'sfx', 'name', 'minp', 'mkt', 'med', 'qty']) if (!(f in col)) throw new Error(`"${f}" is missing from the data`);
  const items = new Map(), names = new Map();
  for (const r of body.rows) {
    const id = r[col.id], key = String(r[col.bkey] ?? ''), sfx = r[col.sfx] || '';
    let item = items.get(id);
    if (!item) items.set(id, item = { id, name: r[col.name], q: r[col.q], sold: r[col.sold_per_day] ?? null, variants: new Map() });
    const full = sfx ? `${item.name} ${sfx}` : item.name;
    item.variants.set(key, { name: full, price: { min: r[col.minp], mkt: r[col.mkt], med: r[col.med] }, listed: r[col.qty], n: r[col.n] });
    if (!names.has(normName(item.name))) names.set(normName(item.name), { id, key: null });
    if (sfx) names.set(normName(full), { id, key });
  }
  const updated = body.updated ?? body.ts ?? null;
  return { items, names, updatedAt: updated ? updated * 1000 : fetchedAt, fetchedAt, notes: [] };
}

// No custom headers: they would turn this into a preflighted request.
async function get(url) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(60e3) }); }
  catch { throw new Error('no answer from Umbral Market'); }
  if (res.status === 429) throw new Error('too many requests, wait a minute');
  if (!res.ok) throw new Error(`Umbral Market answered with error ${res.status}`);
  return res.json();
}

export const prices = {
  async load({ region, realm, faction }) {
    const url = `${API}/items?region=${region}&set=${REALMS[realm].set}&faction=${faction}`;
    const fresh = (h) => h && Date.now() - h.fetchedAt < TTL;
    let house = memory.get(url);
    if (fresh(house)) return house;
    if (!house) {
      const saved = await readSaved(url);
      try { if (saved) memory.set(url, house = indexHouse(saved.body, saved.fetchedAt)); } catch { /* old format */ }
      if (fresh(house)) return house;
    }
    try {
      const body = await get(url), fetchedAt = Date.now();
      house = indexHouse(body, fetchedAt);
      memory.set(url, house);
      save(url, { fetchedAt, body });
      return house;
    } catch (e) {
      if (house) return { ...house, stale: true };
      throw e;
    }
  },
  // Finds items that are not listed in the chosen house but are in another one.
  async search(name) {
    const key = normName(name);
    if (!searches.has(key)) searches.set(key, (await get(`${API}/search?q=${encodeURIComponent(key)}&limit=5`)).items ?? []);
    return searches.get(key);
  },
};
