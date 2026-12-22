import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Query,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeGtin, normalizeSearch } from './catalog-normalization';

const variantAliases: Record<string, string[]> = {
  'torrado e moido': ['torrado', 'moido', 'po de cafe'],
  'em graos': ['graos', 'grao'],
  'sem lactose': ['sem lactose', 'zero lactose', 's/lactose'],
  'zero acucar': ['zero acucar', 'sem acucar', 's/acucar'],
  capsulas: ['capsula', 'capsulas'],
  cola: ['cola', 'coca', 'pepsi'],
  guarana: ['guarana'],
  laranja: ['laranja'],
  uva: ['uva'],
  limao: ['limao', 'limonada', 'sprite'],
  'com guarana': ['guarana'],
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const include = { category: true, brand: true, barcodes: { select: { gtin: true } } };

function pagination(page = '1', limit = '30') {
  if (!/^\d+$/.test(page) || !/^\d+$/.test(limit)) {
    throw new BadRequestException('Paginação inválida');
  }
  const p = Number(page);
  const size = Number(limit);
  if (p < 1 || p > 10000 || size < 1 || size > 100) {
    throw new BadRequestException('Paginação inválida');
  }
  return { skip: (p - 1) * size, take: size, page: p, limit: size };
}

@Controller()
export class CatalogController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('products')
  async products(
    @Query('search') search = '',
    @Query('categoryId') categoryId?: string,
    @Query('brandId') brandId?: string,
    @Query('variant') variant?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (typeof search !== 'string' || search.length > 120) {
      throw new BadRequestException('Pesquisa inválida');
    }
    for (const id of [categoryId, brandId]) {
      if (id !== undefined && (typeof id !== 'string' || !uuid.test(id))) {
        throw new BadRequestException('Filtro inválido');
      }
    }
    if (
      variant !== undefined &&
      (typeof variant !== 'string' || variant.length > 80 || !variant.trim())
    ) {
      throw new BadRequestException('Variante inválida');
    }
    const { skip, take, ...meta } = pagination(page, limit);
    const term = normalizeSearch(search);
    const variantTerm = variant ? normalizeSearch(variant) : null;
    const variantTerms = variantTerm ? (variantAliases[variantTerm] ?? [variantTerm]) : [];
    if (term || variantTerm) {
      // Rank all matching rows before applying pagination. Parameters remain bound.
      const ranked = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT p.id
        FROM "Product" p
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE (${term} = '' OR strpos(p."searchName", ${term}) > 0)
          AND (cardinality(${variantTerms}::text[]) = 0 OR EXISTS (
            SELECT 1 FROM unnest(${variantTerms}::text[]) AS alias(term)
            WHERE strpos(p."searchName", alias.term) > 0
          ))
          AND (${categoryId ?? null}::uuid IS NULL OR p."categoryId" = ${categoryId ?? null}::uuid)
          AND (${brandId ?? null}::uuid IS NULL OR p."brandId" = ${brandId ?? null}::uuid)
        ORDER BY
          CASE
            WHEN p."searchName" = ${term} THEN 0
            WHEN left(p."searchName", length(${term})) = ${term} THEN 1
            WHEN strpos(p."searchName", ' ' || ${term}) > 0 THEN 2
            ELSE 3
          END,
          CASE
            WHEN lower(coalesce(c.name, '')) ~ 'pet|racao|animal|cachorro|gato' THEN 2
            WHEN lower(coalesce(c.name, '')) ~ 'mercearia|alimento|cereal|grao|basico|supermercado' THEN 0
            ELSE 1
          END,
          length(p."searchName"), p."searchName", p.id
        OFFSET ${skip} LIMIT ${take + 1}
      `;
      const ids = ranked.slice(0, take).map((row) => row.id);
      const products = ids.length
        ? await this.prisma.product.findMany({ where: { id: { in: ids } }, include })
        : [];
      const byId = new Map(products.map((product) => [product.id, product]));
      return {
        ...meta,
        hasMore: ranked.length > take,
        items: ids.map((id) => byId.get(id)).filter((product) => product !== undefined),
      };
    }
    const items = await this.prisma.product.findMany({
      where: { categoryId, brandId },
      include,
      orderBy: [{ searchName: 'asc' }, { id: 'asc' }],
      skip,
      take: take + 1,
    });
    return { ...meta, hasMore: items.length > take, items: items.slice(0, take) };
  }

  @Get('products/barcode/:gtin')
  async barcode(@Param('gtin') value: string) {
    const gtin = normalizeGtin(value);
    if (!gtin) throw new BadRequestException('GTIN inválido');
    const barcode = await this.prisma.productBarcode.findUnique({
      where: { gtin },
      include: { product: { include } },
    });
    if (!barcode) throw new NotFoundException('Produto não encontrado');
    return barcode.product;
  }

  @Get('products/:id')
  async product(@Param('id') id: string) {
    if (!uuid.test(id)) throw new BadRequestException('Identificador inválido');
    const product = await this.prisma.product.findUnique({ where: { id }, include });
    if (!product) throw new NotFoundException('Produto não encontrado');
    return product;
  }

  @Get('categories')
  async categories(@Query('page') page?: string, @Query('limit') limit?: string) {
    const { skip, take, ...meta } = pagination(page, limit);
    const items = await this.prisma.category.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip,
      take: take + 1,
    });
    return { ...meta, hasMore: items.length > take, items: items.slice(0, take) };
  }

  @Get('brands')
  async brands(@Query('page') page?: string, @Query('limit') limit?: string) {
    const { skip, take, ...meta } = pagination(page, limit);
    const items = await this.prisma.brand.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip,
      take: take + 1,
    });
    return { ...meta, hasMore: items.length > take, items: items.slice(0, take) };
  }
}
