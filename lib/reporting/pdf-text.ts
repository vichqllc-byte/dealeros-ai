/**
 * The built-in PDF fonts only cover Latin-1 and pdf-lib throws on anything
 * else, so a customer named "\u1ECCj\u1ECB\u1EB9" would make the document fail. Accents
 * outside Latin-1 are reduced to their base letter instead.
 */
export function toPdfText(text: string): string {
  return Array.from(text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\s/g, ' '))
    .map((char) => {
      if (/[\x20-\x7E\xA0-\xFF]/.test(char)) return char;
      const base = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return /^[\x20-\x7E]+$/.test(base) ? base : '?';
    })
    .join('');
}
