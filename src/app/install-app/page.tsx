import { Metadata } from 'next';
import { Suspense } from 'react';
import InstallAppClient from './install-app-client';

export const metadata: Metadata = {
  title: 'Install Spotlight Local App',
  description: 'Install Spotlight Local on your home screen for the best experience.',
};

export default function InstallAppPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <InstallAppClient />
    </Suspense>
  );
}

