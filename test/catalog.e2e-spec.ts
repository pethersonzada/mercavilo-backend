import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Catalog HTTP / PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let id: string;
  const variantIds: string[] = [];
  const relevanceIds: string[] = [];

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    const product = await prisma.product.create({
      data: {
        name: 'Café fictício E2E',
        searchName: 'cafe ficticio e2e',
        barcodes: { create: { gtin: '04006381333931' } },
      },
    });
    id = product.id;
  });

  afterAll(async () => {
    try {
      if (relevanceIds.length)
        await prisma.product.deleteMany({
          where: { id: { in: relevanceIds } },
        });
      if (variantIds.length)
        await prisma.product.deleteMany({
          where: { id: { in: variantIds } },
        });
      if (id) await prisma.product.delete({ where: { id } });
    } finally {
      await app?.close();
    }
  });

  it('searches without accents and returns pagination', async () => {
    const response = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'CAFÉ FICTÍCIO E2E', limit: 1 })
      .expect(200);
    expect(response.body).toMatchObject({
      page: 1,
      limit: 1,
      hasMore: false,
      items: [{ id }],
    });
    expect(response.body.items[0]).not.toHaveProperty('sources');
  });

  it('prioriza início do nome antes da paginação', async () => {
    for (const name of [
      'Amido de arroz teste relevancia',
      'Arroz branco teste relevancia',
      'Arroz integral teste relevancia',
    ]) {
      const product = await prisma.product.create({
        data: { name, searchName: name.toLowerCase() },
      });
      relevanceIds.push(product.id);
    }
    const first = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'arroz', limit: 2, page: 1 })
      .expect(200);
    const second = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'arroz', limit: 2, page: 2 })
      .expect(200);
    expect(first.body.items.map((item: { name: string }) => item.name)).toEqual([
      'Arroz branco teste relevancia',
      'Arroz integral teste relevancia',
    ]);
    expect(first.body.hasMore).toBe(true);
    expect(
      second.body.items.some(
        (item: { name: string }) => item.name === 'Amido de arroz teste relevancia',
      ),
    ).toBe(true);
  });

  it('filtra variantes antes de paginar e mantém resultados restantes', async () => {
    for (const name of [
      'Arroz branco exemplo variante',
      'Arroz integral exemplo variante',
      'Arroz integral especial variante',
    ]) {
      const product = await prisma.product.create({
        data: { name, searchName: name.toLowerCase() },
      });
      variantIds.push(product.id);
    }
    const first = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'arroz', variant: 'Integral', limit: 1, page: 1 })
      .expect(200);
    const second = await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'arroz', variant: 'Integral', limit: 1, page: 2 })
      .expect(200);
    expect(first.body.items[0].name).toBe(
      'Arroz integral exemplo variante',
    );
    expect(first.body.hasMore).toBe(true);
    expect(second.body.items[0].name).toBe(
      'Arroz integral especial variante',
    );
    await request(app.getHttpServer())
      .get('/products')
      .query({ search: 'arroz', variant: 'Cápsulas' })
      .expect(400);
  });

  it('finds a product by ID and equivalent GTIN', async () => {
    const byId = await request(app.getHttpServer())
      .get('/products/' + id)
      .expect(200);
    const byGtin = await request(app.getHttpServer())
      .get('/products/barcode/4006381333931')
      .expect(200);
    expect(byId.body).toEqual(byGtin.body);
    expect(byGtin.body.id).toBe(id);
  });

  it('rejects invalid inputs and returns 404 for missing products', async () => {
    await request(app.getHttpServer()).get('/products?limit=101').expect(400);
    await request(app.getHttpServer()).get('/products?categoryId=invalid').expect(400);
    await request(app.getHttpServer()).get('/products/barcode/123').expect(400);
    await request(app.getHttpServer())
      .get('/products/00000000-0000-0000-0000-000000000000')
      .expect(404);
  });

  it('exposes paginated categories and brands', async () => {
    for (const route of ['/categories', '/brands']) {
      const response = await request(app.getHttpServer()).get(route).expect(200);
      expect(response.body).toMatchObject({ page: 1, limit: 30, items: [] });
    }
  });
});
