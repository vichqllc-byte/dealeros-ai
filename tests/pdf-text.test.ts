import { expect, it } from 'vitest';
import { toPdfText } from '@/lib/reporting/pdf-text';

it('keeps names printable in the built-in PDF fonts', () => {
  expect(toPdfText('Ọjịẹ Ñuñez’s “deal” – 車')).toBe('Ojie Ñuñez\'s "deal" - ?');
});
