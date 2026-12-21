import type { CatalogRow } from './catalog-import.service';

const header =
  'id,descricao_original,nome_busca,gtin,categoria,subcategoria,marca,quantidade,unidade,origem';

export function* parseCatalogCsv(input: string): Generator<CatalogRow> {
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let first = true;
  const source = input.replace(/^\uFEFF/, '');
  for (let i = 0; i <= source.length; i++) {
    const char = source[i] ?? '\n';
    if (quoted) {
      if (i === source.length) throw new Error('CSV com aspas abertas');
      if (char === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && !field) {
      quoted = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      fields.push(field);
      field = '';
      if (fields.length === 1 && !fields[0]) {
        fields = [];
        continue;
      }
      if (first) {
        if (fields.join(',') !== header) throw new Error('Cabeçalho CSV incompatível');
        first = false;
      } else {
        if (fields.length !== 10) throw new Error('Quantidade de colunas inválida');
        yield Object.fromEntries(
          header.split(',').map((key, index) => [key, fields[index]]),
        ) as unknown as CatalogRow;
      }
      fields = [];
    } else {
      field += char;
    }
  }
  if (first) throw new Error('CSV vazio');
}
