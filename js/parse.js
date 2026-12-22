// Turns pasted text into entries: { raw, candidates, vendor?, bound? }.
// A candidate is { id, bonus, qty } or { name, qty }. They are tried in order, because
// "Schematic 12" may be an item's full name or twelve of something.
const QTY = String.raw`(?:\d{1,3}(?:[.,]\d{3})+|\d+)`;
const num = (s) => Math.min(Number(String(s).replace(/[.,]/g, '')), 1e9);
const isQty = (s) => new RegExp(`^x?${QTY}x?$`, 'i').test(s);
const tidy = (s) => s.trim().replace(/^\[(.*)\]$/, '$1').replace(/[\s,;:]+$/, '').replace(/\s+/g, ' ').trim();

export const normName = (s) => s.toLowerCase().replace(/[\u2018\u2019\u00b4`]/g, "'").replace(/\s+/g, ' ').trim();

// item:id:enchant:gem1:gem2:gem3:gem4:suffix:unique:level:spec:modifiers:context:numBonus:bonus1:...
function fromLink(body) {
  const f = body.split(':');
  const n = Number(f[12]) || 0;
  return { id: Number(f[0]), bonus: f.slice(13, 13 + n).map(Number).filter(Boolean) };
}

function parseLine(raw) {
  // Coinpurse addon: Name;qty;i<id>[:bonus...][;v<vendor copper>][;b]
  const own = raw.match(/^(.*);(\d+);i(\d+)((?::\d+)*)(?:;v(\d+))?(;b)?$/);
  if (own) {
    const bonus = own[4].split(':').filter(Boolean).map(Number);
    return [{ raw, label: tidy(own[1]), candidates: [{ id: Number(own[3]), bonus, qty: num(own[2]) }],
      vendor: own[5] ? Number(own[5]) : undefined, bound: Boolean(own[6]) }];
  }
  // In-game item link, with an optional quantity on either side
  const link = raw.match(/^(.*?)(?:\|c[^|]*)?\|Hitem:([\d:-]*)[^|]*\|h\[?(.*?)\]?\|h(?:\|r)?(.*)$/);
  if (link) {
    const q = (link[4] + ' ' + link[1]).match(new RegExp(QTY));
    return [{ raw, label: tidy(link[3]), candidates: [{ ...fromLink(link[2]), qty: q ? num(q[0]) : 1 }] }];
  }
  // id:qty;id:qty (Inventory Exporter)
  if (/^\d+:\d+(?:\s*[;,]\s*\d+:\d+)*[;,]?$/.test(raw)) {
    return raw.split(/[;,]/).map((s) => s.trim()).filter(Boolean).map((s) => {
      const [id, qty] = s.split(':');
      return { raw: s, candidates: [{ id: Number(id), bonus: [], qty: num(qty) }] };
    });
  }
  // TradeSkillMaster group export: i:123,i:456
  if (/^i:\d+/.test(raw)) {
    return raw.split(',').map((s) => s.trim().match(/^i:(\d+)/)).filter(Boolean)
      .map((m) => ({ raw: m[0], candidates: [{ id: Number(m[1]), bonus: [], qty: 1 }] }));
  }

  const candidates = [];
  const add = (name, qty) => { name = tidy(name); if (name && !isQty(name)) candidates.push({ name, qty: num(qty) }); };

  // Spreadsheet or CSV cells
  const cells = raw.split(/\t|;/).map((s) => s.trim()).filter(Boolean);
  if (cells.length > 1) {
    const name = cells.find((c) => !isQty(c));
    const qty = cells.find(isQty);
    if (name) add(name, qty ? qty.replace(/x/gi, '') : 1);
  } else {
    add(raw, 1); // the whole line may be a name
    let m;
    if ((m = raw.match(new RegExp(`^(.+?)[\\s,]*\\(\\s*x?(${QTY})\\s*\\)$`, 'i')))) add(m[1], m[2]);
    if ((m = raw.match(new RegExp(`^(.+?\\])\\s*x?\\s*(${QTY})$`, 'i')))) add(m[1], m[2]);
    if ((m = raw.match(new RegExp(`^(.+?)(?:\\s*[,:]\\s*|\\s+)x?\\s?(${QTY})x?$`, 'i')))) add(m[1], m[2]);
    if ((m = raw.match(new RegExp(`^x?(${QTY})\\s*x?\\s+(.+)$`, 'i')))) add(m[2], m[1]);
    if ((m = raw.match(new RegExp(`^(${QTY})x(\\[.+)$`, 'i')))) add(m[2], m[1]);
    // Bare id, or id and quantity
    if ((m = raw.match(/^(\d+)(?:[\s,x]+(\d+))?$/i))) candidates.push({ id: Number(m[1]), bonus: [], qty: m[2] ? num(m[2]) : 1 });
  }
  return [{ raw, candidates }];
}

export function parse(text, maxLines = 1000) {
  const lines = String(text).split(/\r\n|\r|\n/)
    .map((l) => l.replace(/^\s*[-*\u2022]\s+/, '').trim())
    .filter((l) => l && !l.startsWith('#'));
  const entries = lines.flatMap(parseLine).slice(0, maxLines);
  return { entries, truncated: lines.length > maxLines };
}
