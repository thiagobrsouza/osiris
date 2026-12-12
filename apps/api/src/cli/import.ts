import 'reflect-metadata';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { HttpException, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { loadConfig } from '../config/env';
import { loadEnvFile } from '../config/load-env-file';
import {
  type ImportKind,
  type ImportResult,
  ImportsService,
} from '../modules/imports/imports.service';

const USAGE =
  'Uso: run import <clientes|requisitantes> <arquivo.csv|arquivo.xlsx>   (ex.: run import clientes ./clientes.xlsx)';

const KINDS: Record<string, ImportKind> = { clientes: 'clients', requisitantes: 'requesters' };

export interface ImportCliResult {
  ok: boolean;
  message: string;
}

export function formatReport(result: ImportResult): string {
  const label = result.kind === 'clients' ? 'clientes' : 'requisitantes';
  const lines = [`${result.created} de ${result.total} ${label} cadastrados.`];
  if (result.kind === 'requesters' && result.created > 0) {
    lines.push('Cada requisitante cadastrado recebeu o convite por e-mail.');
  }
  for (const issue of result.errors) lines.push(`  Linha ${issue.line}: ${issue.message}`);
  for (const issue of result.warnings)
    lines.push(`  Linha ${issue.line} (aviso): ${issue.message}`);
  return lines.join('\n');
}

/** H31 / ADR-022: mesma importação da tela, executada como Sistema (sem restrição de clientes). */
export async function runImport(
  app: INestApplicationContext,
  args: readonly string[],
): Promise<ImportCliResult> {
  const kind = KINDS[(args[0] ?? '').toLowerCase()];
  const path = args[1];
  if (!kind || !path || args.length > 2) return { ok: false, message: USAGE };
  let buffer: Buffer;
  try {
    buffer = await readFile(path);
  } catch {
    return { ok: false, message: `Arquivo não encontrado ou sem permissão de leitura: ${path}` };
  }
  try {
    const result = await app
      .get(ImportsService)
      .import(null, kind, { buffer, filename: basename(path) });
    return { ok: result.errors.length === 0, message: formatReport(result) };
  } catch (error) {
    if (error instanceof HttpException) {
      const body = error.getResponse() as { message?: string };
      return { ok: false, message: body.message ?? error.message };
    }
    throw error;
  }
}

async function main(): Promise<void> {
  loadEnvFile();
  loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const result = await runImport(app, process.argv.slice(2));
    process.stdout.write(`${result.message}\n`);
    process.exitCode = result.ok ? 0 : 1;
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
