import { $, el, money, count, itemLink, priceLink, readMarket } from './dom.js';
import { REGIONS, REALMS, FACTIONS } from './houses.js';
import { prices } from './prices.js';
import { PERIODS, RANKS, buildRows, inCategory, searchRows, sortRows, topSellers, priceChanges } from './trends.js';
import { vendorDeals, filterDeals, MAX_WITHIN } from './vendor.js';
import { categoryMenu, CATEGORY_KEYS } from './categories.js';
import { coinText } from './math.js';

const PAGE = 50, SVG = 'http://www.w3.org/2000/svg', W = 108, H = 36, PAD = 4;
const wholeGold = (c) => (c >= 1e6 ? Math.round(c / 1e4) * 1e4 : c); // copper is noise above 100g
const periodName = (p) => (p === 1 ? '24 hours' : `${p} days`);
let rows = null, view = null, shown = PAGE, run = 0;

const svg = (tag, attrs) => { const n = document.createElementNS(SVG, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const dayName = (t) => (t == null ? 'Now' : new Date(t * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', timeZone: 'UTC' }));

function change(pct) {
  if (pct == null) return el('span', { className: 'none', textContent: '\u2013', title: 'No price that day' });
  // +52,700% is unreadable: from ten times the old price, say so instead
  if (pct >= 900) return el('span', { className: 'money', title: `+${Math.round(pct).toLocaleString()}%` }, el('span', { className: 'up', textContent: '\u25b2', ariaHidden: 'true' }), ` \u00d7${Math.round(pct / 100 + 1).toLocaleString()}`);
  const r = Math.abs(pct) < 10 ? Math.round(pct * 10) / 10 : Math.round(pct);
  const [cls, mark] = r > 0 ? ['up', '\u25b2'] : r < 0 ? ['down', '\u25bc'] : ['', ''];
  return el('span', { className: 'money' }, el('span', { className: cls, textContent: mark, ariaHidden: 'true' }), ` ${r > 0 ? '+' : r < 0 ? '\u2212' : ''}${Math.abs(r).toLocaleString()}%`);
}

function sparkline(r) {
  const known = r.series.filter((p) => p.price != null).map((p) => p.price);
  const lo = Math.min(...known), hi = Math.max(...known);
  const x = (i) => PAD + (i / (r.series.length - 1)) * (W - 2 * PAD);
  const y = (v) => (hi === lo ? H / 2 : H - PAD - ((v - lo) / (hi - lo)) * (H - 2 * PAD));
  let d = '', pen = false;
  r.series.forEach((p, i) => { if (p.price == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.price).toFixed(1)}`; pen = true; });
  const node = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'spark', role: 'img', 'aria-label': `30 day price, low ${coinText(lo)}, high ${coinText(hi)}` });
  const line = svg('line', { y1: 0, y2: H, class: 'cross', visibility: 'hidden' });
  const dot = svg('circle', { r: 4, cx: x(r.series.length - 1), cy: y(r.price) });
  node.append(line, svg('path', { d }), dot);
  node.addEventListener('pointermove', (e) => {
    const box = node.getBoundingClientRect(), want = ((e.clientX - box.left) / box.width) * W;
    let best = -1;
    r.series.forEach((p, i) => { if (p.price != null && (best < 0 || Math.abs(x(i) - want) < Math.abs(x(best) - want))) best = i; });
    const p = r.series[best];
    line.setAttribute('x1', x(best)); line.setAttribute('x2', x(best)); line.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', x(best)); dot.setAttribute('cy', y(p.price));
    const tip = $('tip');
    tip.replaceChildren(money(p.price), ` ${dayName(p.t)}`); tip.hidden = false;
    tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, box.left + (x(best) / W) * box.width - tip.offsetWidth / 2))}px`;
    tip.style.top = `${box.top - tip.offsetHeight - 6}px`;
  });
  node.addEventListener('pointerleave', () => {
    line.setAttribute('visibility', 'hidden'); $('tip').hidden = true;
    dot.setAttribute('cx', x(r.series.length - 1)); dot.setAttribute('cy', y(r.price));
  });
  return node;
}

const choices = () => ({ period: Number(document.querySelector('[name=period]:checked').value), direction: $('direction').value, minSold: Number($('minSold').value), minPrice: Number($('minPrice').value) });

const dealChoices = () => ({ minProfit: Number($('minProfit').value), unsure: $('unsure').checked, within: Math.min(MAX_WITHIN, Math.max(0, Number($('within').value) || 0)) });
const signed = (c) => (c < 0 ? el('span', { className: 'money' }, '\u2212', money(-c)) : money(c));
const percent = (p) => { const r = Math.abs(p) < 10 ? Math.round(p * 10) / 10 : Math.round(p); return `${r < 0 ? '\u2212' : ''}${Math.abs(r).toLocaleString()}%`; };

const COLUMNS = {
  name: { label: 'Item', get: (r) => r.name, cell: itemLink },
  price: { label: 'Price', get: (r) => r.price, cell: (r) => priceLink(r, r.price) },
  sold: { label: 'Sold per day', get: (r) => r.sold, cell: (r) => count(r.sold) },
  gold: { label: 'Gold per day', get: RANKS.gold.of, cell: (r) => (r.sold == null ? '\u2013' : money(wholeGold(r.sold * r.price))) },
  listed: { label: 'Listed', get: (r) => r.listed, cell: (r) => count(r.listed) },
  ...Object.fromEntries(PERIODS.map((p) => [`d${p}`, { label: p === 1 ? '24h' : `${p}d`, get: (r) => r.change[p], cell: (r) => change(r.change[p]) }])),
  chart: { label: '30 day price', get: (r) => r.place, cell: sparkline, title: 'Sort by how close the price is to its 30 day high' },
};
const DEAL_COLUMNS = {
  name: { ...COLUMNS.name, cell: (r) => (r.unsure ? el('span', {}, itemLink(r), el('small', { textContent: 'Vendor price from Classic, unconfirmed' })) : itemLink(r)) },
  min: { label: 'Lowest price', get: (r) => r.min, cell: (r) => money(r.min) },
  pays: { label: 'Vendor pays', get: (r) => r.pays, cell: (r) => money(r.pays) },
  profit: { label: 'Profit each', get: (r) => r.profit, cell: (r) => signed(r.profit) },
  margin: { label: 'Profit %', get: (r) => r.margin, cell: (r) => percent(r.margin) },
  under: { label: 'How many', get: (r) => r.under, cell: (r) => (r.half ? `About ${r.under.toLocaleString()}` : '1 or more'), title: 'Units at or below your price limit' },
  listed: COLUMNS.listed,
  price: { label: 'Market value', get: (r) => r.price, cell: (r) => priceLink(r, r.price) },
};
const columns = () => (view === 'vendor' ? DEAL_COLUMNS : COLUMNS);
// null = the page's own order: by the chosen rank, by the size of the change, or by profit
const sorts = { sellers: null, changes: null, search: null, vendor: null };
let category = 'all', query = '';

function shownSort() {
  if (sorts[view]) return sorts[view];
  if (view === 'search') return { key: null, dir: 0 }; // best match first
  if (view === 'sellers') return { key: $('rank').value, dir: -1 };
  if (view === 'vendor') return { key: 'profit', dir: -1 };
  const { period, direction } = choices();
  return { key: `d${period}`, dir: { all: 0, up: -1, down: 1 }[direction] }; // 0 = rises and falls mixed
}

let changed = () => {};
function sortBy(key) {
  const now = shownSort();
  sorts[view] = { key, dir: now.key === key && now.dir ? -now.dir : key === 'name' ? 1 : -1 };
  shown = PAGE; draw(); changed();
  document.querySelector(`#trendHead [data-key=${key}]`).focus();
}

function drawCategories() {
  const menu = categoryMenu(new Set([category, ...rows.flatMap((r) => r.cats)]));
  const option = (o) => new Option(o.label, o.key);
  $('category').replaceChildren(new Option('All items', 'all'), ...menu.map((m) => {
    if (!m.options) return option(m);
    const g = el('optgroup', { label: m.label }); g.append(...m.options.map(option)); return g;
  }));
  $('category').value = category;
}

function draw() {
  $('tip').hidden = true;
  if (!rows) return;
  const pool = inCategory(rows, category), sort = shownSort();
  let list = view === 'vendor' ? filterDeals(pool, dealChoices()) : view === 'search' ? searchRows(rows, query) : view === 'sellers' ? topSellers(pool, $('rank').value).slice(0, Number($('top').value)) : priceChanges(pool, choices());
  if (sorts[view]) list = sortRows(list, columns()[sort.key].get, sort.dir);
  const cols = columns(), keys = Object.keys(cols).filter((k) => k !== 'gold' || view !== 'changes');
  $('trendHead').replaceChildren(...keys.map((k) => {
    const { label, title = '' } = cols[k], button = el('button', { type: 'button', textContent: label, title, onclick: () => sortBy(k) });
    button.dataset.key = k;
    const th = el('th', { scope: 'col', className: k === sort.key ? 'picked' : '' }, button);
    if (k === sort.key && sort.dir) th.setAttribute('aria-sort', sort.dir > 0 ? 'ascending' : 'descending');
    return th;
  }));
  $('trendRows').replaceChildren(...list.slice(0, shown).map((r) => el('tr', {}, ...keys.map((k) => el('td', { className: k === sort.key ? 'picked' : '' }, cols[k].cell(r))))));
  $('trendTable').hidden = !list.length;
  if (view === 'vendor') {
    const { within } = dealChoices();
    $('trendTitle').textContent = within ? `Up to ${within}% above vendor price` : 'At or below vendor price';
    $('trendHint').textContent = `${within ? 'A minus sign means a vendor pays less than the item costs, so selling it to one loses money.' : 'Buy these, sell them to any vendor, keep the difference.'} Prices are up to about an hour old and good deals go fast, so check the price in game before you buy.`;
  }
  if (view === 'search') $('trendTitle').textContent = `Search: ${query}`;
  $('trendEmpty').textContent = view === 'search'
    ? `Nothing listed in this auction house matches \u201c${query}\u201d. Check the spelling, or try fewer words or another faction.`
    : view === 'vendor' ? 'Nothing matches these filters right now. Try another category, a lower profit, or include unconfirmed prices.'
    : 'Nothing matches. Try a lower limit, another category or another period.';
  $('trendEmpty').hidden = Boolean(list.length);
  $('more').hidden = list.length <= shown;
}

export async function openTrends(which) {
  const mine = ++run, market = readMarket();
  view = which; shown = PAGE; rows = null;
  $('trendTitle').textContent = { sellers: 'Top sellers', changes: 'Biggest price changes', search: `Search: ${query}`, vendor: 'At or below vendor price' }[which];
  $('trendOptions').hidden = which === 'search';
  $('sellerOptions').hidden = which !== 'sellers'; $('changeOptions').hidden = which !== 'changes'; $('vendorOptions').hidden = which !== 'vendor';
  $('trendHint').textContent = which === 'vendor'
    ? 'Buy these, sell them to any vendor, keep the difference. Prices are up to about an hour old and good deals go fast, so check the price in game before you buy.'
    : which === 'search'
    ? 'Everything listed in this auction house, at market value. Gear with random endings, such as \u201cof the Bear\u201d, has no sales or older prices.'
    : which === 'sellers'
    ? 'Sold per day is a regional average per auction house, because Blizzard does not publish sales for each server. Prices and listings are from this one.'
    : 'Rarely sold items swing the most, so they are hidden until you lower \u201cSells per day\u201d. \u00d712 means twelve times the old price.';
  $('trendTable').hidden = $('trendEmpty').hidden = $('more').hidden = $('trendError').hidden = true;
  $('trendSub').textContent = 'Loading prices\u2026';
  try {
    const [house, history] = await Promise.all([prices.load(market), which === 'vendor' ? prices.vendor() : prices.history(market)]);
    if (mine !== run) return;
    rows = which === 'vendor' ? vendorDeals(house, history.prices) : buildRows(house, history, which === 'search');
    const when = new Date(house.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    $('trendSub').textContent = `${REGIONS[market.region]} ${REALMS[market.realm].label}, ${FACTIONS[market.faction].label} auction house. Prices from ${when}.${house.stale || history.stale ? ' The source is not answering, so this is the last saved copy.' : ''}`;
    drawCategories(); draw();
  } catch (e) {
    if (mine !== run) return;
    $('trendSub').textContent = '';
    $('trendError').textContent = `Could not load auction prices (${e.message}). Try again shortly.`; $('trendError').hidden = false;
  }
}
// What goes in the address, so a view can be shared: the page's options, then category, sort column, direction.
export function trendState() {
  if (view === 'search') return [encodeURIComponent(query).replace(/\./g, '%2E'), ...(sorts.search ? [sorts.search.key, sorts.search.dir > 0 ? 'up' : 'down'] : [])];
  const own = view === 'vendor' ? [dealChoices().minProfit, `${dealChoices().unsure ? 'all' : 'sure'}-${String(dealChoices().within).replace('.', '_')}`] : view === 'sellers' ? [$('rank').value, $('top').value] : Object.values(choices()), s = sorts[view];
  return [...own, category, ...(s ? [s.key, s.dir > 0 ? 'up' : 'down'] : [])];
}
export function setTrendState(which, values) {
  const pick = (node, v) => { if ([...node.options].some((o) => o.value === v)) node.value = v; };
  let rest;
  if (which === 'search') {
    try { query = decodeURIComponent(values[0] ?? '').slice(0, 80); } catch { query = ''; }
    rest = ['all', ...values.slice(1)];
  } else if (which === 'vendor') { pick($('minProfit'), values[0]); const [, who, near] = /^(all|sure)(?:-(\d+(?:_\d+)?))?$/.exec(values[1] ?? '') ?? []; $('unsure').checked = who === 'all'; $('within').value = Math.min(MAX_WITHIN, Number((near ?? '0').replace('_', '.'))); rest = values.slice(2); }
  else if (which === 'sellers') { pick($('rank'), values[0]); pick($('top'), values[1]); rest = values.slice(2); }
  else {
    const radio = document.querySelector(`[name=period][value="${Number(values[0])}"]`);
    if (radio) radio.checked = true;
    pick($('direction'), values[1]); pick($('minSold'), values[2]); pick($('minPrice'), values[3]);
    rest = values.slice(4);
  }
  if (which !== 'search') category = CATEGORY_KEYS.has(rest[0]) ? rest[0] : 'all';
  sorts[which] = Object.hasOwn(which === 'vendor' ? DEAL_COLUMNS : COLUMNS, rest[1] ?? '') ? { key: rest[1], dir: rest[2] === 'up' ? 1 : -1 } : null;
}

$('rank').replaceChildren(...Object.entries(RANKS).map(([k, r]) => new Option(r.label, k)));
$('periods').append(...PERIODS.map((p) => el('label', {}, el('input', { type: 'radio', name: 'period', value: p, checked: p === 7 }), periodName(p))));
export function onTrendOption(fn) {
  changed = fn;
  $('trendOptions').addEventListener('change', (e) => {
    // A new rank or period should show its own order, not an old header click.
    if (['rank', 'direction'].includes(e.target.id) || e.target.name === 'period') sorts[view] = null;
    category = $('category').value;
    shown = PAGE; draw(); fn();
  });
}
// Typing a percentage updates the list right away.
$('within').addEventListener('input', () => { shown = PAGE; draw(); changed(); });
export const searchText = () => query;
// New words in an open search: no reload, only a new list.
export function setSearch(text) { query = text; sorts.search = null; shown = PAGE; if (view === 'search') draw(); }
$('more').onclick = () => { shown += PAGE; draw(); };
addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true, capture: true });
