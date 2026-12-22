// Made-up prices in Umbral Market's documented format.
export const FIELDS = ['id','bkey','sfx','name','q','icon','cls','sub','ilvl','req','minp','mkt','med','qty','n','chg24','inv','sold_per_day','sale_rate','avg_sale'];
const row = (id, name, q, minp, mkt, med, qty, sold, bkey = '', sfx = '') => [id,bkey,sfx,name,q,'x',7,7,1,0,minp,mkt,med,qty,5,0,0,sold,.5,mkt];
export const ROWS = [
  row(2770, 'Copper Ore', 1, 119, 119, 148, 4626, 2561.378),
  row(4306, 'Silk Cloth', 1, 180, 200, 260, 900, 1200),
  row(13468, 'Black Lotus', 2, 900000, 950000, 1200000, 2, 4.2),
  row(9001, 'Schematic 12', 3, 5000, 5000, 5000, 1, null),
  row(7443, 'Sentinel Gloves', 2, 4500, 4500, 4500, 2, 11.844, '12722', 'of the Bear'),
  row(7443, 'Sentinel Gloves', 2, 7200, 7200, 9100, 5, 11.844, '12727', 'of the Tiger'),
];
const ALL = [{ id: 2770, name: 'Copper Ore', q: 1 }, { id: 2771, name: 'Tin Ore', q: 1 }, { id: 7443, name: 'Sentinel Gloves', q: 2 }];
export const find = (q) => (q.toLowerCase().startsWith('copper or') ? [ALL[0]] : ALL.filter((i) => i.name.toLowerCase().includes(q.toLowerCase())));
