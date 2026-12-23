// Finds auctions that cost no more than a vendor pays for the item.
import { categoriesOf } from './categories.js';

// Shrinks the item database (about 23,000 items) to { id: [copper, 1 if unconfirmed] }.
// "estimated" items are still hidden in the Forever client. Their price comes from Classic and may differ.
export function trimVendor(items) {
  const out = {};
  if (Array.isArray(items)) for (const i of items) {
    const price = Number(i.sell_price_copper);
    if (price > 0) out[i.id] = [price, i.estimated ? 1 : 0];
  }
  if (Object.keys(out).length < 5000) throw new Error('the vendor price list came back incomplete');
  return out;
}

export function vendorDeals(house, vendor) {
  const rows = [];
  for (const item of house.items.values()) {
    const [pays, unsure] = vendor[item.id] ?? [];
    if (!pays) continue;
    for (const v of item.variants.values()) {
      const { min, mkt, med } = v.price;
      if (!(min > 0) || min > pays) continue;
      // The feed has no full price list, only the lowest and the middle price. So: about half, or at least one.
      const half = med <= pays;
      rows.push({ id: item.id, name: v.name, q: item.q, cats: categoriesOf(item.cls, item.sub), unsure: Boolean(unsure),
        min, pays, profit: pays - min, margin: (pays / min - 1) * 100, half, under: half ? Math.ceil(v.listed / 2) : 1, listed: v.listed, price: mkt });
    }
  }
  return rows;
}
export const filterDeals = (rows, { minProfit, unsure }) => rows
  .filter((r) => r.profit >= minProfit && (unsure || !r.unsure))
  .sort((a, b) => b.profit - a.profit || b.under - a.under || a.name.localeCompare(b.name));
