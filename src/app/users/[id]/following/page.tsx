import { ConnectionList } from '@/features/pulse/components/connection-list';
import { Users, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default async function FollowingPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  return (
    <div className="w-full max-w-2xl mx-auto min-h-screen bg-background border border-border/20 rounded-2xl sm:rounded-3xl my-2 sm:my-4 overflow-hidden shadow-xl">
      <header className="sticky top-0 z-10 bg-background border-b px-4 py-4 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight text-primary flex items-center gap-2 mb-0">
          <Users className="h-5 w-5" /> Following
        </h1>
        <Link 
          href={`/users/${resolvedParams.id}`} 
          className="text-sm font-semibold text-muted-foreground hover:text-foreground flex items-center gap-1 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Profile
        </Link>
      </header>
      <div className="p-0">
        <ConnectionList 
          userId={resolvedParams.id} 
          type="following" 
          className="divide-y divide-border/40 w-full"
        />
      </div>
    </div>
  );
}
