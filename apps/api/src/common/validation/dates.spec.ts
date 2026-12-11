import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, expirySituation, fromIsoDate, isoDate, todayIso } from './dates';

describe('datas de calendário', () => {
  it('valida AAAA-MM-DD de verdade', () => {
    expect(isoDate.safeParse('2026-02-28').success).toBe(true);
    expect(isoDate.safeParse('2026-02-30').success).toBe(false);
    expect(isoDate.safeParse('28/02/2026').success).toBe(false);
  });

  it('"hoje" segue o fuso de Brasília', () => {
    expect(todayIso(new Date('2026-12-11T02:00:00Z'))).toBe('2026-12-10');
    expect(todayIso(new Date('2026-12-11T04:00:00Z'))).toBe('2026-12-11');
  });

  it('situação: vigente, vence em até 30 dias, vencido', () => {
    const today = '2026-12-11';
    expect(expirySituation(null, today)).toBe('valid');
    expect(expirySituation(fromIsoDate('2027-01-11'), today)).toBe('valid');
    expect(expirySituation(fromIsoDate('2027-01-10'), today)).toBe('expiring');
    expect(expirySituation(fromIsoDate(today), today)).toBe('expiring');
    expect(expirySituation(fromIsoDate('2026-12-10'), today)).toBe('expired');
    expect(addDays(today, 30)).toBe('2027-01-10');
    expect(daysBetween(today, '2026-12-18')).toBe(7);
  });
});
