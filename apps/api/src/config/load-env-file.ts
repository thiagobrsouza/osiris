import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Em desenvolvimento, carrega o .env da raiz do repositório (as variáveis já definidas no ambiente têm prioridade).
 * Em produção e nos contêineres, as variáveis vêm do docker compose.
 */
export function loadEnvFile(): void {
  if (process.env.NODE_ENV === 'production') return;
  const file = resolve(__dirname, '../../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}
