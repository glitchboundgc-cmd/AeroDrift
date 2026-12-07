(async()=>{
const fs = require('fs');
const zlib = require('zlib');
const { PDFDocument, PDFName } = require('pdf-lib');
const file = 'C:/Users/hibaa/Downloads/air-ticket-application-components.pdf';
const pdf = await PDFDocument.load(fs.readFileSync(file));
const obj = (ref) => pdf.context.lookup(ref);
const streamText = (stream) => {
  const raw = stream.getContents();
  const filter = stream.dict.get(PDFName.of('Filter'))?.toString() || '';
  return filter.includes('FlateDecode') ? zlib.inflateSync(raw).toString('latin1') : raw.toString('latin1');
};
const fontDict = obj(obj(pdf.getPage(0).node.get(PDFName.of('Resources'))).get(PDFName.of('Font')));
const maps = {};
for (const [fontName, ref] of fontDict.entries()) {
  const font = obj(ref);
  const cmap = streamText(obj(font.get(PDFName.of('ToUnicode'))));
  const map = new Map();
  for (const [, src, dst] of cmap.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
    let text = '';
    for (let i = 0; i < dst.length; i += 4) text += String.fromCodePoint(parseInt(dst.slice(i, i + 4), 16));
    map.set(src.toUpperCase(), text);
  }
  maps[fontName.toString().slice(1)] = map;
}
const decode = (hex, map) => {
  let out = '';
  for (let i = 0; i + 4 <= hex.length; i += 4) out += map.get(hex.slice(i, i + 4).toUpperCase()) || '';
  return out;
};
for (let p = 0; p < pdf.getPageCount(); p++) {
  const page = pdf.getPage(p);
  const content = streamText(obj(page.node.get(PDFName.of('Contents'))));
  const parts = [];
  let font = '';
  const re = /\/([A-Za-z0-9]+)\s+[\d.]+\s+Tf|<([0-9a-f]+)>\s*Tj|\[([\s\S]*?)\]\s*TJ/gi;
  for (const m of content.matchAll(re)) {
    if (m[1]) { font = m[1]; continue; }
    if (m[2]) parts.push(decode(m[2], maps[font]));
    if (m[3]) for (const [, hex] of m[3].matchAll(/<([0-9a-f]+)>/gi)) parts.push(decode(hex, maps[font]));
  }
  console.log(`--- PAGE ${p + 1} ---`);
  console.log(parts.join(' | '));
}

})();