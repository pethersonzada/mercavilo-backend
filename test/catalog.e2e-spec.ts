import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Catalog HTTP / PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let id: string;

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

  it('ranks an exact grocery name ahead of pet products and paginates consistently', async () => {
    const term = 'arrozteste' + Date.now();
    const category = await prisma.category.create({
      data: { name: 'PET SHOP', slug: 'pet-e2e-' + Date.now() },
    });
    const created: string[] = [];
    try {
      for (const [name, categoryId] of [
        [term + ' para cachorro', category.id],
        [term, null],
        [term + ' integral', null],
      ] as const) {
        const product = await prisma.product.create({
          data: { name, searchName: name.toLowerCase(), categoryId },
        });
        created.push(product.id);
      }
      const first = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, limit: 2, page: 1 })
        .expect(200);
      const second = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, limit: 2, page: 2 })
        .expect(200);
      const allIds = [...first.body.items, ...second.body.items].map(
        (product: { id: string }) => product.id,
      );
      expect(created).toHaveLength(3);
      const [firstCreated, secondCreated] = created;
      if (!firstCreated || !secondCreated) throw new Error('Produtos de teste ausentes');
      expect(allIds.indexOf(secondCreated)).toBeLessThan(allIds.indexOf(firstCreated));
      expect(new Set(allIds).size).toBe(allIds.length);
    } finally {
      await prisma.product.deleteMany({ where: { id: { in: created } } });
      await prisma.category.delete({ where: { id: category.id } });
    }
  });

  it('filters named variants before pagination using real PostgreSQL aliases', async () => {
    const term = 'refrigeranteteste' + Date.now();
    const created: string[] = [];
    try {
      for (const suffix of ['coca cola', 'guarana', 'pepsi', 'laranja']) {
        const name = term + ' ' + suffix;
        const product = await prisma.product.create({
          data: { name, searchName: name.toLowerCase() },
        });
        created.push(product.id);
      }
      const first = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, variant: 'Cola', limit: 1, page: 1 })
        .expect(200);
      const second = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, variant: 'Cola', limit: 1, page: 2 })
        .expect(200);
      const third = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, variant: 'Cola', limit: 1, page: 3 })
        .expect(200);
      expect(first.body).toMatchObject({ page: 1, limit: 1, hasMore: true });
      expect(second.body).toMatchObject({ page: 2, limit: 1, hasMore: false });
      expect(third.body).toMatchObject({ page: 3, limit: 1, hasMore: false, items: [] });
      const ids = [first.body.items[0]?.id, second.body.items[0]?.id];
      expect(new Set(ids).size).toBe(2);
      expect(ids.every((productId: string) => created.includes(productId))).toBe(true);
      expect(ids).not.toContain(created[1]);
      expect(ids).not.toContain(created[3]);
    } finally {
      await prisma.product.deleteMany({ where: { id: { in: created } } });
    }
  });

  it.each([
    ['Sem lactose', 'leite', ['zero lactose', 'integral'], [true, false]],
    ['Limão', 'refrigerante', ['sprite', 'guarana'], [true, false]],
  ])('applies %s aliases before pagination in PostgreSQL', async (variant, prefix, suffixes, expected) => {
    const term = prefix + 'e2e' + Date.now();
    const created: string[] = [];
    try {
      for (const suffix of suffixes) {
        const name = term + ' ' + suffix;
        const product = await prisma.product.create({
          data: { name, searchName: name.toLowerCase() },
        });
        created.push(product.id);
      }
      const response = await request(app.getHttpServer())
        .get('/products')
        .query({ search: term, variant, limit: 1 })
        .expect(200);
      expect(response.body).toMatchObject({ page: 1, limit: 1, hasMore: false });
      expect(response.body.items.map((item: { id: string }) => item.id)).toEqual(
        created.filter((_, index) => expected[index]),
      );
    } finally {
      await prisma.product.deleteMany({ where: { id: { in: created } } });
    }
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
