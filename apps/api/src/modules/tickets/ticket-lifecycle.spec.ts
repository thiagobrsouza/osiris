import { describe, expect, it } from 'vitest';
import {
  elapsedSeconds,
  formatDuration,
  protocol,
  transition,
  type LifecycleState,
} from './ticket-lifecycle';

const t0 = new Date('2026-12-01T08:00:00Z');
const at = (hours: number) => new Date(t0.getTime() + hours * 3_600_000);
const fresh = (): LifecycleState => ({
  resolutionSeconds: 0,
  openPeriodStartedAt: t0,
  resolvedAt: null,
  closedAt: null,
});

describe('H16: tempo de resolução', () => {
  it('aberto mostra o tempo decorrido até agora', () => {
    expect(elapsedSeconds(fresh(), at(2))).toBe(7200);
  });

  it('resolver encerra o período; fechar depois não muda o total', () => {
    let state = fresh();
    state = { ...state, ...transition(state, 'IN_PROGRESS', 'RESOLVED', at(3)) };
    expect(state).toMatchObject({
      resolutionSeconds: 3 * 3600,
      openPeriodStartedAt: null,
      resolvedAt: at(3),
      closedAt: null,
    });
    expect(elapsedSeconds(state, at(10))).toBe(3 * 3600);
    state = { ...state, ...transition(state, 'RESOLVED', 'CLOSED', at(5)) };
    expect(state).toMatchObject({
      resolutionSeconds: 3 * 3600,
      closedAt: at(5),
      resolvedAt: at(3),
    });
  });

  it('reaberto e resolvido de novo soma os períodos em aberto', () => {
    let state = fresh();
    state = { ...state, ...transition(state, 'OPEN', 'CLOSED', at(1)) };
    state = { ...state, ...transition(state, 'CLOSED', 'OPEN', at(24)) };
    expect(state).toMatchObject({ openPeriodStartedAt: at(24), closedAt: null, resolvedAt: null });
    state = { ...state, ...transition(state, 'OPEN', 'RESOLVED', at(26)) };
    expect(state.resolutionSeconds).toBe(3 * 3600);
  });

  it('mudanças entre status ativos ou iguais não mexem no relógio', () => {
    expect(transition(fresh(), 'OPEN', 'IN_PROGRESS', at(1))).toEqual({});
    expect(transition(fresh(), 'CLOSED', 'CLOSED', at(1))).toEqual({});
  });

  it('formata como "2 d 4 h 15 min"', () => {
    expect(formatDuration(2 * 86400 + 4 * 3600 + 15 * 60 + 30)).toBe('2 d 4 h 15 min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(59)).toBe('menos de 1 min');
    expect(protocol(42)).toBe('INC-42');
  });
});
