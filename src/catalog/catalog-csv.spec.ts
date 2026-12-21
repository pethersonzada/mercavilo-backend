import { parseCatalogCsv } from './catalog-csv';

const header =
  'id,descricao_original,nome_busca,gtin,categoria,subcategoria,marca,quantidade,unidade,origem';

describe('catalog CSV', () => {
  it('reads quoted commas and escaped quotes', () => {
    const rows = [...parseCatalogCsv(header + '\r\n1,"A, ""B""",a,,C,,,,,test\r\n')];
    expect(rows[0]?.descricao_original).toBe('A, "B"');
    expect(rows[0]?.origem).toBe('test');
  });

  it('rejects incompatible headers and malformed rows', () => {
    expect(() => [...parseCatalogCsv('invalid')]).toThrow();
    expect(() => [...parseCatalogCsv(header + '\n1,2')]).toThrow();
  });
});
