import { $, el, money, count, itemLink, readMarket } from './dom.js';
import { REGIONS, REALMS, FACTIONS } from './houses.js';
import { prices } from './prices.js';
import { PERIODS, RANKS, buildRows, topSellers, priceChanges } from './trends.js';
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

function draw() {
  $('tip').hidden = true;
  if (!rows) return;
  const c = choices(), rank = $('rank').value;
  const list = view === 'sellers' ? topSellers(rows, rank) : priceChanges(rows, c);
  const gold = view === 'sellers' && rank === 'gold';
  const cols = ['Item', 'Price', 'Sold per day', ...(gold ? ['Gold per day'] : []), 'Listed', ...PERIODS.map((p) => (p === 1 ? '24h' : `${p}d`)), '30 day price'];
  const picked = view === 'changes' ? cols.indexOf(c.period === 1 ? '24h' : `${c.period}d`) : cols.indexOf({ sold: 'Sold per day', gold: 'Gold per day', listed: 'Listed' }[rank]);
  $('trendHead').replaceChildren(...cols.map((name, i) => el('th', { scope: 'col', className: i === picked ? 'picked' : '', textContent: name })));
  $('trendRows').replaceChildren(...list.slice(0, shown).map((r) => {
    const cells = [itemLink(r), money(r.price), count(r.sold), ...(gold ? [money(wholeGold(r.sold * r.price))] : []), count(r.listed), ...PERIODS.map((p) => change(r.change[p])), sparkline(r)];
    return el('tr', {}, ...cells.map((x, i) => el('td', { className: i === picked ? 'picked' : '' }, x)));
  }));
  $('trendTable').hidden = !list.length;
  $('trendEmpty').hidden = Boolean(list.length);
  $('more').hidden = list.length <= shown;
}

export async function openTrends(which) {
  const mine = ++run, market = readMarket();
  view = which; shown = PAGE; rows = null;
  $('trendTitle').textContent = which === 'sellers' ? 'Top sellers' : 'Biggest price changes';
  $('sellerOptions').hidden = which !== 'sellers'; $('changeOptions').hidden = which !== 'changes';
  $('trendHint').textContent = which === 'sellers'
    ? 'Sold per day is a regional average per auction house, because Blizzard does not publish sales for each server. Prices and listings are from this one.'
    : 'Rarely sold items swing the most, so they are hidden until you lower \u201cSells per day\u201d. \u00d712 means twelve times the old price.';
  $('trendTable').hidden = $('trendEmpty').hidden = $('more').hidden = $('trendError').hidden = true;
  $('trendSub').textContent = 'Loading prices\u2026';
  try {
    const [house, history] = await Promise.all([prices.load(market), prices.history(market)]);
    if (mine !== run) return;
    rows = buildRows(house, history);
    const when = new Date(house.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    $('trendSub').textContent = `${REGIONS[market.region]} ${REALMS[market.realm].label}, ${FACTIONS[market.faction].label} auction house. Prices from ${when}.${house.stale || history.stale ? ' The source is not answering, so this is the last saved copy.' : ''}`;
    draw();
  } catch (e) {
    if (mine !== run) return;
    $('trendSub').textContent = '';
    $('trendError').textContent = `Could not load auction prices (${e.message}). Try again shortly.`; $('trendError').hidden = false;
  }
}
export const trendState = () => (view === 'sellers' ? [$('rank').value] : Object.values(choices()));
export function setTrendState(which, values) {
  const pick = (node, v) => { if ([...node.options].some((o) => o.value === v)) node.value = v; };
  if (which === 'sellers') return pick($('rank'), values[0]);
  const radio = document.querySelector(`[name=period][value="${Number(values[0])}"]`);
  if (radio) radio.checked = true;
  pick($('direction'), values[1]); pick($('minSold'), values[2]); pick($('minPrice'), values[3]);
}

$('rank').replaceChildren(...Object.entries(RANKS).map(([k, r]) => new Option(r.label, k)));
$('periods').append(...PERIODS.map((p) => el('label', {}, el('input', { type: 'radio', name: 'period', value: p, checked: p === 7 }), periodName(p))));
export function onTrendOption(fn) {
  for (const id of ['sellerOptions', 'changeOptions']) $(id).addEventListener('change', () => { shown = PAGE; draw(); fn(); });
}
$('more').onclick = () => { shown += PAGE; draw(); };
addEventListener('scroll', () => { $('tip').hidden = true; }, { passive: true, capture: true });
