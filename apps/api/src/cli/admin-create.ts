import 'reflect-metadata';
import { HttpException, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppModule } from '../app.module';
import { normalizeEmail } from '../modules/auth/auth.service';
import { loadConfig } from '../config/env';
import { loadEnvFile } from '../config/load-env-file';
import { InviteService } from '../modules/auth/invite.service';
import { UsersService } from '../modules/users/users.service';
import { PrismaService } from '../prisma/prisma.service';

const USAGE =
  'Uso: run admin:create <nome> <e-mail>   (ex.: run admin:create "Maria Silva" maria@empresa.com.br)';

const argsSchema = z.object({
  name: z.string().trim().min(2, 'Informe o nome (pelo menos 2 letras).').max(120),
  email: z.email('E-mail inválido.').max(254),
});

export interface AdminCreateResult {
  ok: boolean;
  message: string;
}

/** Nome pode vir em várias palavras sem aspas: o último argumento é o e-mail. */
export function parseArgs(args: readonly string[]): { name: string; email: string } | string {
  if (args.length < 2) return USAGE;
  const parsed = argsSchema.safeParse({ name: args.slice(0, -1).join(' '), email: args.at(-1) });
  if (!parsed.success) return `${parsed.error.issues.map((i) => i.message).join(' ')}\n${USAGE}`;
  return parsed.data;
}

/**
 * ADR-033 / T055: cria um administrador Pendente e envia o convite para ele definir a senha.
 * Senha nunca passa por argumento. Rodar de novo para um admin ainda pendente reenvia o convite.
 */
export async function createAdmin(
  app: INestApplicationContext,
  args: readonly string[],
): Promise<AdminCreateResult> {
  const input = parseArgs(args);
  if (typeof input === 'string') return { ok: false, message: input };
  const prisma = app.get(PrismaService);
  const invites = app.get(InviteService);
  const email = normalizeEmail(input.email);

  const existing = await prisma.user.findFirst({
    where: { email },
    select: { id: true, name: true, email: true, status: true, role: true },
  });
  try {
    if (existing) {
      if (existing.role !== 'ADMIN' || existing.status !== 'PENDING') {
        return { ok: false, message: `Já existe um usuário com o e-mail ${email}.` };
      }
      await invites.send(existing, null);
      return {
        ok: true,
        message: `Administrador ${existing.name} já estava pendente: convite reenviado para ${email}.`,
      };
    }
    const created = await app
      .get(UsersService)
      .create(
        {
          name: input.name,
          email,
          role: 'ADMIN',
          mfaRequired: false,
          sendInvite: false,
          allClients: false,
          clientIds: [],
        },
        null,
      );
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: created.id },
      select: { id: true, name: true, email: true, status: true },
    });
    try {
      await invites.send(user, null);
    } catch (error) {
      return {
        ok: false,
        message:
          `Administrador ${user.name} criado, mas o e-mail do convite falhou (${error instanceof Error ? error.message : String(error)}). ` +
          'Confira SMTP_* no .env e rode o mesmo comando de novo para reenviar.',
      };
    }
    return {
      ok: true,
      message: `Administrador ${user.name} criado. Convite enviado para ${email} (vale 72 horas).`,
    };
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
    const result = await createAdmin(app, process.argv.slice(2));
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
