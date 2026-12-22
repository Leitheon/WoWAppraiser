// Shared by the page and the tests. Everything is in copper.
export function valueRow(row, { basis, pct, afterCut, cut }) {
  const p = row.price?.[basis];
  const listed = p == null ? null : (p * pct / 100) * row.qty;
  const net = listed == null ? null : listed * (1 - cut);
  const vendor = row.vendor ? row.vendor * row.qty : null;
  if (vendor != null && (net == null || vendor > net)) return { route: 'vendor', total: vendor, each: row.vendor };
  if (listed == null) return { route: null, total: 0, each: null };
  const total = Math.floor(afterCut ? net : listed);
  return { route: 'ah', total, each: total / row.qty };
}
export const totalOf = (rows, opts) => rows.reduce((sum, r) => sum + valueRow(r, opts).total, 0);
export function coins(copper) {
  const c = Math.round(copper);
  return { g: Math.floor(c / 10000), s: Math.floor(c / 100) % 100, c: c % 100 };
}
export function coinText(copper) {
  const { g, s, c } = coins(copper);
  return [g && `${g.toLocaleString('en-US')}g`, s && `${s}s`, c && `${c}c`].filter(Boolean).join(' ') || '0c';
}
