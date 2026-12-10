// Cria o .env a partir do .env.example, gerando os segredos marcados com __GERAR__.
// Usado por `run setup` / `run dev` (run.sh e run.ps1).
// Se o .env já existe, só acrescenta as variáveis novas do exemplo; nunca altera valores existentes.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const generators = {
  ENCRYPTION_KEY: () => randomBytes(32).toString('base64'),
  SESSION_SECRET: () => randomBytes(48).toString('base64url'),
  SEED_USER_PASSWORD: () => randomBytes(12).toString('base64url'),
};

const fill = (line) =>
  line.replace(
    /^([A-Z_]+)=__GERAR__$/,
    (_l, name) =>
      `${name}=${(generators[name] ?? (() => randomBytes(32).toString('base64url')))()}`,
  );

const example = readFileSync('.env.example', 'utf8').split(/\r?\n/);

if (!existsSync('.env')) {
  writeFileSync('.env', example.map(fill).join('\n'), { mode: 0o600 });
  process.stdout.write('.env criado com segredos novos.\n');
  process.exit(0);
}

const current = readFileSync('.env', 'utf8');
const defined = new Set([...current.matchAll(/^([A-Z_]+)=/gm)].map((m) => m[1]));
const missing = example.filter((line) => {
  const name = /^([A-Z_]+)=/.exec(line)?.[1];
  return name && !defined.has(name);
});

if (missing.length === 0) {
  process.stdout.write('.env já existe e está completo.\n');
} else {
  const prefix = current.endsWith('\n') ? '' : '\n';
  appendFileSync(
    '.env',
    `${prefix}\n# Acrescentado pelo run setup\n${missing.map(fill).join('\n')}\n`,
  );
  const names = missing.map((line) => line.split('=')[0]).join(', ');
  process.stdout.write(`.env completado com: ${names}\n`);
}
