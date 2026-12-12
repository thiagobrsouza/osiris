import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { APP_CONFIG, ConfigModule, type AppConfig } from './config/config.module';
import { AuthCommonModule } from './common/auth/auth-common.module';
import { PermissionGuard } from './common/auth/permission.guard';
import { SessionGuard } from './common/auth/session.guard';
import { THROTTLE_TTL_MS } from './common/http/throttle';
import { ApiTokensModule } from './modules/api-tokens/api-tokens.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UsersModule } from './modules/users/users.module';
import { ClientsModule } from './modules/clients/clients.module';
import { RequestersModule } from './modules/requesters/requesters.module';
import { ImportsModule } from './modules/imports/imports.module';
import { ReportsModule } from './modules/reports/reports.module';
import { OnCallModule } from './modules/on-call/on-call.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { AssetsModule } from './modules/assets/assets.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { LicensesModule } from './modules/licenses/licenses.module';
import { ExpiryAlertsModule } from './modules/expiry-alerts/expiry-alerts.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ChangesModule } from './modules/changes/changes.module';
import { KbModule } from './modules/kb/kb.module';
import { InboundMailModule } from './modules/inbound-mail/inbound-mail.module';
import { SystemModule } from './modules/system/system.module';
import { PrismaModule } from './prisma/prisma.module';

/** Campos que nunca podem aparecer nos logs (spec 09). */
export const LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.token',
  '*.code',
  '*.email',
];

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.LOG_LEVEL,
          redact: { paths: LOG_REDACT_PATHS, censor: '[REDACTED]' },
          // Só o essencial de cada requisição: sem cabeçalhos, corpo ou query (dados pessoais).
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              url: req.url.split('?')[0],
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
          genReqId: (req, res) => {
            const existing = req.headers['x-request-id'];
            const id = typeof existing === 'string' && existing ? existing : crypto.randomUUID();
            res.setHeader('x-request-id', id);
            return id;
          },
          autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
          transport:
            config.NODE_ENV === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => [
        { name: 'default', ttl: THROTTLE_TTL_MS, limit: config.RATE_LIMIT_PER_MINUTE },
      ],
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    SettingsModule,
    AuthCommonModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    ClientsModule,
    RequestersModule,
    ImportsModule,
    ReportsModule,
    OnCallModule,
    PrivacyModule,
    TicketsModule,
    InboundMailModule,
    CatalogModule,
    AssetsModule,
    LicensesModule,
    ExpiryAlertsModule,
    DashboardModule,
    ChangesModule,
    KbModule,
    ApiTokensModule,
    HealthModule,
    SystemModule,
  ],
  providers: [
    // Ordem importa: limite de requisições, sessão e, por fim, permissões.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
