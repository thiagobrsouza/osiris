import { AssetsPageView } from '@/features/assets/assets-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.assets.title} · ${messages.app.name}` };

export default function Assets() {
  return <AssetsPageView />;
}
