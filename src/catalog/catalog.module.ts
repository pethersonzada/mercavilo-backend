import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CatalogController } from './catalog.controller';
import { CatalogImportController } from './catalog-import.controller';

@Module({
  imports: [PrismaModule],
  controllers: [CatalogController, CatalogImportController],
})
export class CatalogModule {}
