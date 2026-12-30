import { CatalogBrandRecoveryService } from './catalog-brand-recovery.service';

const row = { source: 'csv-oficial', externalKey: '123', brand: 'Marca explícita' };
const findUnique = jest.fn();
const findUniqueOrThrow = jest.fn();
const count = jest.fn();
const upsert = jest.fn();
const updateMany = jest.fn();
const tx = {
  productSource: { findUnique, count },
  product: { findUniqueOrThrow, updateMany },
  brand: { upsert },
};
const prisma = {
  $transaction: (callback: (transaction: typeof tx) => Promise<unknown>) => callback(tx),
};
const service = new CatalogBrandRecoveryService(prisma as never);

beforeEach(() => {
  jest.clearAllMocks();
  findUnique.mockResolvedValue({ productId: 'product-1' });
  findUniqueOrThrow.mockResolvedValue({ brandId: null });
  count.mockResolvedValue(1);
  upsert.mockResolvedValue({ id: 'brand-1' });
  updateMany.mockResolvedValue({ count: 1 });
});

test('simulates by default without changing the database', async () => {
  await expect(service.recover(row)).resolves.toBe('candidate');
  expect(upsert).not.toHaveBeenCalled();
  expect(updateMany).not.toHaveBeenCalled();
});

test('updates only an unbranded product linked to a unique source', async () => {
  await expect(service.recover(row, true)).resolves.toBe('updated');
  expect(updateMany).toHaveBeenCalledWith({
    where: { id: 'product-1', brandId: null },
    data: { brandId: 'brand-1' },
  });
});

test('never overwrites an existing brand', async () => {
  findUniqueOrThrow.mockResolvedValue({ brandId: 'curated-brand' });
  await expect(service.recover(row, true)).resolves.toBe('already-branded');
  expect(upsert).not.toHaveBeenCalled();
});

test('rejects ambiguous product-source relationships', async () => {
  count.mockResolvedValue(2);
  await expect(service.recover(row, true)).resolves.toBe('ambiguous-source');
  expect(upsert).not.toHaveBeenCalled();
});

test('skips missing source and missing explicit brand', async () => {
  findUnique.mockResolvedValue(null);
  await expect(service.recover(row, true)).resolves.toBe('missing-source');
  await expect(service.recover({ ...row, brand: ' ' }, true)).resolves.toBe('missing-brand');
  expect(updateMany).not.toHaveBeenCalled();
});

test('repeated execution leaves the already branded product unchanged', async () => {
  await expect(service.recover(row, true)).resolves.toBe('updated');
  findUniqueOrThrow.mockResolvedValue({ brandId: 'brand-1' });
  await expect(service.recover(row, true)).resolves.toBe('already-branded');
  expect(updateMany).toHaveBeenCalledTimes(1);
});
