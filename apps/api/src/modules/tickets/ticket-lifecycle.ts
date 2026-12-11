import type { TicketStatusCategory } from '../../generated/prisma/client';

export function protocol(number: number): string {
  return `INC-${number}`;
}

/** Resolvido ou fechado: o relógio do tempo de resolução está parado (H16). */
export function isTerminal(category: TicketStatusCategory): boolean {
  return category === 'RESOLVED' || category === 'CLOSED';
}

export interface LifecycleState {
  resolutionSeconds: number;
  openPeriodStartedAt: Date | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
}

/**
 * Campos que mudam com a troca de status (H12, H16):
 * - entrar em Resolvido/Fechado encerra o período em aberto e soma ao total;
 * - Resolvido → Fechado só marca o fechamento;
 * - voltar a um status ativo (reabertura) inicia um novo período.
 */
export function transition(
  state: LifecycleState,
  from: TicketStatusCategory,
  to: TicketStatusCategory,
  now: Date,
): Partial<LifecycleState> {
  if (from === to) return {};
  if (!isTerminal(to)) {
    if (!isTerminal(from)) return {};
    return { openPeriodStartedAt: now, resolvedAt: null, closedAt: null };
  }
  const patch: Partial<LifecycleState> = {};
  if (!isTerminal(from)) {
    patch.resolutionSeconds = elapsedSeconds(state, now);
    patch.openPeriodStartedAt = null;
    patch.resolvedAt = now;
  }
  patch.closedAt = to === 'CLOSED' ? now : null;
  return patch;
}

/** Tempo total: soma dos períodos encerrados + o período atual, se aberto (H16). */
export function elapsedSeconds(
  state: Pick<LifecycleState, 'resolutionSeconds' | 'openPeriodStartedAt'>,
  now: Date,
): number {
  const running = state.openPeriodStartedAt
    ? Math.max(0, Math.floor((now.getTime() - state.openPeriodStartedAt.getTime()) / 1000))
    : 0;
  return state.resolutionSeconds + running;
}

/** Ex.: "2 d 4 h 15 min"; abaixo de 1 min, "menos de 1 min". */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'menos de 1 min';
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d && `${d} d`, h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}
