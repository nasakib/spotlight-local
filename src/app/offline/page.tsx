import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Offline | Spotlight Local',
  description: 'You are currently offline. Your saved plans are still available.',
};

export default function OfflinePage() {
  return <OfflineClient />;
}

import OfflineClient from './offline-client';

