import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { TEST_ENV } from './test-env';

/**
 * Aplica as migrações pendentes no banco de testes (db-test) antes dos testes de integração.
 * Não apaga dados: o db-test é descartável (tmpfs) e recriado a cada `run test`; cada teste limpa o que usa.
 * O `run test` sobe o contêiner db-test; rodando à mão: `docker compose --profile test up -d db-test`.
 */
export default function setup(): void {
  const prismaCli = resolve(__dirname, '../../../../node_modules/prisma/build/index.js');
  try {
    execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
      cwd: resolve(__dirname, '../..'),
      env: { ...process.env, ...TEST_ENV, NODE_ENV: 'test' },
      stdio: 'pipe',
    });
  } catch (error) {
    const output = (error as { stderr?: Buffer; stdout?: Buffer }).stderr?.toString() ?? '';
    throw new Error(
      'Não foi possível preparar o banco de testes (db-test em localhost:5433).\n' +
        'Rode `run test` (sobe o contêiner) ou `docker compose --profile test up -d db-test`.\n' +
        output,
      { cause: error },
    );
  }
}
