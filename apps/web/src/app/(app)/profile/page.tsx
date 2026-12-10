import { ProfilePage } from '@/features/profile/profile-page';
import { messages } from '@/messages/pt-BR';

export const metadata = { title: `${messages.profile.title} · ${messages.app.name}` };

export default function Profile() {
  return <ProfilePage />;
}
