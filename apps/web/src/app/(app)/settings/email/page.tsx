import { AlertSettingsPage } from '@/features/alert-settings/alert-settings-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.settingsTabs.alerts} · ${messages.app.name}` };

export default function SettingsEmail() {
  return <AlertSettingsPage />;
}
