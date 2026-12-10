import Image from 'next/image';
import { HelloStatus } from '@/features/system/hello-status';
import { messages } from '@/messages/pt-BR';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-6">
      <Image src="/logo.svg" alt={messages.app.name} width={160} height={40} priority />
      <section className="flex flex-col gap-3 rounded-card border border-outline-variant bg-surface p-6">
        <h1 className="text-xl font-semibold">{messages.home.title}</h1>
        <p className="text-on-surface-variant">{messages.home.description}</p>
        <HelloStatus />
      </section>
    </main>
  );
}
