import type { Metadata } from 'next';
import { MetaFeedSettings } from '@/features/integrations/meta/components/MetaFeedSettings';

export const metadata: Metadata = {
  title: 'Meta Commerce',
};

export default function MetaCommerceSettingsPage() {
  return <MetaFeedSettings />;
}
