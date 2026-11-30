'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, CheckCircle2, XCircle } from 'lucide-react';
import { useToast } from '@/shared/hooks/use-toast';
import { completeOrderAction, noShowOrderAction } from '@/app/actions/commerce';
import type { Order } from '@/services/server/commerce/orders';

export default function BusinessOrdersClient({ businessId, initialOrders }: { businessId: string, initialOrders: Order[] }) {
  const { user } = useUser();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [loadingOrderId, setLoadingOrderId] = useState<string | null>(null);
  const { toast } = useToast();

  const handleComplete = async (orderId: string) => {
    setLoadingOrderId(orderId);
    try {
      const idToken = await user!.getIdToken();
      const res = await completeOrderAction(idToken, orderId, businessId);
      if (!res.success) throw new Error(res.error);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'completed' } : o));
      toast({ title: 'Order marked as completed' });
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setLoadingOrderId(null);
    }
  };

  const handleNoShow = async (orderId: string) => {
    setLoadingOrderId(orderId);
    try {
      const idToken = await user!.getIdToken();
      const res = await noShowOrderAction(idToken, orderId, businessId);
      if (!res.success) throw new Error(res.error);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'no-show' } : o));
      toast({ title: 'Order marked as No-Show', description: 'The user\'s reputation has been penalized.', variant: 'destructive' });
    } catch (e: unknown) {
      toast({ title: 'Error', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setLoadingOrderId(null);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-black">Active Orders</h1>
      <p className="text-muted-foreground">Manage your incoming orders. Mark &quot;No-Show&quot; for unpaid in-person orders that were abandoned.</p>

      {orders.filter(o => o.status === 'pending' || o.status === 'confirmed').length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>No active orders.</p>
        </Card>
      ) : (
        <div className="grid gap-4">
          {orders.filter(o => o.status === 'pending' || o.status === 'confirmed').map(order => (
            <Card key={order.id} className="p-4">
              <CardHeader className="p-0 mb-4 flex flex-row items-center justify-between">
                <CardTitle className="text-lg">Order #{order.id.slice(-6)}</CardTitle>
                <div className="flex gap-2">
                  <Badge variant={order.paymentMethod === 'in-app' ? 'default' : 'secondary'}>
                    {order.paymentMethod === 'in-app' ? 'In-App Payment' : 'Pay at Establishment'}
                  </Badge>
                  <Badge 
                    variant={order.paymentStatus === 'paid' ? 'default' : 'destructive'}
                    className={order.paymentStatus === 'paid' ? 'bg-green-600 hover:bg-green-700' : ''}
                  >
                    {order.paymentStatus.toUpperCase()}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <ul className="space-y-2 mb-4">
                  {order.items.map((item, idx) => (
                    <li key={idx} className="flex justify-between">
                      <span>{item.quantity}x {item.name}</span>
                      <span className="text-muted-foreground">${(item.price * item.quantity).toFixed(2)}</span>
                    </li>
                  ))}
                </ul>
                <div className="border-t pt-2 flex justify-between font-bold">
                  <span>Total</span>
                  <span>${order.totalAmount.toFixed(2)}</span>
                </div>
              </CardContent>
              <CardFooter className="p-0 mt-6 flex justify-end gap-3">
                <Button 
                  variant="destructive" 
                  onClick={() => handleNoShow(order.id)}
                  disabled={loadingOrderId === order.id}
                >
                  {loadingOrderId === order.id ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <XCircle className="w-4 h-4 mr-2" />}
                  No-Show
                </Button>
                <Button 
                  variant="default"
                  onClick={() => handleComplete(order.id)}
                  disabled={loadingOrderId === order.id}
                  className="bg-green-600 hover:bg-green-700"
                >
                  {loadingOrderId === order.id ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                  Complete
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

