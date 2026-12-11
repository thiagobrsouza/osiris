import { LicensesPageView } from '@/features/licenses/licenses-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.licenses.title} · ${messages.app.name}` };

export default function Licenses() {
  return <LicensesPageView />;
}
