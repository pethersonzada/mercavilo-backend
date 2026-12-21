import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { PrismaService } from '../prisma/prisma.service';
import { parseCatalogCsv } from './catalog-csv';
import { CatalogImportService } from './catalog-import.service';
import { normalizeGtin } from './catalog-normalization';

async function main(): Promise<void> {
  const [path, flag] = process.argv.slice(2);
  if (!path || (flag && flag !== '--apply') || process.argv.length > 4) {
    throw new Error('Uso: node dist/catalog/import-cli.js arquivo.csv [--apply]');
  }
  const rows = [...parseCatalogCsv(readFileSync(path, 'utf8'))];
  const keys = new Set<string>();
  const barcodes = new Set<string>();
  for (const row of rows) {
    const key = JSON.stringify([row.origem.trim(), row.id.trim()]);
    const gtin = normalizeGtin(row.gtin);
    if (
      !row.id.trim() ||
      !row.origem.trim() ||
      !row.descricao_original.trim() ||
      keys.has(key) ||
      (row.gtin.trim() && !gtin) ||
      (gtin && barcodes.has(gtin))
    ) {
      throw new Error('CSV contém registro inválido ou duplicado');
    }
    keys.add(key);
    if (gtin) barcodes.add(gtin);
  }
  if (flag !== '--apply') {
    console.log(JSON.stringify({ mode: 'dry-run', rows: rows.length, gtins: barcodes.size }));
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  try {
    const importer = new CatalogImportService(app.get(PrismaService));
    const counts = { created: 0, existing: 0 };
    for (let offset = 0; offset < rows.length; offset += 500) {
      for (const row of rows.slice(offset, offset + 500)) {
        counts[await importer.importRow(row)]++;
      }
      console.log(JSON.stringify(counts));
    }
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error('Importação interrompida. Confira o arquivo, configuração e conflitos.');
  process.exitCode = 1;
});
