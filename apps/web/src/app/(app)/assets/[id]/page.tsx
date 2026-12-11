import { AssetDetail } from '@/features/assets/asset-detail';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.assets.title} · ${messages.app.name}` };

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssetDetail id={id} />;
}
