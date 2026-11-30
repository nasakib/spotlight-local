'use client';

import { useState, useEffect, useCallback } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Icons } from '@/components/icons';
import { CalendarRange, CheckCircle2, UserMinus, Clock } from 'lucide-react';
import type { Reservation } from '@/lib/types';
import { 
  getBusinessReservationsAction, 
  confirmReservationAction, 
  markNoShowAction 
} from './actions';
import { format } from 'date-fns';

export default function BusinessReservationsPage() {
  const { user, loading: isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<string>('pending');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/signin?redirect=/business/reservations');
    }
  }, [user, isUserLoading, router]);

  const fetchReservations = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const result = await getBusinessReservationsAction(user.uid, filter === 'all' ? undefined : filter, 50);
      if (result.error) throw new Error(result.error);
      setReservations(result.reservations || []);
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to fetch reservations',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }, [user, filter, toast]);

  useEffect(() => {
    if (user) {
      fetchReservations();
    }
  }, [user, filter, fetchReservations]);

  const handleAction = async (action: 'confirm' | 'noshow', reservationId: string) => {
    if (!user) return;
    try {
      let result;
      const idToken = await user.getIdToken();
      if (action === 'confirm') {
        result = await confirmReservationAction(idToken, reservationId, user.uid);
      } else if (action === 'noshow') {
        result = await markNoShowAction(idToken, reservationId, user.uid);
      }
      
      if (result?.error) throw new Error(result.error);
      
      toast({ title: 'Success', description: `Reservation marked as ${action === 'confirm' ? 'confirmed' : 'no-show'}` });
      fetchReservations();
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update reservation',
        variant: 'destructive',
      });
    }
  };

  if (!user) return null;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 sm:py-12">
      <header className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-primary flex items-center gap-3">
            <CalendarRange className="h-8 w-8" />
            Reservations
          </h1>
          <p className="mt-2 text-muted-foreground">
            Manage incoming bookings, table flow, and user reliability.
          </p>
        </div>
        <Button onClick={() => router.push('/business/dashboard')} variant="outline">
          Back to Dashboard
        </Button>
      </header>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {['pending', 'confirmed', 'checked_in', 'cancelled', 'no_show', 'all'].map(status => (
          <Button 
            key={status}
            variant={filter === status ? 'default' : 'outline'}
            size="sm"
            onClick={() => setFilter(status)}
            className="capitalize rounded-full"
          >
            {status}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Icons.spinner className="h-10 w-10 text-primary" />
        </div>
      ) : reservations.length === 0 ? (
        <Card className="bg-muted border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-20 text-center">
            <CalendarRange className="h-12 w-12 text-muted-foreground/30 mb-4" />
            <h3 className="text-xl font-semibold mb-2">No Reservations Found</h3>
            <p className="text-muted-foreground max-w-sm">
              You don&apos;t have any reservations matching the &quot;{filter}&quot; status.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {reservations.map(reservation => (
            <Card key={reservation.id} className="overflow-hidden border-primary/10">
              <div className="flex flex-col md:flex-row">
                <div className="flex-1 p-6">
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <h3 className="text-xl font-bold">{reservation.userName}</h3>
                      <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                        <Clock className="h-4 w-4" />
                        <span className="font-medium text-foreground">
                          {format(new Date(reservation.expectedArrivalAt), 'PPp')}
                        </span>
                      </div>
                    </div>
                    <div className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider
                      ${reservation.status === 'pending' ? 'bg-yellow-500/10 text-yellow-600' :
                        reservation.status === 'confirmed' ? 'bg-blue-500/10 text-blue-600' :
                        reservation.status === 'checked_in' ? 'bg-emerald-500/10 text-emerald-600' :
                        'bg-red-500/10 text-red-600'
                      }
                    `}>
                      {reservation.status}
                    </div>
                  </div>
                  
                  {reservation.orderNote && (
                    <div className="mt-4 p-3 bg-muted rounded-lg text-sm border border-border/50">
                      <strong className="text-xs uppercase tracking-wider text-muted-foreground block mb-1">Customer Note</strong>
                      {reservation.orderNote}
                    </div>
                  )}

                  {reservation.orderItems && reservation.orderItems.length > 0 && (
                    <div className="mt-4">
                      <strong className="text-xs uppercase tracking-wider text-muted-foreground block mb-2">Pre-Order Items</strong>
                      <ul className="space-y-1">
                        {reservation.orderItems.map((item, idx) => (
                          <li key={idx} className="text-sm flex justify-between">
                            <span>{item.quantity}x {item.name}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
                
                <div className="bg-muted md:w-48 p-4 flex md:flex-col justify-center gap-2 border-t md:border-t-0 md:border-l border-border/50">
                  {reservation.status === 'pending' && (
                    <Button 
                      className="w-full bg-blue-600 hover:bg-blue-700" 
                      onClick={() => handleAction('confirm', reservation.id)}
                    >
                      <CheckCircle2 className="w-4 h-4 mr-2" /> Confirm
                    </Button>
                  )}
                  {(reservation.status === 'pending' || reservation.status === 'confirmed') && (
                    <Button 
                      variant="outline" 
                      className="w-full text-red-600 hover:text-red-700 hover:bg-red-50" 
                      onClick={() => handleAction('noshow', reservation.id)}
                    >
                      <UserMinus className="w-4 h-4 mr-2" /> Mark No-Show
                    </Button>
                  )}
                  {reservation.status === 'checked_in' && (
                    <div className="text-center w-full py-2 text-sm font-semibold text-emerald-600 flex items-center justify-center gap-2">
                      <CheckCircle2 className="w-4 h-4" /> User arrived
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

