import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeSearch } from './catalog-normalization';

export type BrandRecoveryRow = {
  source: string;
  externalKey: string;
  brand: string;
};

export type BrandRecoveryResult =
  | 'missing-source'
  | 'missing-brand'
  | 'already-branded'
  | 'ambiguous-source'
  | 'candidate'
  | 'updated';

@Injectable()
export class CatalogBrandRecoveryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Never infer brands from names. A source row must explicitly identify one. */
  async recover(row: BrandRecoveryRow, apply = false): Promise<BrandRecoveryResult> {
    const source = row.source.trim();
    const externalKey = row.externalKey.trim();
    const brandName = row.brand.trim();
    if (!source || !externalKey) throw new Error('Identificador da fonte obrigatório');
    const slug = normalizeSearch(brandName);
    if (!slug) return 'missing-brand';

    return this.prisma.$transaction(async (tx) => {
      const record = await tx.productSource.findUnique({
        where: { source_externalKey: { source, externalKey } },
      });
      if (!record) return 'missing-source';
      const product = await tx.product.findUniqueOrThrow({
        where: { id: record.productId },
        select: { brandId: true },
      });
      if (product.brandId) return 'already-branded';

      // One product may be shared by multiple source records (e.g. GTIN merge).
      // Without verifying every source, assigning a brand would be speculative.
      const sources = await tx.productSource.count({ where: { productId: record.productId } });
      if (sources !== 1) return 'ambiguous-source';
      if (!apply) return 'candidate';

      const brand = await tx.brand.upsert({
        where: { slug },
        create: { slug, name: brandName },
        update: {},
      });
      const updated = await tx.product.updateMany({
        where: { id: record.productId, brandId: null },
        data: { brandId: brand.id },
      });
      return updated.count === 1 ? 'updated' : 'already-branded';
    });
  }
}
