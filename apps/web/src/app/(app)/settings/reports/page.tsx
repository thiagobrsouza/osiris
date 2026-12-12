import { ReportsPage } from '@/features/reports/reports-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.reports.title} · ${messages.app.name}` };

export default function SettingsReports() {
  return <ReportsPage />;
}
