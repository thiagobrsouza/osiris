import { SecuritySettingsPage } from '@/features/security-settings/security-settings-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.securitySettings.title} · ${messages.app.name}` };

export default function SettingsSecurity() {
  return <SecuritySettingsPage />;
}
