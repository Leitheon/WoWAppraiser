// Works out volume and price changes for every item in one auction house. No page code here.
import { categoriesOf } from './categories.js';
export const PERIODS = [1, 7, 14, 30];
const DAY = 86400;

// Keeps only what the pages need: market value and units listed for the last 31 days.
export function trimHistory(body) {
  const mkt = body?.fields?.indexOf('mkt'), qty = body?.fields?.indexOf('qty');
  if (!Array.isArray(body?.days) || !body.items || !(mkt >= 0) || !(qty >= 0)) throw new Error('unexpected history format');
  const from = Math.max(0, body.days.length - 32), items = {};
  for (const [id, days] of Object.entries(body.items)) items[id] = days.slice(from).map((d) => d && [d[mkt], d[qty]]);
  return { days: body.days.slice(from), items };
}

// Items sold with random endings ("of the Bear") have no whole-house history, so they are left out.
export function buildRows(house, history) {
  const today = Math.floor(house.updatedAt / 1000 / DAY) * DAY;
  const at = new Map(history.days.map((d, i) => [d, i]));
  const rows = [];
  for (const item of house.items.values()) {
    const v = item.variants.get(''), past = history.items[item.id];
    if (!v || !past || !v.price.mkt) continue;
    const now = v.price.mkt;
    const day = (ago) => past[at.get(today - ago * DAY)] ?? null;
    const change = {}, wasListed = {};
    for (const p of PERIODS) {
      const then = day(p);
      wasListed[p] = then?.[1] ?? 0;
      change[p] = p === 1 && v.chg24 != null ? v.chg24 : then?.[0] ? (now / then[0] - 1) * 100 : null;
    }
    const series = [];
    for (let ago = 30; ago > 0; ago--) series.push({ t: today - ago * DAY, price: day(ago)?.[0] ?? null });
    series.push({ t: null, price: now }); // null = now
    const seen = series.filter((s) => s.price != null).map((s) => s.price), lo = Math.min(...seen), hi = Math.max(...seen);
    const place = hi > lo ? (now - lo) / (hi - lo) : null; // 0 = at its 30 day low, 1 = at its high
    rows.push({ place, cats: categoriesOf(item.cls, item.sub), id: item.id, name: item.name, q: item.q, price: now, listed: v.listed, sold: item.sold, change, wasListed, series });
  }
  return rows;
}

export const inCategory = (rows, key) => (key === 'all' ? rows : rows.filter((r) => r.cats.includes(key)));

// Items without a value always go last, whichever way the list is sorted.
export function sortRows(rows, get, dir) {
  return rows.slice().sort((a, b) => {
    const [p, q] = [get(a), get(b)];
    if (p == null || q == null) return (p == null) - (q == null) || a.name.localeCompare(b.name);
    return (typeof p === 'string' ? p.localeCompare(q) : p - q) * dir || a.name.localeCompare(b.name);
  });
}

export const RANKS = {
  sold: { label: 'Units sold per day', of: (r) => r.sold },
  gold: { label: 'Gold sold per day', of: (r) => (r.sold == null ? null : r.sold * r.price) },
  listed: { label: 'Units listed now', of: (r) => r.listed },
};
export function topSellers(rows, rank) {
  const of = RANKS[rank].of;
  return rows.filter((r) => of(r) > 0).sort((a, b) => of(b) - of(a) || a.name.localeCompare(b.name));
}

// Thin markets swing wildly on one listing, so both ends need at least 5 units listed.
// Rises and falls are compared by ratio: doubling and halving count as equal moves.
export function priceChanges(rows, { period, direction, minSold, minPrice }) {
  const size = (r) => Math.log(Math.max(1 + r.change[period] / 100, 1e-6));
  const score = { all: (r) => Math.abs(size(r)), up: size, down: (r) => -size(r) }[direction];
  return rows
    .filter((r) => r.change[period] != null && r.listed >= 5 && r.wasListed[period] >= 5 && (r.sold ?? 0) >= minSold && r.price >= minPrice && score(r) > 0)
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}
