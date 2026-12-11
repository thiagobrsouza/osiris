import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from './markdown';

describe('Markdown sanitizado (H26)', () => {
  it('formata Markdown e descarta HTML bruto, scripts e links perigosos', () => {
    const { container } = render(
      <Markdown>
        {[
          '# Solução',
          'Use **ipconfig** e veja [o guia](https://exemplo.test/guia).',
          '<script>alert(1)</script><img src=x onerror="alert(2)">',
          '[clique](javascript:alert(3)) e [dados](data:text/html,<b>x</b>)',
          '',
          '| a | b |',
          '|---|---|',
          '| 1 | 2 |',
        ].join('\n')}
      </Markdown>,
    );
    expect(screen.getByRole('heading', { name: 'Solução' })).toBeInTheDocument();
    expect(screen.getByText('ipconfig').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: 'o guia' })).toHaveAttribute(
      'href',
      'https://exemplo.test/guia',
    );
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(container.querySelector('script, img, [onerror]')).toBeNull();
    expect(container.innerHTML).not.toMatch(/javascript:|data:text/);
    expect(screen.queryByRole('link', { name: 'clique' })).toBeNull();
  });
});
