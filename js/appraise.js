import { FACTIONS } from './houses.js';
import { matchVariant } from './prices.js';
import { normName } from './parse.js';

const MAX_LOOKUPS = 25; // remote name lookups per appraisal

function byName(house, name) {
  const hit = house.names.get(normName(name));
  return hit && { id: hit.id, key: hit.key };
}

// Returns { row fields } for an item id and variant. key: null = the paste did not say which variant.
function priceOf(house, id, key, bonus = []) {
  const item = house.items.get(id);
  if (!item) return { status: 'unlisted' };
  const shared = { name: item.name, q: item.q, sold: item.sold };
  const keys = [...item.variants.keys()];
  if (key == null && bonus.length) {
    key = matchVariant(bonus, keys);
    // Bonus ids that match no listed variant: a plain listing still applies, another suffix does not.
    if (key == null) key = item.variants.has('') ? '' : undefined;
    if (key === undefined) return { ...shared, status: 'unlisted' };
  }
  if (key == null && item.variants.has('')) key = '';
  if (key != null) {
    const v = item.variants.get(key);
    return v ? { ...shared, key, name: v.name ?? item.name, price: v.price, listed: v.listed, n: v.n, status: 'ok' }
             : { ...shared, key, status: 'unlisted' };
  }
  const [cheapest, v] = [...item.variants].sort((a, b) => a[1].price.min - b[1].price.min)[0];
  return { ...shared, key: `any:${cheapest}`, price: v.price, listed: v.listed, n: v.n, status: 'ok', guess: v.name };
}

export async function appraise(entries, market, prices) {
  const house = await prices.load(market);
  const rows = new Map(), unknown = [];
  let lookups = 0, lookupFailed = false;

  const search = async (name) => {
    if (lookups >= MAX_LOOKUPS || lookupFailed) return [];
    lookups++;
    try { return await prices.search(name); } catch { lookupFailed = true; return []; }
  };
  // Not listed here: ask by name across every house, then without an "of the Bear" style ending.
  const lookUp = async (cands) => {
    let suggest = null;
    for (const c of cands.slice().reverse()) {
      const found = await search(c.name);
      const exact = found.find((f) => normName(f.name) === normName(c.name));
      if (exact) return { item: exact, qty: c.qty };
      suggest ??= found[0]?.name ?? null;
      const cut = c.name.search(/ of (?!.* of )/i);
      if (cut > 0) {
        const base = c.name.slice(0, cut);
        const b = (await search(base)).find((f) => normName(f.name) === normName(base));
        if (b) return { item: { ...b, name: c.name }, qty: c.qty };
      }
    }
    return { suggest };
  };

  for (const e of entries) {
    let found = null;
    for (const c of e.candidates) {
      if (c.id != null) {
        found = { id: c.id, qty: c.qty, ...priceOf(house, c.id, null, c.bonus) };
        if (e.label && !found.guess) found.name = e.label;
      } else {
        const hit = byName(house, c.name);
        if (hit) found = { id: hit.id, qty: c.qty, ...priceOf(house, hit.id, hit.key) };
      }
      if (found) break;
    }
    if (!found) {
      const r = await lookUp(e.candidates.filter((c) => c.name));
      if (!r.item) { unknown.push({ raw: e.raw.slice(0, 200), suggest: r.suggest ?? null }); continue; }
      found = { ...r.item, qty: r.qty, status: 'unlisted' };
    }
    if (!found.qty) continue;
    if (e.bound) Object.assign(found, { status: 'bound', price: undefined, guess: undefined });
    const key = `${found.id}|${found.key ?? normName(found.name ?? '')}|${found.status}`;
    const row = rows.get(key);
    if (row) { row.qty += found.qty; row.vendor ??= e.vendor; continue; }
    const { id, name, q, qty, price, listed, n, sold, status, guess } = found;
    rows.set(key, { id, name: name ?? `Item ${id}`, q, qty, price, listed, n, sold, status, guess, vendor: e.vendor });
  }

  const notes = [...house.notes];
  if (house.stale) notes.push('Umbral Market is not answering, so these are the last prices saved.');
  return {
    market, cut: FACTIONS[market.faction].cut, updatedAt: house.updatedAt,
    notes, rows: [...rows.values()], unknown,
  };
}
