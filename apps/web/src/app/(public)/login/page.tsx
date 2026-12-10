import { Suspense } from 'react';
import { LoadingState } from '@/components/ui/states';
import { AuthCard } from '@/features/auth/auth-card';
import { LoginForm } from '@/features/auth/login-form';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.auth.loginTitle} · ${messages.app.name}` };

export default function LoginPage() {
  return (
    <AuthCard>
      <Suspense fallback={<LoadingState />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
