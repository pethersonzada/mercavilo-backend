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
import { variantWhere } from './catalog-variants';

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
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('variant') variant?: string,
  ) {
    if (typeof search !== 'string' || search.length > 120) {
      throw new BadRequestException('Pesquisa inválida');
    }
    for (const id of [categoryId, brandId]) {
      if (id !== undefined && (typeof id !== 'string' || !uuid.test(id))) {
        throw new BadRequestException('Filtro inválido');
      }
    }
    const { skip, take, ...meta } = pagination(page, limit);
    const term = normalizeSearch(search);
    const orderBy = [{ searchName: 'asc' as const }, { id: 'asc' as const }];
    const filters = variantWhere(search, variant);
    const where = {
      AND: [{ searchName: { contains: term }, categoryId, brandId }, filters],
    };
    if (!term) {
      const items = await this.prisma.product.findMany({
        where,
        include,
        orderBy,
        skip,
        take: take + 1,
      });
      return {
        ...meta,
        hasMore: items.length > take,
        items: items.slice(0, take),
      };
    }

    // Prioriza nomes iniciados pelo termo antes de paginar, sem ordenar
    // apenas os primeiros resultados já recebidos pelo aplicativo.
    const prefixWhere = {
      AND: [{ searchName: { startsWith: term }, categoryId, brandId }, filters],
    };
    const remainingWhere = {
      AND: [where, { NOT: { searchName: { startsWith: term } } }],
    };
    const prefixCount = await this.prisma.product.count({ where: prefixWhere });
    const prefixItems =
      skip < prefixCount
        ? await this.prisma.product.findMany({
            where: prefixWhere,
            include,
            orderBy,
            skip,
            take: take + 1,
          })
        : [];
    const remainingNeeded = take + 1 - prefixItems.length;
    const remainingItems =
      remainingNeeded > 0
        ? await this.prisma.product.findMany({
            where: remainingWhere,
            include,
            orderBy,
            skip: Math.max(0, skip - prefixCount),
            take: remainingNeeded,
          })
        : [];
    const items = [...prefixItems, ...remainingItems];
    return {
      ...meta,
      hasMore: items.length > take,
      items: items.slice(0, take),
    };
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
