import { parseCsv } from './catalog-import.cli';

describe('catalog CSV', () => {
  it('reads quoted commas, escaped quotes and CRLF', () => {
    expect(parseCsv('a,b\r\n"c,d","e""f"\r\n')).toEqual([
      ['a', 'b'],
      ['c,d', 'e"f'],
    ]);
  });

  it('rejects unclosed quotes', () => {
    expect(() => parseCsv('"a')).toThrow();
  });
});
