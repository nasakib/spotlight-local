import { Suspense } from 'react';
import { AuthCard } from '@/features/auth/components/auth-card';
import { Icons } from '@/components/icons';

export default function SignUpPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Icons.spinner className="h-10 w-10" />
        </div>
      }
    >
      <AuthCard mode="signup" />
    </Suspense>
  );
}

