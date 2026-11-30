import { Skeleton } from '@/components/ui/skeleton';

export default function UserProfileLoading() {
  return (
    <main className="w-full max-w-5xl mx-auto px-4 py-4 space-y-4">
      <div className="rounded-3xl border border-border/30 p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
      <div className="rounded-3xl border border-border/30 p-4 sm:p-6 space-y-3">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-16 w-full rounded-2xl" />
      </div>
    </main>
  );
}
