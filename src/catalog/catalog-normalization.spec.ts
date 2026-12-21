import { normalizeGtin, normalizeSearch } from './catalog-normalization';

describe('catalog normalization', () => {
  it('normalizes accents, case and whitespace', () => {
    expect(normalizeSearch('  CAFÉ   Torrado ')).toBe('cafe torrado');
  });

  it('normalizes equivalent GTIN representations', () => {
    expect(normalizeGtin('4006381333931')).toBe('04006381333931');
    expect(normalizeGtin('04006381333931')).toBe('04006381333931');
  });

  it('rejects invalid codes', () => {
    for (const value of ['', '123', '4006381333932', '00000000', 'abc12345']) {
      expect(normalizeGtin(value)).toBeNull();
    }
  });
});
