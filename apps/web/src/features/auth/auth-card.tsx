import { ArrowLeft, Eye } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { messages } from '@/messages/pt-BR';

/** Moldura das telas de acesso (login, recuperar senha, ativar conta), conforme docs/design. */
export function AuthCard({
  tagline = messages.auth.tagline,
  backToLogin = false,
  children,
}: {
  tagline?: string;
  backToLogin?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between gap-2 p-4">
        {backToLogin ? (
          <Link
            href="/login"
            className="inline-flex items-center gap-1 text-label-lg text-on-surface-variant hover:text-on-surface"
          >
            <ArrowLeft size={16} aria-hidden />
            {messages.auth.backToLogin}
          </Link>
        ) : (
          <span />
        )}
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-8">
        <article className="flex w-full max-w-md flex-col gap-6 rounded-card border border-outline-variant bg-surface-lowest p-8 dark:bg-surface-low">
          <div className="flex items-center gap-3">
            <span className="inline-flex size-10 items-center justify-center rounded-control bg-primary text-on-primary">
              <Eye size={22} aria-hidden />
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-headline-md text-on-surface">
                {messages.app.name}
              </span>
              <span className="text-body-sm text-on-surface-variant">{tagline}</span>
            </div>
          </div>
          {children}
        </article>
      </main>
      <footer className="p-4 text-center text-body-sm text-on-surface-variant">
        {messages.auth.footer}
      </footer>
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-control bg-danger-container px-3 py-2 text-body-md text-on-danger-container"
    >
      {message}
    </p>
  );
}
