import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { TEST_ENV } from './test-env';

/** Cliente Prisma apontando para o db-test, para preparar e conferir dados nos testes. */
export function createTestPrisma(): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: TEST_ENV.DATABASE_URL }) });
}
