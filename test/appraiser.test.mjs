import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../js/parse.js';
import { indexHouse } from '../js/prices.js';
import { appraise } from '../js/appraise.js';
import { toHash, fromHash } from '../js/link.js';
import { valueRow, coinText } from '../js/math.js';
import { trimHistory, buildRows, topSellers, priceChanges, inCategory, sortRows, searchRows } from '../js/trends.js';
import { categoriesOf, categoryMenu, CATEGORY_KEYS } from '../js/categories.js';
import { trimVendor, vendorDeals, filterDeals } from '../js/vendor.js';
import { FIELDS, ROWS, find } from './sample.mjs';

const has = (line, name, qty) => assert.ok(parse(line).entries[0].candidates.some((c) => c.name === name && c.qty === qty), line);
test('reads the ways people write lists', () => {
  for (const l of ['Copper Ore 20', 'Copper Ore x20', 'Copper Ore 20x', '20 Copper Ore', '20x Copper Ore', '20 x Copper Ore', 'Copper Ore (20)',
    'Copper Ore, 20', 'Copper Ore: 20', 'Copper Ore\t20\tReagent', '20\tCopper Ore', '[Copper Ore]x20', '[Copper Ore] 20', '20x[Copper Ore]', '- Copper Ore 20', 'Copper Ore;20']) has(l, 'Copper Ore', 20);
  has('Copper Ore 1,200', 'Copper Ore', 1200); has('Copper Ore', 'Copper Ore', 1);
});
test('money math', () => {
  const r = { qty: 10, price: { mkt: 100 } }, o = { basis: 'mkt', pct: 100, afterCut: true, cut: .05 };
  assert.equal(valueRow(r, o).total, 950);
  assert.equal(valueRow(r, { ...o, pct: 90, afterCut: false }).total, 900);
  assert.equal(coinText(12345), '1g 23s 45c'); assert.equal(coinText(0), '0c');
});

const by = (d, n) => d.rows.find((r) => r.name === n);
test('appraises a mixed list', async () => {
  const prices = { load: async () => indexHouse({ fields: FIELDS, rows: ROWS, updated: 1797962400 }, 1), search: async (q) => find(q) };
  const market = { region: 'us', realm: 'pve', faction: 'alliance' };
  const run = (t) => appraise(parse(t).entries, market, prices);
  const d = await run(['copper ore 20', '5 Copper Ore', 'Schematic 12', 'Sentinel Gloves of the Bear', 'Sentinel Gloves', 'Sentinel Gloves of the Owl', 'Tin Ore 3', 'Coper Junk 4'].join('\n'));
  assert.equal(by(d, 'Copper Ore').qty, 25); assert.equal(by(d, 'Schematic 12').qty, 1);
  assert.equal(by(d, 'Sentinel Gloves of the Bear').price.min, 4500);
  assert.equal(by(d, 'Sentinel Gloves').guess, 'Sentinel Gloves of the Bear');
  assert.equal(by(d, 'Sentinel Gloves of the Owl').status, 'unlisted');
  assert.equal(by(d, 'Tin Ore').status, 'unlisted');
  assert.deepEqual(d.unknown, [{ raw: 'Coper Junk 4', suggest: null }]);
  assert.equal((await run('Copper Or 7')).unknown[0].suggest, 'Copper Ore');
});
test('share links survive a round trip', async () => {
  const s = { region: 'eu', realm: 'rppvp', faction: 'neutral', basis: 'min', pct: 90, afterCut: false, text: "Nature\u2019s Thing x3\nCopper Ore 20" };
  assert.deepEqual(await fromHash(await toHash(s)), s);
  assert.equal(await fromHash(''), null);
  await assert.rejects(fromHash('#eu.pve.horde.mkt.100.1.AAAA')); await assert.rejects(fromHash('#xx.pve.horde.mkt.100.1.AAAA'));
});

test('volume and price changes', () => {
  const DAY = 86400, today = Math.floor(1797962400 / DAY) * DAY;
  const days = Array.from({ length: 40 }, (_, i) => today - (39 - i) * DAY);
  const flat = (mkt, qty) => days.map(() => [mkt, mkt, mkt, qty]);
  const ore = flat(119, 900); ore[39 - 7] = [1, 238, 1, 900]; ore[39 - 14] = null; ore[39 - 30] = [1, 59.5, 1, 900];
  const h = trimHistory({ days, fields: ['minp', 'mkt', 'med', 'qty'], items: { 2770: ore, 4306: flat(100, 50), 13468: flat(1, 50), 7443: flat(5, 5) } });
  const rows = buildRows(indexHouse({ fields: FIELDS, rows: ROWS, updated: 1797962400 }, 1), h);
  const o = by({ rows }, 'Copper Ore');
  assert.deepEqual([o.change[7], o.change[14], o.change[30], o.series.length, o.series[0].price], [-50, null, 100, 31, 59.5]);
  assert.ok(!rows.some((r) => r.id === 7443), 'variant-only gear has no whole-house history');
  assert.deepEqual(topSellers(rows, 'sold').map((r) => r.name), ['Copper Ore', 'Silk Cloth', 'Black Lotus']);
  assert.equal(topSellers(rows, 'gold')[0].name, 'Black Lotus');
  const q = { period: 7, direction: 'all', minSold: 0, minPrice: 0 };
  assert.deepEqual(priceChanges(rows, q).map((r) => r.name).sort(), ['Copper Ore', 'Silk Cloth'], 'Black Lotus has only 2 listed');
  assert.deepEqual(priceChanges(rows, { ...q, direction: 'down' }).map((r) => r.name), ['Copper Ore']);
});

test('categories and sorting', () => {
  assert.deepEqual(categoriesOf(7, 9), ['mat', 'mat-9']); assert.deepEqual(categoriesOf(7, 99), ['mat', 'mat-x']);
  assert.deepEqual(categoriesOf(5, 1), ['mat', 'mat-x'], 'reagents are not Parts');
  assert.deepEqual(categoriesOf(0, 3), ['use', 'use-3']); assert.deepEqual(categoriesOf(6, 3), ['ammo']); assert.deepEqual(categoriesOf(15, 0), ['other']);
  assert.deepEqual(categoryMenu(new Set(['mat', 'mat-9', 'ammo'])), [{ label: 'Materials', options: [{ key: 'mat', label: 'All materials' }, { key: 'mat-9', label: 'Herbs' }] }, { key: 'ammo', label: 'Ammo' }]);
  for (const c of [0, 2, 4, 7, 9]) for (const s of [0, 1, 5, 9]) for (const k of categoriesOf(c, s)) assert.ok(CATEGORY_KEYS.has(k), k);
  const rows = [{ name: 'B', v: 1, cats: ['mat'] }, { name: 'A', v: null, cats: ['ammo'] }, { name: 'C', v: 5, cats: ['mat'] }];
  assert.equal(sortRows(rows, (r) => r.v, -1).map((r) => r.name).join(''), 'CBA'); assert.equal(sortRows(rows, (r) => r.v, 1).map((r) => r.name).join(''), 'BCA');
  assert.equal(inCategory(rows, 'mat').length, 2);
});

test('search', () => {
  const house = indexHouse({ fields: FIELDS, rows: ROWS, updated: 1797962400 }, 1), history = { days: [], items: {} };
  const rows = buildRows(house, history, true), find = (q) => searchRows(rows, q).map((r) => r.name);
  assert.deepEqual(find('GLOVES bear'), ['Sentinel Gloves of the Bear']);
  assert.deepEqual(find('ore'), ['Copper Ore']); assert.deepEqual(find('zzz'), []); assert.deepEqual(find("'"), []);
  assert.equal(buildRows(house, history).length, 0, 'the trend pages still skip items without history');
  const names = (l) => l.map((name) => ({ name, sold: 1 }));
  assert.deepEqual(searchRows(names(['Thick Leather', 'Heavy Leather Ball', 'Leather Ball', 'Leather']), 'leather')[0].name, 'Leather');
  assert.equal(searchRows(names(["Arthas' Tears"]), 'arthas tears').length, 1);
});

test('vendor deals', () => {
  const filler = Array.from({ length: 5000 }, (_, i) => ({ id: 500000 + i, sell_price_copper: 1 }));
  const vendor = trimVendor([...filler, { id: 2770, sell_price_copper: 130 }, { id: 4306, sell_price_copper: 179 }, { id: 7443, sell_price_copper: 4500, estimated: 1 }, { id: 13468 }]);
  const all = vendorDeals(indexHouse({ fields: FIELDS, rows: ROWS, updated: 1797962400 }, 1), vendor);
  const deals = (o) => filterDeals(all, { minProfit: 0, unsure: true, within: 0, ...o }), names = (o) => deals(o).map((r) => r.name);
  const ore = by({ rows: deals() }, 'Copper Ore');
  assert.deepEqual([ore.min, ore.pays, ore.profit, ore.half, ore.under], [119, 130, 11, false, 1], 'median 148 is above 130');
  assert.deepEqual(names(), ['Copper Ore', 'Sentinel Gloves of the Bear'], 'equal counts, one copper more (Silk Cloth) does not');
  assert.deepEqual(names({ unsure: false }), ['Copper Ore']); assert.deepEqual(names({ minProfit: 1 }), ['Copper Ore']);
  assert.ok(names({ within: 1 }).includes('Silk Cloth'), '180 is within 1% of 179');
  assert.equal(deals({ within: 1 }).at(-1).profit, -1);
  assert.equal(by({ rows: deals({ within: 14 }) }, 'Copper Ore').half, true, 'the limit is now 148.2, so the median counts');
  assert.ok(!names({ within: 1, minProfit: 1 }).includes('Silk Cloth'));
  const three = filterDeals([{ name: 'x', min: 30001, pays: 30000, profit: -1, med: 40000, listed: 1 }], { minProfit: 0, unsure: false, within: 0.1 });
  assert.equal(three.length, 1, 'vendors for 3g, listed at 3g 0s 1c');
  assert.throws(() => trimVendor([{ id: 1, sell_price_copper: 5 }]));
});
