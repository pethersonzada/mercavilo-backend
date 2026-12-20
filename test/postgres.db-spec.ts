import 'dotenv/config';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Prisma / PostgreSQL real', () => {
  let prisma: PrismaService;

  beforeAll(() => {
    prisma = new PrismaService(new ConfigService(process.env));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  it('executa SELECT 1 no servidor real, sem modificar dados', async () => {
    await expect(prisma.verifyConnection()).resolves.toBe(true);
  });
});
