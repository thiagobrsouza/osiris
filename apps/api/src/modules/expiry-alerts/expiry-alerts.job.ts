import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import {
  addDays,
  daysBetween,
  fromIsoDate,
  todayIso,
  toIsoDate,
} from '../../common/validation/dates';
import type { ExpiryItemType, ExpiryMark } from '../../generated/prisma/client';
import { withJobLock } from '../../jobs/job-lock';
import { PrismaService } from '../../prisma/prisma.service';
import { assetCode } from '../assets/assets.service';
import { Mailer } from '../notifications/mailer';
import { expiryDigestEmail, type ExpiryDigestItem } from '../notifications/templates';
import type { AlertSettings } from '../settings/alert-settings';
import { MailSettingsService } from '../settings/mail-settings.service';

interface DueItem {
  type: ExpiryItemType;
  id: string;
  clientId: string;
  expiry: Date;
  mark: ExpiryMark;
  digest: ExpiryDigestItem;
}

interface Recipient {
  email: string;
  name: string | null;
  role: 'ADMIN' | 'MANAGER' | 'ANALYST' | null;
  allClients: boolean;
  clientIds: Set<string>;
}

export interface ExpiryRunResult {
  items: number;
  emails: number;
}

/** "28/02/2027" a partir de "2027-02-28". */
const brDate = (iso: string) => iso.split('-').reverse().join('/');

/**
 * H25: job diário de vencimentos (07:00, horário de Brasília).
 * Cada item não arquivado recebe no máximo um aviso por marco (primeiro aviso e reforço final)
 * para a mesma data de vencimento; quem entra direto na janela do reforço recebe só o reforço.
 * Cada destinatário recebe um único e-mail com a lista do dia.
 */
@Injectable()
export class ExpiryAlertsJob {
  private readonly logger = new Logger(ExpiryAlertsJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
    private readonly settings: MailSettingsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Cron('0 7 * * *', { name: 'expiry-alerts', timeZone: 'America/Sao_Paulo' })
  async run(): Promise<void> {
    try {
      await this.runAt(new Date());
    } catch (error) {
      this.logger.error(
        { error: error instanceof Error ? error.message : String(error) },
        'Falha no job de vencimentos',
      );
    }
  }

  async runAt(now: Date): Promise<ExpiryRunResult> {
    let result: ExpiryRunResult = { items: 0, emails: 0 };
    await withJobLock(this.prisma, 'expiry-alerts', async () => {
      result = await this.process(todayIso(now));
    });
    return result;
  }

  private async process(today: string): Promise<ExpiryRunResult> {
    const alerts = await this.settings.getAlerts();
    const due = await this.pending(today, alerts);
    if (due.length === 0) return { items: 0, emails: 0 };

    const recipients = await this.recipients(alerts);
    const byEmail = new Map<string, { recipient: Recipient; items: DueItem[] }>();
    const counted = new Map<DueItem, number>();
    for (const item of due) {
      for (const r of recipients) {
        if (!this.receives(r, item.clientId)) continue;
        const entry = byEmail.get(r.email) ?? { recipient: r, items: [] };
        entry.items.push(item);
        byEmail.set(r.email, entry);
        counted.set(item, (counted.get(item) ?? 0) + 1);
      }
    }

    let emails = 0;
    for (const { recipient, items } of byEmail.values()) {
      items.sort(
        (a, b) =>
          a.digest.daysLeft - b.digest.daysLeft || a.digest.label.localeCompare(b.digest.label),
      );
      try {
        await this.mailer.send({
          to: recipient.email,
          ...expiryDigestEmail({
            name: recipient.name,
            items: items.map((i) => i.digest),
            link: this.config.APP_URL,
          }),
        });
        emails += 1;
      } catch (error) {
        // Sem endereço no log (dado pessoal).
        this.logger.warn(
          { error: error instanceof Error ? error.message : String(error) },
          'Aviso de vencimento não enviado',
        );
      }
    }

    // Itens sem destinatário ficam pendentes: avisam quando alguém passar a receber.
    const notified = due.filter((i) => counted.has(i));
    await this.prisma.expiryNotice.createMany({
      data: notified.map((i) => ({
        itemType: i.type,
        itemId: i.id,
        mark: i.mark,
        expiryDate: i.expiry,
        recipients: counted.get(i) ?? 0,
      })),
      skipDuplicates: true,
    });
    this.logger.log({ items: notified.length, emails }, 'Avisos de vencimento enviados');
    return { items: notified.length, emails };
  }

  /** Itens dentro da janela do primeiro aviso cujo marco atual ainda não foi avisado. */
  private async pending(today: string, alerts: AlertSettings): Promise<DueItem[]> {
    const window = (first: number) => ({
      gte: fromIsoDate(today),
      lte: fromIsoDate(addDays(today, first)),
    });
    const [assets, licenses] = await Promise.all([
      this.prisma.asset.findMany({
        where: { archivedAt: null, expiryDate: window(alerts.assets.first) },
        select: {
          id: true,
          number: true,
          name: true,
          clientId: true,
          expiryDate: true,
          client: { select: { name: true } },
        },
      }),
      this.prisma.license.findMany({
        where: { archivedAt: null, expiryDate: window(alerts.licenses.first) },
        select: {
          id: true,
          name: true,
          clientId: true,
          expiryDate: true,
          client: { select: { name: true } },
        },
      }),
    ]);

    const base = this.config.APP_URL.replace(/\/$/, '');
    const items: DueItem[] = [];
    const add = (
      type: ExpiryItemType,
      row: { id: string; clientId: string; expiryDate: Date | null; client: { name: string } },
      label: string,
      final: number,
      link: string,
    ) => {
      if (!row.expiryDate) return;
      const expiry = toIsoDate(row.expiryDate);
      const daysLeft = daysBetween(today, expiry);
      const mark: ExpiryMark = daysLeft <= final ? 'FINAL' : 'FIRST';
      items.push({
        type,
        id: row.id,
        clientId: row.clientId,
        expiry: row.expiryDate,
        mark,
        digest: {
          kind: type === 'ASSET' ? 'Garantia' : 'Licença',
          label,
          client: row.client.name,
          expiryDate: brDate(expiry),
          daysLeft,
          final: mark === 'FINAL',
          link,
        },
      });
    };
    for (const a of assets)
      add(
        'ASSET',
        a,
        `${assetCode(a.number)} ${a.name}`,
        alerts.assets.final,
        `${base}/assets/${a.id}`,
      );
    for (const l of licenses) add('LICENSE', l, l.name, alerts.licenses.final, `${base}/licenses`);
    if (items.length === 0) return [];

    const sent = await this.prisma.expiryNotice.findMany({
      where: { itemId: { in: items.map((i) => i.id) } },
      select: { itemType: true, itemId: true, mark: true, expiryDate: true },
    });
    const key = (type: string, id: string, mark: string, expiry: Date) =>
      `${type}:${id}:${mark}:${toIsoDate(expiry)}`;
    const done = new Set(sent.map((s) => key(s.itemType, s.itemId, s.mark, s.expiryDate)));
    return items.filter((i) => !done.has(key(i.type, i.id, i.mark, i.expiry)));
  }

  /** Usuários ativos dos perfis marcados + e-mails extras (sem repetir endereço). */
  private async recipients(alerts: AlertSettings): Promise<Recipient[]> {
    const { managers, analysts, admins, extraEmails } = alerts.recipients;
    const roles = [
      ...(admins ? (['ADMIN'] as const) : []),
      ...(managers ? (['MANAGER'] as const) : []),
      ...(analysts ? (['ANALYST'] as const) : []),
    ];
    const users = roles.length
      ? await this.prisma.user.findMany({
          where: { role: { in: [...roles] }, status: 'ACTIVE', email: { not: null } },
          select: {
            email: true,
            name: true,
            role: true,
            allClients: true,
            clients: { select: { clientId: true } },
          },
        })
      : [];
    const list = new Map<string, Recipient>();
    for (const u of users) {
      list.set(u.email!, {
        email: u.email!,
        name: u.name,
        role: u.role as Recipient['role'],
        allClients: u.allClients,
        clientIds: new Set(u.clients.map((c) => c.clientId)),
      });
    }
    for (const email of extraEmails) {
      // Endereço extra recebe tudo; se já é usuário, mantém o filtro de clientes dele.
      if (!list.has(email))
        list.set(email, { email, name: null, role: null, allClients: true, clientIds: new Set() });
    }
    return [...list.values()];
  }

  private receives(r: Recipient, clientId: string): boolean {
    return r.role === 'ADMIN' || r.allClients || r.clientIds.has(clientId);
  }
}
