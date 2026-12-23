// Small helpers shared by all pages.
import { coins } from './math.js';
export const $ = (id) => document.getElementById(id);
export const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export function money(copper) {
  const { g, s, c } = coins(copper), out = el('span', { className: 'money' });
  const parts = [g && [g.toLocaleString(), 'g'], s && [s, 's'], c && [c, 'c']].filter(Boolean);
  (parts.length ? parts : [[0, 'c']]).forEach(([n, u], i) => out.append(i ? ' ' : '', String(n), el('span', { className: u, textContent: u })));
  return out;
}
export const count = (n) => (n == null ? '\u2013' : n < 10 && n % 1 ? n.toFixed(1) : Math.round(n).toLocaleString());
export const itemLink = (r) => el('a', { href: `https://www.wowhead.com/forever/item=${Number(r.id)}`, title: 'Open on Wowhead', target: '_blank', rel: 'noopener', className: `q${Number(r.q ?? 1)}`, textContent: r.name });
// Umbral Market asks tools to link its item pages too, so the price goes there.
export const priceLink = (r, copper) => el('a', { href: `https://umbralmarket.com/forever/item/${Number(r.id)}`, target: '_blank', rel: 'noopener', className: 'price', title: 'Price history on Umbral Market' }, money(copper));
export const readMarket = () => ({ region: $('region').value, realm: $('realm').value, faction: $('faction').value });
