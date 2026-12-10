import { AuthCard } from '@/features/auth/auth-card';
import { ActivateForm } from '@/features/auth/activate-form';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.auth.activateTitle} · ${messages.app.name}` };

export default async function ActivatePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthCard>
      <ActivateForm token={typeof token === 'string' ? token : null} />
    </AuthCard>
  );
}
