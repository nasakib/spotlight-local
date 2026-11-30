
"use client"

import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/shared/utils"

interface SkeletonCardProps {
    isFeatured?: boolean;
}

export function SkeletonCard({ isFeatured = false }: SkeletonCardProps) {
  return (
    <Card className={cn(
        "w-full overflow-hidden shadow-sm transition-all",
        isFeatured && "border-primary/50"
    )}>
      <Skeleton className="h-48 w-full" />
      <CardHeader>
        <div className="flex justify-between items-start gap-4">
            <Skeleton className="h-8 w-3/4" />
            <div className="flex flex-col items-end gap-2 shrink-0">
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-6 w-12" />
            </div>
        </div>
        <Skeleton className="h-5 w-full mt-1" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-3">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-2/3" />
        </div>
        <div className="flex items-center gap-3">
            <Skeleton className="h-5 w-5 rounded-full" />
            <Skeleton className="h-5 w-1/3" />
        </div>
         {isFeatured && (
            <div className="bg-muted p-3 rounded-lg space-y-2">
                <div className="flex items-center gap-2">
                     <Skeleton className="h-5 w-5 rounded-full" />
                     <Skeleton className="h-5 w-32" />
                </div>
                <Skeleton className="h-4 w-full" />
                 <Skeleton className="h-4 w-5/6" />
            </div>
        )}
      </CardContent>
      <CardFooter className="bg-muted p-4 flex gap-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </CardFooter>
    </Card>
  )
}

