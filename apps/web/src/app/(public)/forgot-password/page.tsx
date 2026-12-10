import { AuthCard } from '@/features/auth/auth-card';
import { ForgotPasswordForm } from '@/features/auth/forgot-password-form';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.auth.forgotTitle} · ${messages.app.name}` };

export default function ForgotPasswordPage() {
  return (
    <AuthCard tagline={messages.auth.recoveryTagline} backToLogin>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
