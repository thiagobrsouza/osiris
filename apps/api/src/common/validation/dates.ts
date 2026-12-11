import { z } from 'zod';

const DAY_MS = 86_400_000;

/** Datas sem hora (garantia, entrada, expiração) trafegam como "AAAA-MM-DD". */
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use uma data válida.')
  .refine(
    (v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && toIsoDate(fromIsoDate(v)) === v,
    'Use uma data válida.',
  );

export function fromIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00Z`);
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "Hoje" no fuso do Brasil (as datas de vencimento são dias de calendário). */
export function todayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

export function addDays(isoDay: string, days: number): string {
  return toIsoDate(new Date(fromIsoDate(isoDay).getTime() + days * DAY_MS));
}

/** Dias de `from` até `to` (negativo se já passou). */
export function daysBetween(from: string, to: string): number {
  return Math.round((fromIsoDate(to).getTime() - fromIsoDate(from).getTime()) / DAY_MS);
}

/** Janela de "vence em breve" das telas (H23, H24, H25). */
export const EXPIRING_WINDOW_DAYS = 30;

export type ExpirySituation = 'valid' | 'expiring' | 'expired';

export function expirySituation(expiry: Date | null, today: string): ExpirySituation {
  if (!expiry) return 'valid';
  const left = daysBetween(today, toIsoDate(expiry));
  if (left < 0) return 'expired';
  return left <= EXPIRING_WINDOW_DAYS ? 'expiring' : 'valid';
}
