'use client';

import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { useToast } from '@/shared/hooks/use-toast';
import { placeOrderAction } from '@/app/actions/commerce';
import { Loader2, Plus, Minus, ShoppingBag } from 'lucide-react';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

interface MenuItem {
  id: string;
  name: string;
  price: number;
  description: string;
}

export default function OrderClient({ 
  businessId, 
  businessName, 
  acceptsInAppPayments, 
  menuItems 
}: { 
  businessId: string; 
  businessName: string; 
  acceptsInAppPayments: boolean; 
  menuItems: MenuItem[]; 
}) {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  
  const [cart, setCart] = useState<{ item: MenuItem, quantity: number }[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'in-person' | 'in-app'>('in-person');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(p => p.item.id === item.id);
      if (existing) {
        return prev.map(p => p.item.id === item.id ? { ...p, quantity: p.quantity + 1 } : p);
      }
      return [...prev, { item, quantity: 1 }];
    });
  };

  const removeFromCart = (itemId: string) => {
    setCart(prev => {
      const existing = prev.find(p => p.item.id === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map(p => p.item.id === itemId ? { ...p, quantity: p.quantity - 1 } : p);
      }
      return prev.filter(p => p.item.id !== itemId);
    });
  };

  const totalAmount = cart.reduce((sum, p) => sum + p.item.price * p.quantity, 0);

  const handlePlaceOrder = async () => {
    if (!user) {
      toast({ title: 'Sign in required', variant: 'destructive' });
      return router.push('/signin');
    }
    
    if (cart.length === 0) return;

    setIsSubmitting(true);
    try {
      const orderItems = cart.map(c => ({
        id: c.item.id,
        name: c.item.name,
        price: c.item.price,
        quantity: c.quantity
      }));

      const originUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      const idToken = await user.getIdToken();
      const result = await placeOrderAction(idToken, user.uid, businessId, orderItems, paymentMethod, originUrl);

      if (!result.success) throw new Error(result.error);

      if (paymentMethod === 'in-app' && 'stripeUrl' in result && typeof result.stripeUrl === 'string') {
        window.location.href = result.stripeUrl;
      } else {
        toast({ title: 'Order placed successfully!' });
        router.push(`/business/${businessId}`); // Return to business page
      }
    } catch (e: unknown) {
      toast({ title: 'Error placing order', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 md:p-8 space-y-6">
      <div className="flex items-center gap-3 mb-8">
        <ShoppingBag className="w-8 h-8 text-primary" />
        <h1 className="text-3xl font-black">Order from {businessName}</h1>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Menu</h2>
          {menuItems.map(item => (
            <Card key={item.id} className="p-4 flex justify-between items-center shadow-sm">
              <div>
                <p className="font-bold">{item.name}</p>
                <p className="text-sm text-muted-foreground">{item.description}</p>
                <p className="font-semibold text-primary mt-1">${item.price.toFixed(2)}</p>
              </div>
              <Button size="icon" variant="outline" onClick={() => addToCart(item)} className="rounded-full shrink-0">
                <Plus className="w-4 h-4" />
              </Button>
            </Card>
          ))}
        </div>

        <div>
          <Card className="sticky top-6 border-primary/20 shadow-xl">
            <CardHeader>
              <CardTitle>Your Order</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {cart.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Your cart is empty</p>
              ) : (
                <div className="space-y-4">
                  {cart.map(c => (
                    <div key={c.item.id} className="flex items-center justify-between">
                      <div className="flex-1">
                        <p className="font-semibold">{c.item.name}</p>
                        <p className="text-sm text-muted-foreground">${c.item.price.toFixed(2)} x {c.quantity}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button size="icon" variant="outline" className="h-8 w-8 rounded-full" onClick={() => removeFromCart(c.item.id)}>
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="w-4 text-center font-bold">{c.quantity}</span>
                        <Button size="icon" variant="outline" className="h-8 w-8 rounded-full" onClick={() => addToCart(c.item)}>
                           <Plus className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                  
                  <div className="border-t pt-4 mt-4">
                    <div className="flex justify-between font-black text-lg">
                      <span>Total</span>
                      <span>${totalAmount.toFixed(2)}</span>
                    </div>
                  </div>

                  <div className="pt-4 border-t space-y-3">
                    <Label className="font-bold">Payment Method</Label>
                    <RadioGroup value={paymentMethod} onValueChange={(val) => setPaymentMethod(val as 'in-person' | 'in-app')}>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="in-person" id="r1" />
                        <Label htmlFor="r1">Pay at Establishment (Order Ahead)</Label>
                      </div>
                      {acceptsInAppPayments && (
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="in-app" id="r2" />
                          <Label htmlFor="r2">Pay Now (In-App)</Label>
                        </div>
                      )}
                    </RadioGroup>
                  </div>
                </div>
              )}
            </CardContent>
            <CardFooter>
              <Button 
                className="w-full font-bold h-12 rounded-full" 
                size="lg" 
                disabled={cart.length === 0 || isSubmitting}
                onClick={handlePlaceOrder}
              >
                {isSubmitting ? <Loader2 className="w-5 h-5 animate-spin mr-2" /> : null}
                {paymentMethod === 'in-app' ? 'Proceed to Payment' : 'Place Order'}
              </Button>
            </CardFooter>
          </Card>
          
          <p className="text-xs text-center text-muted-foreground mt-4 px-4">
            Note: Failing to pick up an order placed as &quot;Pay at Establishment&quot; will result in a decrease in your reputation score for this business.
          </p>
        </div>
      </div>
    </div>
  );
}
