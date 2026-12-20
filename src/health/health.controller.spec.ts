import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('retorna o estado público esperado', () => {
    expect(new HealthController().getHealth()).toEqual({ status: 'ok' });
  });
});
