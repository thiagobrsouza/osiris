import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './common/http/configure-app';
import { APP_CONFIG } from './config/config.module';
import { loadConfig } from './config/env';
import { loadEnvFile } from './config/load-env-file';

async function bootstrap(): Promise<void> {
  // O .env é lido antes de criar a aplicação; a validação acontece no ConfigModule.
  loadEnvFile();
  loadConfig(); // valida antes de subir: mensagem clara se faltar variável
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const config = app.get(APP_CONFIG);
  configureApp(app, config);
  await app.listen(config.API_PORT, '0.0.0.0');
}

bootstrap().catch((error: unknown) => {
  // Falha antes do logger existir (ex.: .env inválido): mensagem clara e saída com erro.
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
