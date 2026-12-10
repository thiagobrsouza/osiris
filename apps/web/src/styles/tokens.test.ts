import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from '@/lib/contrast';

/** Lê as variáveis de cor de um bloco (:root ou .dark) do tokens.css. */
function readTokens(block: ':root' | '.dark'): Record<string, string> {
  const css = readFileSync(resolve(__dirname, 'tokens.css'), 'utf8');
  const start = css.indexOf(`${block} {`);
  const body = css.slice(start, css.indexOf('\n}', start));
  const tokens: Record<string, string> = {};
  for (const match of body.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6});/g)) {
    tokens[match[1]!] = match[2]!;
  }
  return tokens;
}

const light = readTokens(':root');
const dark = { ...light, ...readTokens('.dark') };

/** Pares [texto, fundo, mínimo]: 4,5 para texto (WCAG AA), 3 para bordas/ícones de controle. */
const PAIRS: Array<[string, string, number]> = [
  ['on-surface', 'background', 4.5],
  ['on-surface', 'surface-lowest', 4.5],
  ['on-surface', 'surface-low', 4.5],
  ['on-surface-variant', 'surface-lowest', 4.5],
  ['on-surface-variant', 'surface', 4.5],
  ['on-primary', 'primary', 4.5],
  ['on-primary', 'primary-hover', 4.5],
  ['on-secondary', 'secondary', 4.5],
  ['on-secondary-container', 'secondary-container', 4.5],
  ['primary', 'surface-lowest', 4.5],
  ['on-danger', 'danger', 4.5],
  ['danger', 'surface-lowest', 4.5],
  ['success', 'surface-lowest', 4.5],
  ['warning', 'surface-lowest', 4.5],
  ['info', 'surface-lowest', 4.5],
  ['on-success-container', 'success-container', 4.5],
  ['on-warning-container', 'warning-container', 4.5],
  ['on-danger-container', 'danger-container', 4.5],
  ['on-info-container', 'info-container', 4.5],
  ['outline', 'surface-lowest', 3],
  ['focus', 'surface', 3],
];

describe.each([
  ['claro', light],
  ['escuro', dark],
])('tokens do tema %s', (_name, tokens) => {
  it.each(PAIRS)('%s sobre %s atinge o contraste mínimo', (fg, bg, min) => {
    expect(tokens[fg], `token --color-${fg}`).toBeDefined();
    expect(tokens[bg], `token --color-${bg}`).toBeDefined();
    expect(contrastRatio(tokens[fg]!, tokens[bg]!)).toBeGreaterThanOrEqual(min);
  });
});
