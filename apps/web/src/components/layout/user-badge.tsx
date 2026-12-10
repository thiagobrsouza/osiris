import { messages } from '@/messages/pt-BR';
import { initials, type Role } from './navigation';

export interface ShellUser {
  name: string;
  email: string | null;
  role: Role;
}

/** Avatar com iniciais, nome e perfil (rodapé da barra lateral). */
export function UserBadge({ user, compact = false }: { user: ShellUser; compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2 px-1 py-1">
      <span
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-pill bg-secondary-container text-label-sm text-on-secondary-container"
        aria-hidden
      >
        {initials(user.name)}
      </span>
      <div className={compact ? 'sr-only' : 'flex min-w-0 flex-col'}>
        <span className="truncate text-label-lg text-on-surface">{user.name}</span>
        <span className="truncate text-body-sm text-on-surface-variant">
          {messages.roles[user.role]}
        </span>
      </div>
    </div>
  );
}
