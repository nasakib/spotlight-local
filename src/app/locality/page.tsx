import { Suspense } from 'react';
import { EventRecommendationsClient } from '@/features/events';
import { DealsClient } from './deals-client';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TicketCheck, Percent } from 'lucide-react';

import { requireUser } from '@/lib/server-auth';
import { GigsClient } from './gigs-client';
import { Briefcase } from 'lucide-react';
import { HarmonyIndex } from '@/features/spotlight/HarmonyIndex';

export default async function LocalityPage() {
  let userId = 'mock-user-id';
  try {
    const user = await requireUser();
    userId = user.uid;
  } catch {
    // Ignore if not logged in for UI display
  }
  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-primary flex items-center justify-center gap-3">
          Locality
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground font-medium">
          Discover the best events and deals happening around you.
        </p>
      </header>

      <HarmonyIndex />

      <Tabs defaultValue="events" className="w-full">
        <div className="flex justify-center mb-8">
          <TabsList className="bg-muted/50 p-1.5 rounded-2xl h-14 w-full max-w-lg grid grid-cols-3">
            <TabsTrigger value="events" className="rounded-xl h-full font-bold text-sm">
              <TicketCheck className="h-4 w-4 mr-2" />
              Events
            </TabsTrigger>
            <TabsTrigger value="deals" className="rounded-xl h-full font-bold text-sm">
              <Percent className="h-4 w-4 mr-2" />
              Deals
            </TabsTrigger>
            <TabsTrigger value="gigs" className="rounded-xl h-full font-bold text-sm">
              <Briefcase className="h-4 w-4 mr-2" />
              Gigs
            </TabsTrigger>
          </TabsList>
        </div>
        
        <TabsContent value="events" className="mt-0 animate-in fade-in-50 duration-500">
          <Suspense fallback={<div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>}>
            <div className="-mt-12">
              <EventRecommendationsClient />
            </div>
          </Suspense>
        </TabsContent>
        
        <TabsContent value="deals" className="mt-0 animate-in fade-in-50 duration-500">
          <Suspense fallback={<div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>}>
            <div className="-mt-12">
              <DealsClient />
            </div>
          </Suspense>
        </TabsContent>

        <TabsContent value="gigs" className="mt-0 animate-in fade-in-50 duration-500">
          <Suspense fallback={<div className="flex justify-center py-12"><div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full" /></div>}>
            <div className="pt-4">
              <GigsClient currentUserId={userId} />
            </div>
          </Suspense>
        </TabsContent>
      </Tabs>
    </div>
  );
}

