import { BadRequestException } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('CatalogController product variant pagination', () => {
  const queryRaw = jest.fn();
  const findMany = jest.fn();
  const prisma = {
    $queryRaw: queryRaw,
    product: { findMany },
  } as unknown as PrismaService;
  const controller = new CatalogController(prisma);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejects blank and excessively long variants', async () => {
    await expect(controller.products('arroz', undefined, undefined, '   ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      controller.products('arroz', undefined, undefined, 'a'.repeat(81)),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('returns filtered products in SQL ranking order and preserves pagination metadata', async () => {
    queryRaw.mockResolvedValue([{ id: 'second' }, { id: 'first' }, { id: 'extra' }]);
    findMany.mockResolvedValue([{ id: 'first' }, { id: 'second' }]);
    const result = await controller.products(
      'refrigerante',
      undefined,
      undefined,
      'Cola',
      '2',
      '2',
    );
    expect(result).toEqual({
      page: 2,
      limit: 2,
      hasMore: true,
      items: [{ id: 'second' }, { id: 'first' }],
    });
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['second', 'first'] } },
      }),
    );
  });

  it.each([
    ['Cola', ['cola', 'coca', 'pepsi']],
    ['Sem lactose', ['sem lactose', 'zero lactose', 's/lactose']],
    ['Limão', ['limao', 'limonada', 'sprite']],
    ['Integral', ['integral']],
  ])('binds aliases for variant %s as SQL parameters', async (variant, aliases) => {
    queryRaw.mockResolvedValue([]);
    await controller.products('produto', undefined, undefined, variant);
    const sql = queryRaw.mock.calls[0]?.[0] as { values?: unknown[] };
    expect(sql.values).toContainEqual(aliases);
  });

  it('returns an empty page without querying product details', async () => {
    queryRaw.mockResolvedValue([]);
    const result = await controller.products('arroz', undefined, undefined, 'Integral');
    expect(result).toMatchObject({ page: 1, limit: 30, hasMore: false, items: [] });
    expect(findMany).not.toHaveBeenCalled();
  });
});
