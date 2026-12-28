import type { Metadata } from 'next';
import { LogisticsControlCenterPage } from '@/features/logistics/components/control-center/LogisticsControlCenterPage';

export const metadata: Metadata = {
  title: 'Centro de control logístico',
};

export default function ControlCenterPage() {
  return <LogisticsControlCenterPage />;
}
