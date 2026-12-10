'use client';

import { SettingsTabs } from '@/components/layout/settings-tabs';
import { UserBadge } from '@/components/layout/user-badge';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { LoadingState } from '@/components/ui/states';
import { useMe } from '@/lib/session';
import { messages } from '@/messages/pt-BR';
import { MfaCard } from './mfa-card';
import { ChangePasswordForm, ProfileDataForm } from './profile-forms';

const t = messages.profile;

/** T4: meu perfil (dados, senha, MFA para internos). */
export function ProfilePage() {
  const { data } = useMe();
  if (!data) return <LoadingState />;
  const { user } = data;
  const internal = user.role !== 'REQUESTER';

  return (
    <>
      <section className="flex flex-col gap-4">
        <PageHeader title={t.title} description={t.description} />
        {internal && <SettingsTabs role={user.role} />}
      </section>

      <Card className="flex-row flex-wrap items-center justify-between">
        <div className="flex items-center gap-3">
          <UserBadge user={user} />
          <StatusBadge tone="success">{t.statusActive}</StatusBadge>
        </div>
        {internal && (
          <div className="flex flex-col text-right">
            <span className="text-body-sm text-on-surface-variant">{t.clientScope}</span>
            <span className="text-label-lg">
              {user.allClients || user.role === 'ADMIN' ? t.allClients : t.someClients}
            </span>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <ProfileDataForm user={user} />
        <ChangePasswordForm />
      </div>

      {internal && <MfaCard user={user} />}
    </>
  );
}
