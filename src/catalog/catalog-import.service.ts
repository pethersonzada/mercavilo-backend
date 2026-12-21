import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeGtin, normalizeSearch } from './catalog-normalization';

export interface CatalogRow {
  id: string;
  descricao_original: string;
  nome_busca: string;
  gtin: string;
  categoria: string;
  subcategoria: string;
  marca: string;
  quantidade: string;
  unidade: string;
  origem: string;
}

@Injectable()
export class CatalogImportService {
  constructor(private readonly prisma: PrismaService) {}

  async importRow(row: CatalogRow): Promise<'created' | 'existing'> {
    const name = row.descricao_original.trim();
    const source = row.origem.trim();
    const externalKey = row.id.trim();
    const gtin = normalizeGtin(row.gtin);
    if (!name || !source || !externalKey || (row.gtin.trim() && !gtin)) {
      throw new Error('Registro inválido');
    }
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.productSource.findUnique({
        where: { source_externalKey: { source, externalKey } },
      });
      const barcode = gtin ? await tx.productBarcode.findUnique({ where: { gtin } }) : null;
      if (existing) {
        if (gtin && barcode?.productId !== existing.productId) {
          throw new Error('Conflito entre origem e GTIN');
        }
        return 'existing';
      }
      let productId = barcode?.productId;
      if (!productId) {
        let categoryId: string | undefined;
        for (const label of [row.categoria, row.subcategoria]) {
          if (!label.trim()) continue;
          const slug = JSON.stringify([categoryId ?? null, normalizeSearch(label)]);
          const category = await tx.category.upsert({
            where: { slug },
            update: {},
            create: { slug, name: label.trim(), parentId: categoryId },
          });
          categoryId = category.id;
        }
        const brandSlug = normalizeSearch(row.marca);
        const brand = brandSlug
          ? await tx.brand.upsert({
              where: { slug: brandSlug },
              update: {},
              create: { slug: brandSlug, name: row.marca.trim() },
            })
          : null;
        const product = await tx.product.create({
          data: { name, searchName: normalizeSearch(name), categoryId, brandId: brand?.id },
        });
        productId = product.id;
        if (gtin) {
          await tx.productBarcode.create({ data: { gtin, productId } });
        }
      }
      await tx.productSource.create({
        data: { source, externalKey, originalName: name, productId },
      });
      return barcode ? 'existing' : 'created';
    });
  }
}
