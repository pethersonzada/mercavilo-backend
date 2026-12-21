import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CatalogImportService } from '../src/catalog/catalog-import.service';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Prisma / PostgreSQL real', () => {
  let prisma: PrismaService;

  beforeAll(() => {
    prisma = new PrismaService(new ConfigService(process.env));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('executa SELECT 1 no servidor real, sem modificar dados', async () => {
    await expect(prisma.verifyConnection()).resolves.toBe(true);
  });

  it('imports synthetic products idempotently and rejects conflicts', async () => {
    const source = randomUUID();
    const service = new CatalogImportService(prisma);
    const row = {
      id: '1',
      descricao_original: 'Produto fictício',
      nome_busca: 'produto ficticio',
      gtin: '4006381333931',
      categoria: '',
      subcategoria: '',
      marca: '',
      quantidade: '',
      unidade: '',
      origem: source,
    };
    try {
      await expect(service.importRow(row)).resolves.toBe('created');
      await expect(service.importRow(row)).resolves.toBe('existing');
      await expect(service.importRow({ ...row, id: '2' })).resolves.toBe('existing');
      const records = await prisma.productSource.findMany({ where: { source } });
      expect(records).toHaveLength(2);
      expect(new Set(records.map((record) => record.productId)).size).toBe(1);
      await expect(service.importRow({ ...row, gtin: '96385074' })).rejects.toThrow();
      await expect(service.importRow({ ...row, id: '3', gtin: 'invalid' })).rejects.toThrow();
    } finally {
      await prisma.product.deleteMany({
        where: { sources: { some: { source } } },
      });
    }
  });
});
