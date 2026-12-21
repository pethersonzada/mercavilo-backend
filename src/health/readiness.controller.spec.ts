import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ReadinessController } from './readiness.controller';

describe('ReadinessController', () => {
  const verifyConnection = jest.fn();
  let controller: ReadinessController;

  beforeEach(async () => {
    verifyConnection.mockReset();
    const module = await Test.createTestingModule({
      controllers: [ReadinessController],
      providers: [{ provide: PrismaService, useValue: { verifyConnection } }],
    }).compile();
    controller = module.get(ReadinessController);
  });

  it('confirma consulta bem-sucedida', async () => {
    verifyConnection.mockResolvedValue(true);
    await expect(controller.getReadiness()).resolves.toEqual({ status: 'ok' });
  });

  it('retorna indisponibilidade sem expor detalhes', async () => {
    verifyConnection.mockRejectedValue(new Error('segredo'));
    await expect(controller.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });

  it('rejeita resultado inesperado', async () => {
    verifyConnection.mockResolvedValue(false);
    await expect(controller.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });
});
