// Turns typed text into entries: { raw, candidates: [{ name, qty }] }. Candidates are tried in order,
// because "Schematic 12" may be an item's full name or twelve of something.
const QTY = String.raw`(?:\d{1,3}(?:[.,]\d{3})+|\d+)`;
const num = (s) => Math.min(Number(String(s).replace(/[.,]/g, '')), 1e9);
const isQty = (s) => new RegExp(`^x?${QTY}x?$`, 'i').test(s);
const tidy = (s) => s.trim().replace(/^\[(.*)\]$/, '$1').replace(/[\s,;:]+$/, '').replace(/\s+/g, ' ').trim();

export const normName = (s) => s.toLowerCase().replace(/[\u2018\u2019\u00b4`]/g, "'").replace(/\s+/g, ' ').trim();

function parseLine(raw) {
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
  }
  return { raw, candidates };
}

export function parse(text, maxLines = 1000) {
  const lines = String(text).split(/\r\n|\r|\n/)
    .map((l) => l.replace(/^\s*[-*\u2022]\s+/, '').trim())
    .filter((l) => l && !l.startsWith('#'));
  const entries = lines.slice(0, maxLines).map(parseLine);
  return { entries, truncated: lines.length > maxLines };
}
