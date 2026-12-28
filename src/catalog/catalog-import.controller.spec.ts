import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CatalogImportController } from './catalog-import.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('importação administrativa de marcas', () => {
  const token = 'x'.repeat(32);
  const row = {
    id: 'local:teste-marca',
    descricao_original: 'Amido arroz exemplo',
    nome_busca: 'amido arroz exemplo',
    categoria: 'Mercearia',
    origem: 'novo-atacarejo',
  };
  const findUnique = jest.fn();
  const upsertCategory = jest.fn();
  const upsertBrand = jest.fn();
  const createProduct = jest.fn();
  const findBarcode = jest.fn();
  const prisma = {
    productSource: { findUnique },
    category: { upsert: upsertCategory },
    brand: { upsert: upsertBrand },
    productBarcode: { findUnique: findBarcode },
    product: { create: createProduct },
  };
  const config = { get: jest.fn().mockReturnValue(token) };
  const controller = new CatalogImportController(
    prisma as unknown as PrismaService,
    config as unknown as ConfigService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    findUnique.mockResolvedValue(null);
    findBarcode.mockResolvedValue(null);
    upsertCategory.mockResolvedValue({ id: 'categoria-1' });
    upsertBrand.mockResolvedValue({ id: 'marca-1' });
    createProduct.mockResolvedValue({ id: 'produto-1' });
  });

  it('vincula a marca fornecida explicitamente pela fonte', async () => {
    await expect(
      controller.batch(token, { rows: [{ ...row, marca: 'Coringa' }] }),
    ).resolves.toEqual({
      created: 1,
      skipped: 0,
      received: 1,
    });
    expect(upsertBrand).toHaveBeenCalledWith({
      where: { slug: 'coringa' },
      create: { name: 'Coringa', slug: 'coringa' },
      update: {},
    });
    expect(createProduct).toHaveBeenCalledWith({
      data: expect.objectContaining({ brandId: 'marca-1' }),
    });
  });

  it('não infere marca a partir da descrição', async () => {
    await controller.batch(token, {
      rows: [{ ...row, descricao_original: 'Amido arroz Coringa' }],
    });
    expect(upsertBrand).not.toHaveBeenCalled();
    expect(createProduct).toHaveBeenCalledWith({
      data: expect.objectContaining({ brandId: undefined }),
    });
  });

  it('ignora registros existentes sem criar marcas', async () => {
    findUnique.mockResolvedValue({ productId: 'produto-existente' });
    await expect(
      controller.batch(token, { rows: [{ ...row, marca: 'Coringa' }] }),
    ).resolves.toEqual({
      created: 0,
      skipped: 1,
      received: 1,
    });
    expect(upsertBrand).not.toHaveBeenCalled();
    expect(createProduct).not.toHaveBeenCalled();
  });

  it('não cadastra marca quando o GTIN já existe', async () => {
    const gtin = '7891234567890';
    findBarcode.mockResolvedValue({ productId: 'produto-existente' });
    await expect(
      controller.batch(token, {
        rows: [{ ...row, id: 'gtin:' + gtin.padStart(14, '0'), gtin, marca: 'Coringa' }],
      }),
    ).resolves.toEqual({ created: 0, skipped: 1, received: 1 });
    expect(upsertBrand).not.toHaveBeenCalled();
    expect(createProduct).not.toHaveBeenCalled();
  });

  it('não cadastra marca quando a quantidade é inválida', async () => {
    await expect(
      controller.batch(token, { rows: [{ ...row, marca: 'Coringa', quantidade: '-1' }] }),
    ).rejects.toThrow(BadRequestException);
    expect(upsertBrand).not.toHaveBeenCalled();
    expect(createProduct).not.toHaveBeenCalled();
  });

  it('rejeita marca com formato inválido', async () => {
    await expect(
      controller.batch(token, { rows: [{ ...row, marca: 123 as unknown as string }] }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      controller.batch(token, { rows: [{ ...row, marca: ' '.repeat(151) }] }),
    ).rejects.toThrow(BadRequestException);
    expect(createProduct).not.toHaveBeenCalled();
  });
});
