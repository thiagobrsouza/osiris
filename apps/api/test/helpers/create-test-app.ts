import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/http/configure-app';
import { APP_CONFIG } from '../../src/config/config.module';

/** Sobe a aplicação completa em memória, com a mesma configuração HTTP de produção. */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, app.get(APP_CONFIG));
  await app.init();
  return app;
}
