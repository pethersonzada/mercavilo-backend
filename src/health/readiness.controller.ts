import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class ReadinessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('ready')
  async getReadiness(): Promise<{ status: 'ok' }> {
    try {
      if (await this.prisma.verifyConnection()) {
        return { status: 'ok' };
      }
    } catch {
      // Não divulgar detalhes da conexão.
    }
    throw new ServiceUnavailableException('Banco indisponível');
  }
}
