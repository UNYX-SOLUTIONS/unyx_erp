import type { Metadata } from 'next';
import { TeamSettings } from '@/features/team/components/TeamSettings';

export const metadata: Metadata = {
  title: 'Usuarios',
};

export default function UsersSettingsPage() {
  return <TeamSettings />;
}
