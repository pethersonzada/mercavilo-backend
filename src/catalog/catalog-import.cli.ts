import { readFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { AppModule } from '../app.module';
import { PrismaModule } from '../prisma/prisma.module';
import { CatalogImportService, CatalogRow } from './catalog-import.service';
import { normalizeGtin } from './catalog-normalization';

@Module({
  imports: [AppModule, PrismaModule],
  providers: [CatalogImportService],
})
class ImportModule {}

const columns = [
  'id',
  'descricao_original',
  'nome_busca',
  'gtin',
  'categoria',
  'subcategoria',
  'marca',
  'quantidade',
  'unidade',
  'origem',
];

export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        field += char;
      }
    } else if (char === ',' || char === '\n' || char === '\r') {
      row.push(field);
      field = '';
      closed = false;
      if (char !== ',') {
        if (char === '\r' && input[i + 1] === '\n') i++;
        rows.push(row);
        row = [];
      }
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else {
      if (closed || char === '"') throw new Error('CSV inválido');
      field += char;
    }
  }
  if (quoted) throw new Error('Aspas não encerradas');
  if (field || row.length || closed) rows.push([...row, field]);
  return rows;
}

async function main(): Promise<void> {
  const [path, ...flags] = process.argv.slice(2);
  if (!path || flags.some((flag) => flag !== '--apply')) {
    throw new Error('Uso: node dist/catalog/catalog-import.cli.js arquivo.csv [--apply]');
  }
  const [header, ...records] = parseCsv((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
  if (JSON.stringify(header) !== JSON.stringify(columns)) {
    throw new Error('Cabeçalho incompatível');
  }
  const rows: CatalogRow[] = [];
  const keys = new Set<string>();
  const codes = new Set<string>();
  for (const record of records) {
    if (record.length !== columns.length) throw new Error('Número de campos inválido');
    const row = Object.fromEntries(
      columns.map((key, i) => [key, record[i]]),
    ) as unknown as CatalogRow;
    const gtin = normalizeGtin(row.gtin);
    const key = JSON.stringify([row.origem.trim(), row.id.trim()]);
    if (
      !row.id.trim() ||
      !row.origem.trim() ||
      !row.descricao_original.trim() ||
      (row.gtin.trim() && !gtin) ||
      keys.has(key) ||
      (gtin && codes.has(gtin))
    ) {
      throw new Error('Registro inválido ou duplicado na entrada');
    }
    keys.add(key);
    if (gtin) codes.add(gtin);
    rows.push(row);
  }
  if (!flags.includes('--apply')) {
    console.log(JSON.stringify({ mode: 'dry-run', valid: rows.length, written: 0 }));
    return;
  }
  const app = await NestFactory.createApplicationContext(ImportModule, { logger: false });
  let created = 0;
  let existing = 0;
  try {
    const service = app.get(CatalogImportService);
    for (let offset = 0; offset < rows.length; offset += 500) {
      for (const row of rows.slice(offset, offset + 500)) {
        const result = await service.importRow(row);
        if (result === 'created') created++;
        else existing++;
      }
      console.log(JSON.stringify({ created, existing, processed: created + existing }));
    }
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  void main().catch(() => {
    console.error('Importação interrompida. Verifique o CSV e a configuração do banco.');
    process.exitCode = 1;
  });
}
