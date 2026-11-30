import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function PlanLoading() {
  return (
    <main className="w-full max-w-3xl mx-auto px-4 py-4">
      <div className="space-y-4 text-center mb-10">
        <Skeleton className="h-6 w-48 mx-auto" />
        <Skeleton className="h-12 w-3/4 mx-auto" />
      </div>
      <Card className="rounded-[2.5rem]">
        <CardHeader className="p-8 space-y-3">
          <Skeleton className="h-9 w-3/4" />
          <Skeleton className="h-6 w-full" />
        </CardHeader>
        <CardContent className="p-8 space-y-4">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </CardContent>
        <CardFooter className="p-8">
          <Skeleton className="h-14 w-full rounded-[1.5rem]" />
        </CardFooter>
      </Card>
    </main>
  );
}
