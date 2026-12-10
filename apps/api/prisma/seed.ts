/**
 * Dados de exemplo para desenvolvimento e demonstração. Idempotente: pode rodar várias vezes.
 * Uso: `run setup` (ou `npm run db:seed -w @osiris/api`).
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

import { loadEnvFile } from '../src/config/load-env-file';
import { WELCOME_SETTING_KEY } from '../src/modules/system/system.constants';

export async function seed(prisma: PrismaClient): Promise<void> {
  await prisma.setting.upsert({
    where: { key: WELCOME_SETTING_KEY },
    update: {},
    create: {
      key: WELCOME_SETTING_KEY,
      value: { message: 'Osiris conectado ao banco de dados.' },
    },
  });
}

async function main(): Promise<void> {
  loadEnvFile();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL não definida. Rode `run setup`.');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await seed(prisma);
    process.stdout.write('Dados de exemplo aplicados.\n');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    process.stderr.write(
      `Falha no seed: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  });
}
