import { ApiTokensPage } from '@/features/api-tokens/api-tokens-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.apiTokens.title} · ${messages.app.name}` };

export default function SettingsApiTokens() {
  return <ApiTokensPage />;
}
