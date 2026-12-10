// Cria o .env a partir do .env.example, gerando os segredos marcados com __GERAR__.
// Usado por `run setup` / `run dev` (run.sh e run.ps1). Não sobrescreve um .env existente.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const generators = {
  ENCRYPTION_KEY: () => randomBytes(32).toString('base64'),
  SESSION_SECRET: () => randomBytes(48).toString('base64url'),
};

if (existsSync('.env')) {
  process.stdout.write('.env já existe; nada a fazer.\n');
  process.exit(0);
}

const content = readFileSync('.env.example', 'utf8').replace(
  /^([A-Z_]+)=__GERAR__$/gm,
  (_line, name) =>
    `${name}=${(generators[name] ?? (() => randomBytes(32).toString('base64url')))()}`,
);
writeFileSync('.env', content, { mode: 0o600 });
process.stdout.write('.env criado com segredos novos.\n');
