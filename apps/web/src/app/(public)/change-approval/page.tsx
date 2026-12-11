import { AuthCard } from '@/features/auth/auth-card';
import { ChangeApprovalByLink } from '@/features/changes/change-approval';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.changes.linkTitle} · ${messages.app.name}` };

/** H27: aprovação de GMUD pelo link do e-mail (sem login; o token é de uso único). */
export default async function ChangeApprovalPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  return (
    <AuthCard>
      <ChangeApprovalByLink token={typeof token === 'string' ? token : null} />
    </AuthCard>
  );
}
