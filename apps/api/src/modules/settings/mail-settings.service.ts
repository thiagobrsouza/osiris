import { Inject, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { decryptSecret, encryptSecret } from '../../common/security/crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ALERT_SETTING_KEY, parseAlertSettings, type AlertSettings } from './alert-settings';
import { MailProbe } from './mail-probe';
import {
  IMAP_SETTING_KEY,
  parseStoredImap,
  parseStoredSmtp,
  redact,
  SMTP_SETTING_KEY,
  type ImapInput,
  type ResolvedImap,
  type ResolvedSmtp,
  type SmtpInput,
  type StoredImap,
  type StoredSmtp,
} from './mail-settings';

/** O que a tela recebe: nunca a senha, só se existe uma guardada. */
export interface MailSettingsView {
  smtp: (StoredSmtp & { hasPassword: boolean }) | null;
  imap: (StoredImap & { hasPassword: boolean }) | null;
  /** De onde vem o envio/recebimento agora. */
  active: { smtp: 'custom' | 'env'; imap: 'custom' | 'env' | 'disabled' };
}

export interface ProbeResult {
  ok: boolean;
  message: string;
}

/**
 * H20: SMTP e IMAP configuráveis na tela, por cima do .env.
 * Senhas cifradas (AES-256-GCM, ENCRYPTION_KEY) em `settings.secret_enc`.
 */
@Injectable()
export class MailSettingsService {
  private smtpCache: ResolvedSmtp | null = null;
  private imapCache: { value: ResolvedImap | null } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly probe: MailProbe,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async view(): Promise<MailSettingsView> {
    const [smtpRow, imapRow] = await Promise.all([
      this.prisma.setting.findUnique({ where: { key: SMTP_SETTING_KEY } }),
      this.prisma.setting.findUnique({ where: { key: IMAP_SETTING_KEY } }),
    ]);
    const smtp = parseStoredSmtp(smtpRow?.value);
    const imap = parseStoredImap(imapRow?.value);
    const resolvedImap = await this.resolveImap();
    return {
      smtp: smtp ? { ...smtp, hasPassword: !!smtpRow?.secretEnc } : null,
      imap: imap ? { ...imap, hasPassword: !!imapRow?.secretEnc } : null,
      active: {
        smtp: smtp?.enabled ? 'custom' : 'env',
        imap: resolvedImap ? resolvedImap.source : 'disabled',
      },
    };
  }

  /** Envio: SMTP da tela se ativo; senão, o do .env. */
  async resolveSmtp(): Promise<ResolvedSmtp> {
    if (this.smtpCache) return this.smtpCache;
    const row = await this.prisma.setting.findUnique({ where: { key: SMTP_SETTING_KEY } });
    const stored = parseStoredSmtp(row?.value);
    this.smtpCache =
      stored?.enabled === true
        ? this.fromStoredSmtp(stored, row?.secretEnc ?? null)
        : {
            source: 'env',
            host: this.config.SMTP_HOST,
            port: this.config.SMTP_PORT,
            security: this.config.SMTP_SECURE ? 'SSL' : 'NONE',
            user: this.config.SMTP_USER,
            password: this.config.SMTP_PASSWORD,
            from: this.config.SMTP_FROM,
          };
    return this.smtpCache;
  }

  /** Recebimento: IMAP da tela se ativo; senão o do .env; sem nenhum, desativado (null). */
  async resolveImap(): Promise<ResolvedImap | null> {
    if (this.imapCache) return this.imapCache.value;
    const row = await this.prisma.setting.findUnique({ where: { key: IMAP_SETTING_KEY } });
    const stored = parseStoredImap(row?.value);
    let value: ResolvedImap | null = null;
    if (stored?.enabled) {
      value = { source: 'custom', ...stored, password: this.decrypt(row?.secretEnc ?? null) };
    } else if (this.config.IMAP_HOST) {
      value = {
        source: 'env',
        host: this.config.IMAP_HOST,
        port: this.config.IMAP_PORT,
        secure: this.config.IMAP_SECURE,
        user: this.config.IMAP_USER,
        password: this.config.IMAP_PASSWORD,
      };
    }
    this.imapCache = { value };
    return value;
  }

  async updateSmtp(actorId: string, input: SmtpInput, ip?: string): Promise<MailSettingsView> {
    const { password, ...stored } = input;
    await this.save(SMTP_SETTING_KEY, stored, password);
    this.smtpCache = null;
    await this.audit.record({
      actorId,
      action: 'settings.smtp.updated',
      entity: 'setting',
      entityId: null,
      summary: `SMTP ${stored.enabled ? 'ativo' : 'inativo'} (${stored.host}:${stored.port})`,
      ip,
    });
    return this.view();
  }

  async updateImap(actorId: string, input: ImapInput, ip?: string): Promise<MailSettingsView> {
    const { password, ...stored } = input;
    await this.save(IMAP_SETTING_KEY, stored, password);
    this.imapCache = null;
    await this.audit.record({
      actorId,
      action: 'settings.imap.updated',
      entity: 'setting',
      entityId: null,
      summary: `IMAP ${stored.enabled ? 'ativo' : 'inativo'} (${stored.host}:${stored.port})`,
      ip,
    });
    return this.view();
  }

  /** Testa os dados do formulário; sem senha digitada, usa a guardada (servidor sem autenticação: vazia). */
  async testSmtp(input: SmtpInput): Promise<ProbeResult> {
    const { password, ...stored } = input;
    const smtp = {
      ...this.fromStoredSmtp(stored, null),
      password: password || (await this.storedPassword(SMTP_SETTING_KEY)),
    };
    try {
      await this.probe.smtp(smtp);
      return { ok: true, message: 'Conexão com o servidor SMTP bem-sucedida.' };
    } catch (error) {
      return { ok: false, message: this.describe(error, smtp.password) };
    }
  }

  async testImap(input: ImapInput): Promise<ProbeResult> {
    const { password, ...stored } = input;
    const imap: ResolvedImap = {
      source: 'custom',
      ...stored,
      password: password || (await this.storedPassword(IMAP_SETTING_KEY)),
    };
    try {
      await this.probe.imap(imap);
      return { ok: true, message: 'Conexão com o servidor IMAP bem-sucedida.' };
    } catch (error) {
      return { ok: false, message: this.describe(error, imap.password) };
    }
  }

  // ---------- prazos e destinatários (H25) ----------

  async getAlerts(): Promise<AlertSettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: ALERT_SETTING_KEY } });
    return parseAlertSettings(row?.value);
  }

  async updateAlerts(actorId: string, input: AlertSettings, ip?: string): Promise<AlertSettings> {
    await this.prisma.setting.upsert({
      where: { key: ALERT_SETTING_KEY },
      create: { key: ALERT_SETTING_KEY, value: input },
      update: { value: input },
    });
    await this.audit.record({
      actorId,
      action: 'settings.alerts.updated',
      entity: 'setting',
      entityId: null,
      summary: `Alertas: licenças ${input.licenses.first}/${input.licenses.final} dias, garantias ${input.assets.first}/${input.assets.final} dias`,
      ip,
    });
    return input;
  }

  // ---------- apoio ----------

  private fromStoredSmtp(stored: StoredSmtp, secret: Uint8Array | null): ResolvedSmtp {
    const name = stored.fromName.replace(/"/g, '');
    return {
      source: 'custom',
      host: stored.host,
      port: stored.port,
      security: stored.security,
      user: stored.user,
      password: this.decrypt(secret),
      from: `"${name}" <${stored.user}>`,
    };
  }

  private async save(key: string, value: object, password: string | undefined): Promise<void> {
    const secretEnc = password ? encryptSecret(password, this.config.ENCRYPTION_KEY) : undefined;
    await this.prisma.setting.upsert({
      where: { key },
      create: { key, value, secretEnc: secretEnc ? new Uint8Array(secretEnc) : null },
      update: { value, ...(secretEnc ? { secretEnc: new Uint8Array(secretEnc) } : {}) },
    });
  }

  private async storedPassword(key: string): Promise<string> {
    const row = await this.prisma.setting.findUnique({
      where: { key },
      select: { secretEnc: true },
    });
    return this.decrypt(row?.secretEnc ?? null);
  }

  private decrypt(secret: Uint8Array | null): string {
    if (!secret) return '';
    try {
      return decryptSecret(secret, this.config.ENCRYPTION_KEY);
    } catch {
      throw new UnprocessableEntityException({
        code: 'SECRET_UNREADABLE',
        message:
          'Não foi possível ler a senha guardada (a ENCRYPTION_KEY mudou?). Digite a senha de novo.',
      });
    }
  }

  /** Erro do servidor para a tela, sem a senha. */
  private describe(error: unknown, password: string): string {
    const raw = error instanceof Error ? error.message : String(error);
    return redact(raw || 'Falha desconhecida ao conectar.', password).slice(0, 500);
  }
}
