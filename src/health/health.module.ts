import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { HealthController } from './health.controller';
import { ReadinessController } from './readiness.controller';

@Module({
  imports: [PrismaModule],
  controllers: [HealthController, ReadinessController],
})
export class HealthModule {}
