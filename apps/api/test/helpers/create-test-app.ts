import type { INestApplication } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/http/configure-app';
import { APP_CONFIG } from '../../src/config/config.module';
import type { AppConfig } from '../../src/config/env';

/**
 * Sobe a aplicação completa em memória, com a mesma configuração HTTP de produção.
 * Os jobs agendados ficam parados: os testes chamam cada job com relógio controlado.
 * `http` altera só a configuração HTTP (ex.: documentação como em produção).
 */
export async function createTestApp(http: Partial<AppConfig> = {}): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, { ...app.get(APP_CONFIG), ...http });
  await app.init();
  for (const job of app.get(SchedulerRegistry).getCronJobs().values()) await job.stop();
  return app;
}
