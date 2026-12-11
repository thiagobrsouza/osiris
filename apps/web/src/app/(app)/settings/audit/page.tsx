import { AuditPage } from '@/features/audit/audit-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.audit.title} · ${messages.app.name}` };

export default function SettingsAudit() {
  return <AuditPage />;
}
