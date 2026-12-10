import type { PrismaService } from '../prisma/prisma.service';

/** Tempo máximo de um job segurando a trava. */
const MAX_JOB_MS = 10 * 60 * 1000;

/**
 * Executa `fn` só se conseguir a trava do PostgreSQL (advisory lock) para `name`.
 * Evita o mesmo job rodando duas vezes (ex.: duas instâncias da API). Devolve false se outro já roda.
 * A trava é de transação: o PostgreSQL a libera sozinho no fim, mesmo se o processo cair.
 */
export async function withJobLock(
  prisma: PrismaService,
  name: string,
  fn: () => Promise<void>,
): Promise<boolean> {
  return prisma.$transaction(
    async (tx) => {
      const [row] = await tx.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_xact_lock(hashtext(${name})) AS locked`;
      if (!row?.locked) return false;
      await fn();
      return true;
    },
    { timeout: MAX_JOB_MS, maxWait: 10_000 },
  );
}
