// Item categories, built from Blizzard's item class and subclass numbers.
// Each group: [key, label, classes, { subclass: label }, label for the remaining subclasses]
const GROUPS = [
  ['mat', 'Materials', [7, 5], { 9: 'Herbs', 7: 'Metal and stone', 5: 'Cloth', 6: 'Leather', 12: 'Enchanting', 10: 'Elemental', 8: 'Cooking', 1: 'Parts' }, 'Other materials'],
  ['use', 'Consumables', [0], { 1: 'Potions', 2: 'Elixirs', 3: 'Flasks', 5: 'Food and drink', 7: 'Bandages' }, 'Other consumables'],
  ['enh', 'Item enhancements', [8]],
  ['ammo', 'Ammo', [6]],
  ['weapon', 'Weapons', [2]],
  ['armor', 'Armor', [4], { 1: 'Cloth armor', 2: 'Leather armor', 3: 'Mail', 4: 'Plate', 6: 'Shields' }, 'Other armor'],
  ['bag', 'Bags and quivers', [1, 11]],
  ['gem', 'Gems', [3]],
  ['recipe', 'Recipes', [9], { 6: 'Alchemy recipes', 4: 'Blacksmithing plans', 5: 'Cooking recipes', 8: 'Enchanting formulas', 3: 'Engineering schematics', 1: 'Leatherworking patterns', 2: 'Tailoring patterns' }, 'Other recipes'],
  ['quest', 'Quest items', [12]],
];
const groupOf = (cls) => GROUPS.find((g) => g[2].includes(cls));

// The keys an item belongs to, such as ["mat", "mat-9"].
export function categoriesOf(cls, sub) {
  const g = groupOf(cls);
  if (!g) return ['other'];
  const [key, , , subs] = g;
  if (!subs) return [key];
  return [key, `${key}-${cls === g[2][0] && Object.hasOwn(subs, sub) ? sub : 'x'}`];
}

// [{ key, label }] or [{ label, options }] for the ones present in "used".
export function categoryMenu(used) {
  const menu = [];
  for (const [key, label, , subs, rest] of GROUPS) {
    if (!used.has(key)) continue;
    if (!subs) { menu.push({ key, label }); continue; }
    const options = [...Object.entries(subs), ['x', rest]].map(([s, l]) => ({ key: `${key}-${s}`, label: l }))
      .filter((o) => used.has(o.key)).sort((a, b) => a.key.endsWith('-x') - b.key.endsWith('-x') || a.label.localeCompare(b.label));
    menu.push({ label, options: [{ key, label: `All ${label.toLowerCase()}` }, ...options] });
  }
  if (used.has('other')) menu.push({ key: 'other', label: 'Everything else' });
  return menu;
}
export const CATEGORY_KEYS = new Set(['all', 'other', ...GROUPS.flatMap(([key, , , subs]) => [key, ...(subs ? [...Object.keys(subs), 'x'].map((s) => `${key}-${s}`) : [])])]);
