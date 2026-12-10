import { notFound } from 'next/navigation';
import { messages } from '@/messages/pt-BR';
import { DesignCatalog } from './design-catalog';

/** Catálogo /_design: só em desenvolvimento (spec 03, T010). */
export default function DesignPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DesignCatalog />;
}

export const metadata = { title: `${messages.design.title} · ${messages.app.name}` };
