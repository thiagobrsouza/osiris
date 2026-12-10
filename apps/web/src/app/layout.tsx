import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { messages } from '@/messages/pt-BR';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: messages.app.name,
  description: messages.app.tagline,
  icons: { icon: '/logo.svg' },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
