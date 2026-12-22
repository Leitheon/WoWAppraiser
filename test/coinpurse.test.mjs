import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../js/parse.js';
import { indexHouse, matchVariant } from '../js/prices.js';
import { appraise } from '../js/appraise.js';
import { toHash, fromHash } from '../js/link.js';
import { valueRow, coinText } from '../js/math.js';
import { FIELDS, ROWS, find } from './sample.mjs';

const has = (line, name, qty) => assert.ok(parse(line).entries[0].candidates.some((c) => c.name === name && c.qty === qty), line);
test('reads the ways people write lists', () => {
  for (const l of ['Copper Ore 20', 'Copper Ore x20', 'Copper Ore 20x', '20 Copper Ore', '20x Copper Ore', '20 x Copper Ore', 'Copper Ore (20)',
    'Copper Ore, 20', 'Copper Ore: 20', 'Copper Ore\t20\tReagent', '20\tCopper Ore', '[Copper Ore]x20', '[Copper Ore] 20', '20x[Copper Ore]', '- Copper Ore 20', 'Copper Ore;20']) has(l, 'Copper Ore', 20);
  has('Copper Ore 1,200', 'Copper Ore', 1200); has('Copper Ore', 'Copper Ore', 1);
});
test('reads ids, links and the addon format', () => {
  const link = '|cff1eff00|Hitem:7443::::::::60:71::1:2:6655:12722:|h[Sentinel Gloves of the Bear]|h|r x2';
  assert.deepEqual(parse(link).entries[0].candidates, [{ id: 7443, bonus: [6655, 12722], qty: 2 }]);
  assert.deepEqual(parse('|cnIQ1:|Hitem:2770::::::::60:71:::::|h[Copper Ore]|h|r').entries[0].candidates, [{ id: 2770, bonus: [], qty: 1 }]);
  assert.deepEqual(parse('2770:20;4306:5;').entries.map((e) => e.candidates[0]), [{ id: 2770, bonus: [], qty: 20 }, { id: 4306, bonus: [], qty: 5 }]);
  const e = parse('Sentinel Gloves of the Bear;1;i7443:12722;v1234;b').entries[0];
  assert.deepEqual([e.candidates[0], e.vendor, e.bound], [{ id: 7443, bonus: [12722], qty: 1 }, 1234, true]);
});
test('matches variants', () => {
  assert.equal(matchVariant([6655, 12722], ['12727', '12722']), '12722');
  assert.equal(matchVariant([1], ['12722']), null);
});
test('money math', () => {
  const r = { qty: 10, price: { mkt: 100 }, vendor: 5 }, o = { basis: 'mkt', pct: 100, afterCut: true, cut: .05 };
  assert.equal(valueRow(r, o).total, 950);
  assert.equal(valueRow(r, { ...o, pct: 90, afterCut: false }).total, 900);
  assert.deepEqual(valueRow({ ...r, vendor: 96 }, { ...o, afterCut: false }), { route: 'vendor', total: 960, each: 96 });
  assert.equal(coinText(12345), '1g 23s 45c'); assert.equal(coinText(0), '0c');
});

const by = (d, n) => d.rows.find((r) => r.name === n);
test('appraises a mixed list', async () => {
  const prices = { load: async () => indexHouse({ fields: FIELDS, rows: ROWS, updated: 1797962400 }, 1), search: async (q) => find(q) };
  const market = { region: 'us', realm: 'pve', faction: 'alliance' };
  const run = (t) => appraise(parse(t).entries, market, prices);
  const d = await run(['copper ore 20', '5 Copper Ore', 'Schematic 12', 'Sentinel Gloves of the Bear', 'Sentinel Gloves', 'Sentinel Gloves of the Owl', 'Tin Ore 3', 'Coper Junk 4', 'Soul Thing;1;i999;v50;b', 'Grey Thing;4;i998;v25'].join('\n'));
  assert.equal(by(d, 'Copper Ore').qty, 25); assert.equal(by(d, 'Schematic 12').qty, 1);
  assert.equal(by(d, 'Sentinel Gloves of the Bear').price.min, 4500);
  assert.equal(by(d, 'Sentinel Gloves').guess, 'Sentinel Gloves of the Bear');
  assert.equal(by(d, 'Sentinel Gloves of the Owl').status, 'unlisted');
  assert.equal(by(d, 'Tin Ore').status, 'unlisted'); assert.equal(by(d, 'Soul Thing').status, 'bound');
  assert.equal(by(d, 'Grey Thing').vendor, 25);
  assert.deepEqual(d.unknown, [{ raw: 'Coper Junk 4', suggest: null }]);
  assert.equal((await run('Copper Or 7')).unknown[0].suggest, 'Copper Ore');
});
test('share links survive a round trip', async () => {
  const s = { region: 'eu', realm: 'rppvp', faction: 'neutral', basis: 'min', pct: 90, afterCut: false, text: "Nature\u2019s Thing x3\nCopper Ore 20" };
  assert.deepEqual(await fromHash(await toHash(s)), s);
  assert.equal(await fromHash(''), null);
  await assert.rejects(fromHash('#eu.pve.horde.mkt.100.1.AAAA')); await assert.rejects(fromHash('#xx.pve.horde.mkt.100.1.AAAA'));
});
