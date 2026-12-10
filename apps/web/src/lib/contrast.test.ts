import { describe, expect, it } from 'vitest';
import { contrastRatio, relativeLuminance } from './contrast';

describe('contrast', () => {
  it('preto sobre branco é 21:1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
  });

  it('é simétrico', () => {
    expect(contrastRatio('#0e4e41', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#0e4e41'));
  });

  it('recusa cores fora do formato #rrggbb', () => {
    expect(() => relativeLuminance('red')).toThrow('Cor inválida');
  });
});
