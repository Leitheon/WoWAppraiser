// A share link holds the whole list, compressed, after the #. That part of a URL is never sent to a server.
import { validMarket } from './houses.js';
const pipe = (data, stream) => new Response(new Blob([data]).stream().pipeThrough(stream));

export async function toHash({ region, realm, faction, basis, pct, afterCut, text }) {
  const bytes = new Uint8Array(await pipe(text, new CompressionStream('deflate-raw')).arrayBuffer());
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  const packed = btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return '#' + [region, realm, faction, basis, pct, afterCut ? 1 : 0, packed].join('.');
}
export async function fromHash(hash) {
  const [region, realm, faction, basis, pct, cut, packed] = hash.replace(/^#/, '').split('.');
  if (!packed) return null;
  try {
    if (!validMarket({ region, realm, faction })) throw 0;
    const bytes = Uint8Array.from(atob(packed.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const text = await pipe(bytes, new DecompressionStream('deflate-raw')).text();
    return { region, realm, faction, basis: ['mkt', 'min', 'med'].includes(basis) ? basis : 'mkt',
      pct: Math.min(500, Math.max(1, Number(pct) || 100)), afterCut: cut !== '0', text };
  } catch { throw new Error('That link is incomplete. Ask for it again, or enter the list yourself.'); }
}
