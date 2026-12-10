import { UsersPage } from '@/features/users/users-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.users.title} · ${messages.app.name}` };

export default function SettingsUsers() {
  return <UsersPage />;
}
