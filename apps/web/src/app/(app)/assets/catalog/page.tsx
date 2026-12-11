import { CatalogPage } from '@/features/catalog/catalog-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.catalog.title} · ${messages.app.name}` };

export default function AssetsCatalog() {
  return <CatalogPage />;
}
