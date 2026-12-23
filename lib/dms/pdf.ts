import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type PdfBlock = { heading: string } | { row: [string, string]; bold?: boolean } | { text: string } | { table: { headers: string[]; rows: string[][] } } | { signatures: string[] };

// Standard PDF fonts only cover Western characters.
const clean = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E\u00A1-\u00FF]/g, '?');

export async function buildPdf(dealer: string, title: string, subtitle: string, blocks: PdfBlock[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.12, 0.12, 0.12);
  const left = 54, right = 558;
  let page = doc.addPage([612, 792]);
  let y = 740;
  const need = (h: number) => { if (y - h < 54) { page = doc.addPage([612, 792]); y = 740; } };
  const draw = (t: string, x: number, size = 10, f = font) => page.drawText(clean(t), { x, y, size, font: f, color: ink });
  const drawRight = (t: string, x: number, size = 10, f = font) => draw(t, x - f.widthOfTextAtSize(clean(t), size), size, f);

  draw(dealer, left, 16, bold); y -= 24;
  draw(title, left, 13, bold); drawRight(subtitle, right); y -= 12;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: ink }); y -= 20;

  for (const block of blocks) {
    if ('heading' in block) { need(50); y -= 6; draw(block.heading, left, 11, bold); y -= 18; }
    else if ('row' in block) { need(16); const f = block.bold ? bold : font; draw(block.row[0], left, 10, f); drawRight(block.row[1], right, 10, f); y -= 16; }
    else if ('text' in block) {
      let line = '';
      for (const word of [...clean(block.text).split(/\s+/), null]) {
        const next = word == null ? null : line ? `${line} ${word}` : word;
        if (next == null || font.widthOfTextAtSize(next, 9) > right - left) { need(13); draw(line, left, 9); y -= 13; line = word ?? ''; } else line = next;
      }
      y -= 5;
    } else if ('table' in block) {
      const width = (right - left) / block.table.headers.length;
      const line = (cells: string[], f = font) => { need(15); cells.forEach((c, i) => (i === 0 ? draw(c.slice(0, 38), left, 9, f) : drawRight(c.slice(0, 38), left + width * (i + 1), 9, f))); y -= 15; };
      line(block.table.headers, bold); block.table.rows.forEach((r) => line(r));
    } else {
      need(60 * block.signatures.length);
      for (const who of block.signatures) { y -= 34; page.drawLine({ start: { x: left, y }, end: { x: 350, y }, thickness: 0.7, color: ink }); page.drawLine({ start: { x: 390, y }, end: { x: right, y }, thickness: 0.7, color: ink }); y -= 12; draw(who, left, 9); draw('Date', 390, 9); y -= 8; }
    }
  }
  return doc.save();
}
