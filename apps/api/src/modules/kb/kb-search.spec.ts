import { describe, expect, it } from 'vitest';
import { excerpt, toPrefixQuery } from './kb-search';

describe('busca da base de conhecimento', () => {
  it('vira prefixos e ignora sintaxe de tsquery', () => {
    expect(toPrefixQuery('Impressora  não imprime')).toBe('impressora:* & não:* & imprime:*');
    expect(toPrefixQuery("a & b | !c:* ('x')")).toBe('a:* & b:* & c:* & x:*');
    expect(toPrefixQuery('  !!  ')).toBeNull();
  });

  it('trecho sem Markdown nem HTML', () => {
    expect(
      excerpt(
        '# Título\n\nUse o **comando** `ipconfig` e veja [o guia](http://x).\n<script>alert(1)</script>',
      ),
    ).toBe('Título Use o comando ipconfig e veja o guia. alert(1)');
    expect(excerpt('a'.repeat(300), 10)).toBe('aaaaaaaaa…');
  });
});
