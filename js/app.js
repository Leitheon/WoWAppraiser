import { $, store, el, money, count, itemLink, priceLink, readMarket } from './dom.js';
import { valueRow, totalOf, coinText } from './math.js';
import { REGIONS, REALMS, FACTIONS, validMarket } from './houses.js';
import { parse } from './parse.js';
import { appraise } from './appraise.js';
import { prices } from './prices.js';
import { toHash, fromHash } from './link.js';
import { openTrends, trendState, setTrendState, onTrendOption, setSearch, searchText } from './trends-page.js';

const BASES = { mkt: ['Market value', 'Average of the cheapest 15%'], min: ['Lowest buyout', 'Cheapest one listed'], med: ['Median', 'Middle of all listings'] };
const COLS = [['name', 'Item'], ['qty', 'Quantity'], ['each', 'Each'], ['total', 'Total'], ['listed', 'Listed', 1], ['sold', 'Sold per day', 1]];
let data = null, sort = { key: 'total', dir: -1 }, wanted = null;

const options = (basis) => ({
  basis: basis ?? document.querySelector('[name=basis]:checked')?.value ?? 'mkt',
  pct: Math.min(500, Math.max(1, Number($('pct').value) || 100)), afterCut: $('afterCut').checked, cut: data.cut,
});
function detail(r) {
  if (r.status === 'unlisted') return 'None listed in this auction house';
  if (r.guess) return `Which kind? Priced as ${r.guess}, the cheapest`;
  if (r.qty > r.listed) return `Only ${r.listed.toLocaleString()} listed, so this price is a rough guide`;
  return '';
}
const sortedRows = (opts) => data.rows.map((r) => ({ r, v: valueRow(r, opts) })).sort((a, b) => {
  const get = (x) => (sort.key === 'each' || sort.key === 'total' ? x.v[sort.key] : x.r[sort.key]) ?? -1;
  const [p, q] = [get(a), get(b)];
  return (typeof p === 'string' ? p.localeCompare(q) : p - q) * sort.dir || a.r.name.localeCompare(b.r.name);
});

function drawBases() {
  const chosen = document.querySelector('[name=basis]:checked')?.value ?? wanted ?? store.get('basis') ?? 'mkt';
  $('bases').replaceChildren(...Object.entries(BASES).map(([k, [name, hint]]) => {
    const radio = el('input', { type: 'radio', name: 'basis', value: k, checked: k === (BASES[chosen] ? chosen : 'mkt') });
    return el('label', {}, radio, el('b', { textContent: name }), el('span', { id: `t-${k}` }), el('small', { textContent: hint }));
  }));
}
function draw() {
  const opts = options();
  for (const k in BASES) $(`t-${k}`).replaceChildren(money(totalOf(data.rows, options(k))));
  $('total').replaceChildren(money(totalOf(data.rows, opts)));
  $('head').replaceChildren(...COLS.map(([key, name, extra]) => {
    const th = el('th', { scope: 'col', className: extra ? 'extra' : '' }, el('button', { type: 'button', textContent: name, onclick() {
      sort = { key, dir: sort.key === key ? -sort.dir : key === 'name' ? 1 : -1 }; draw();
      $('head').children[COLS.findIndex((c) => c[0] === key)].firstChild.focus();
    } }));
    if (sort.key === key) th.setAttribute('aria-sort', sort.dir > 0 ? 'ascending' : 'descending');
    return th;
  }));
  $('rows').replaceChildren(...sortedRows(opts).map(({ r, v }) => {
    const note = detail(r), none = '\u2013';
    return el('tr', {},
      el('td', {}, itemLink(r), note ? el('small', { textContent: note }) : ''),
      el('td', { textContent: r.qty.toLocaleString() }), el('td', {}, v.each == null ? none : priceLink(r, v.each)), el('td', {}, v.total != null ? money(v.total) : none),
      el('td', { className: 'extra', textContent: r.listed?.toLocaleString() ?? none }),
      el('td', { className: 'extra', textContent: count(r.sold) }));
  }));
}
function show(d) {
  data = d;
  const { region, realm, faction } = d.market;
  const when = new Date(d.updatedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  $('sub').textContent = `${REGIONS[region]} ${REALMS[realm].label}, ${FACTIONS[faction].label} auction house. Prices from ${when}.`;
  $('cutLabel').textContent = `Take off the ${Math.round(d.cut * 100)}% auction house cut`;
  $('notes').replaceChildren(...d.notes.map((n) => el('p', { className: 'note', textContent: n })));
  $('unknown').hidden = !d.unknown.length;
  $('unknown').querySelector('ul').replaceChildren(...d.unknown.map((u) => {
    const li = el('li', {}, u.raw);
    if (u.suggest) li.append('. Did you mean ', el('button', { type: 'button', textContent: u.suggest, onclick() {
      // Keep the quantity the person typed, swap only the name.
      const qty = u.raw.match(/(?:^|[\sx(;,])(\d[\d.,]*)\)?x?(?:$|\s)/i)?.[1] ?? '1';
      $('text').value = $('text').value.replace(u.raw, () => `${u.suggest} ${qty}`);
      $('form').requestSubmit();
    } }), '?');
    return li;
  }));
  drawBases(); draw(); $('result').hidden = false;
}
const fail = (e) => { $('error').textContent = e?.message ?? ''; $('error').hidden = !e; };
const link = () => toHash({ ...data.market, ...options(), text: data.text });

let run = 0; // a newer appraisal replaces one still loading
async function price() {
  const mine = ++run;
  fail(null); $('linkNote').hidden = true;
  $('go').disabled = true; $('go').textContent = 'Checking prices\u2026';
  try {
    const text = $('text').value, { entries, truncated } = parse(text);
    if (!entries.length) throw new Error('Enter at least one item.');
    const market = readMarket();
    const d = await appraise(entries, market, prices)
      .catch((e) => { throw new Error(`Could not load auction prices (${e.message}). Try again shortly.`); });
    if (mine !== run) return false;
    if (truncated) d.notes.push('Only the first 1,000 lines were priced.');
    show({ ...d, text });
    return true;
  } catch (e) { if (mine === run) fail(e); return false; }
  finally { if (mine === run) { $('go').disabled = false; $('go').textContent = 'Appraise'; } }
}
$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!await price()) return;
  history.pushState(null, '', await link());
  $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
});
$('text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('form').requestSubmit(); });
$('bases').addEventListener('change', () => { store.set('basis', options().basis); draw(); });
$('afterCut').addEventListener('change', draw); $('pct').addEventListener('input', draw);

async function copy(button, text) {
  const was = button.textContent;
  try { await navigator.clipboard.writeText(text); }
  catch { // clipboard API needs https or localhost
    const t = el('textarea', { value: text }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  button.textContent = 'Copied'; setTimeout(() => { button.textContent = was; }, 1500);
}
$('copyLink').onclick = async (e) => {
  const url = location.href.split('#')[0] + await link();
  copy(e.target, url);
  $('linkNote').textContent = url.length > 2000
    ? `This link is ${url.length.toLocaleString()} characters because it holds the whole list. Discord messages stop at 2,000, so use Copy as text there.`
    : 'The link holds your list. Whoever opens it sees prices from that moment, not today\u2019s.';
  $('linkNote').hidden = false;
};
$('copyText').onclick = (e) => {
  const o = options(), lines = sortedRows(o).map(({ r, v }) => `${r.name} x${r.qty}: ${v.total != null ? coinText(v.total) : 'no price'}`);
  copy(e.target, [...lines, `Total: ${coinText(totalOf(data.rows, o))} (${BASES[o.basis][0].toLowerCase()}, ${o.pct}%${o.afterCut ? ', after cut' : ''})`, 'Data by Umbral Market: https://umbralmarket.com/forever'].join('\n'));
};
$('csv').onclick = () => {
  const cell = (x) => { let s = String(x ?? ''); if (/^[=+\-@]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const g = (c) => (c == null ? '' : (c / 10000).toFixed(4));
  const rows = [['Item', 'Item ID', 'Quantity', 'Each (gold)', 'Total (gold)', 'Listed', 'Sold per day', 'Note'],
    ...sortedRows(options()).map(({ r, v }) => [r.name, r.id, r.qty, g(v.each), v.total != null ? g(v.total) : '', r.listed, r.sold, detail(r)]),
    ['Data by Umbral Market: https://umbralmarket.com/forever']];
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })), download: `appraisal-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// Addresses: #<appraisal> | #appraise | #sellers.<region>.<ruleset>.<faction>.<options> | #changes.<...> | #vendor.<...> | #search.<...>
let view = 'appraise';
const TITLES = { appraise: '', sellers: 'Top sellers, ', changes: 'Price changes, ', search: 'Search, ', vendor: 'Vendor deals, ' };
function setView(v) {
  view = v;
  $('appraise').hidden = v !== 'appraise'; $('trends').hidden = v === 'appraise';
  document.title = `${TITLES[v]}WoW Forever Appraiser`;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === `#${v}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}
const saveTrendUrl = () => history.replaceState(null, '', '#' + [view, ...Object.values(readMarket()), ...trendState()].join('.'));

async function openFromUrl() {
  const [name, region, realm, faction, ...rest] = location.hash.slice(1).split('.');
  if (name === 'sellers' || name === 'changes' || name === 'search' || name === 'vendor') {
    if (validMarket({ region, realm, faction })) {
      $('region').value = region; $('realm').value = realm; $('faction').value = faction;
      setTrendState(name, rest);
    }
    setView(name);
    $('q').value = name === 'search' ? searchText() : '';
    const loading = openTrends(name);
    saveTrendUrl();
    return loading;
  }
  setView('appraise');
  $('q').value = '';
  if (name === 'appraise' && data) return; // back from another tab: keep what is on screen
  run++;
  let saved;
  try { saved = await fromHash(location.hash); } catch (e) { return fail(e); }
  if (!saved) { $('result').hidden = true; $('go').disabled = false; $('go').textContent = 'Appraise'; return; }
  for (const k of ['region', 'realm', 'faction', 'text', 'pct']) $(k).value = saved[k];
  $('afterCut').checked = saved.afterCut;
  $('bases').replaceChildren(); wanted = saved.basis;
  await price();
}
for (const [id, set, first] of [['region', REGIONS, 'us'], ['realm', REALMS, 'pve'], ['faction', FACTIONS, 'alliance']]) {
  $(id).replaceChildren(...Object.entries(set).map(([k, v]) => new Option(v.label ?? v, k)));
  $(id).value = Object.hasOwn(set, store.get(id) ?? '') ? store.get(id) : first;
}
// Typing in the search bar opens the results over the current page. Emptying it goes back there.
let before = { view: 'appraise', hash: '#appraise' }, typing;
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(searchNow, 150); });
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(typing); searchNow(); } });
function searchNow() {
  const text = $('q').value.trim();
  if (text.length < 2) {
    if (view !== 'search' || text) return;
    history.pushState(null, '', before.hash);
    if (before.view === 'appraise') setView('appraise'); else openFromUrl();
    return;
  }
  setSearch(text);
  if (view !== 'search') {
    before = { view, hash: location.hash || '#appraise' };
    history.pushState(null, '', '#search');
    setView('search'); openTrends('search');
  }
  saveTrendUrl();
}

$('market').addEventListener('change', (e) => {
  if (e.target.id === 'q') return;
  for (const [k, v] of Object.entries(readMarket())) store.set(k, v);
  if (view !== 'appraise') { openTrends(view); saveTrendUrl(); }
});
onTrendOption(saveTrendUrl);
addEventListener('popstate', openFromUrl); // also fires when the # part changes
openFromUrl();
