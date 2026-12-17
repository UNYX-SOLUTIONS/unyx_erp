import type { Metadata } from 'next';
import { RolesSettings } from '@/features/roles/components/RolesSettings';

export const metadata: Metadata = {
  title: 'Roles y permisos',
};

export default function RolesSettingsPage() {
  return <RolesSettings />;
}
