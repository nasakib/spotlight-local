
"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Award, Ticket } from "lucide-react";
import Link from "next/link";
import { useToast } from "@/shared/hooks/use-toast";
import { useUser } from "@/shared/providers/firebase";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useOptionalActor } from '@/shared/providers/actor-context';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useMemo } from 'react';
import { Checkbox } from '@/components/ui/checkbox';

const creditPackages = [
  { name: "Starter", credits: 100, price: 10, description: "Perfect for getting started and featuring a few promotions." },
  { name: "Growth", credits: 500, price: 45, description: "Ideal for regular promotions and reaching more customers." },
  { name: "Pro", credits: 1200, price: 99, description: "Best value for businesses serious about growth." },
];

const GREEN_TAX_RATE = 0.02;

export default function ForBusinessesPage() {
  const { user } = useUser();
  const actorContext = useOptionalActor();
  const activeActor = actorContext?.activeActor;
  const availableActors = actorContext?.availableActors;
  const { toast } = useToast();
  const [isPurchasing, setIsPurchasing] = useState<string | null>(null);
  const [purchaseSuccess, setPurchaseSuccess] = useState(false);
  const [includeGreenTax, setIncludeGreenTax] = useState(false);
  const businessActors = useMemo(
    () => (availableActors ?? []).filter((actor) => actor.type === 'BUSINESS'),
    [availableActors]
  );
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>(() => {
    if (activeActor?.type === 'BUSINESS') return activeActor.id;
    return businessActors[0]?.id || '';
  });

  useEffect(() => {
    if (selectedBusinessId) return;
    if (activeActor?.type === 'BUSINESS') {
      setSelectedBusinessId(activeActor.id);
      return;
    }
    if (businessActors[0]?.id) {
      setSelectedBusinessId(businessActors[0].id);
    }
  }, [activeActor, businessActors, selectedBusinessId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setPurchaseSuccess(params.get('success') === 'true');
  }, []);

  const handlePurchase = async (credits: number, name: string) => {
    if (!user) {
      toast({ title: "Please sign in", description: "You must be signed in to purchase credits.", variant: "destructive" });
      return;
    }
    
    setIsPurchasing(name);

    try {
      const { createCreditPurchaseCheckoutAction } = await import('./actions');
      const pkg = creditPackages.find(p => p.name === name);
      if (!pkg) throw new Error("Invalid package");

      const result = await createCreditPurchaseCheckoutAction(
        user.uid,
        credits,
        pkg.price,
        name,
        selectedBusinessId || undefined,
        {
          applyGreenTax: includeGreenTax,
          greenTaxRate: GREEN_TAX_RATE,
        }
      );
      
      if (result.error) {
        throw new Error(result.error);
      }
      
      if (result.url) {
        window.location.href = result.url;
      }
    } catch (error: unknown) {
        toast({
            title: "Purchase Failed",
            description: error instanceof Error ? error.message : "An unexpected error occurred.",
            variant: "destructive",
        })
    } finally {
        setIsPurchasing(null);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-4">
      <header className="text-center mb-12">
        <Link href="/" className="text-primary hover:underline mb-4 inline-block">
          &larr; Back to Spotlight Local
        </Link>
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-primary">
          Grow Your Business
        </h1>
        <p className="mt-3 text-lg text-muted-foreground max-w-2xl mx-auto">
          Purchase advertising credits to feature your menu, highlight promotions, and post end-of-day deals to attract more customers.
        </p>
      </header>

      {purchaseSuccess && (
        <Alert className="mb-8 border-primary/40 bg-primary/5">
          <AlertTitle>Credits added successfully</AlertTitle>
          <AlertDescription className="mt-2 flex flex-wrap items-center gap-2">
            <span>Launch promotions from your dashboard, then track results in Analytics.</span>
            <Button asChild size="sm" className="h-8">
              <Link href="/business/analytics">View Analytics</Link>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8">
              <Link href="/business/dashboard">Open Dashboard</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      
      <div className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight">Our Advertising Features</h2>
          <p className="mt-2 text-muted-foreground">Use your credits to unlock powerful promotional tools.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-8 mb-16">
        <Card>
            <CardHeader className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                    <Ticket className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="mt-4">Featured Promotions</CardTitle>
                <CardDescription>Make your special offers stand out in search results to attract customers looking for a deal.</CardDescription>
            </CardHeader>
            <CardFooter>
                 <p className="text-sm text-muted-foreground mx-auto"><span className="font-bold text-primary">5 credits</span> per day</p>
            </CardFooter>
        </Card>
        <Card>
            <CardHeader className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-500/10">
                    <Award className="h-6 w-6 text-green-600" />
                </div>
                <CardTitle className="mt-4">End-of-Day Deals</CardTitle>
                <CardDescription>Reduce food waste and bring in last-minute customers by promoting items at a discount before you close.</CardDescription>
            </CardHeader>
             <CardFooter>
                <p className="text-sm text-muted-foreground mx-auto"><span className="font-bold text-green-600">2 credits</span> per day</p>
            </CardFooter>
        </Card>
      </div>

      <div className="text-center mb-12">
          <h2 className="text-3xl font-bold tracking-tight">Purchase Ad Credits</h2>
          <p className="mt-2 text-muted-foreground">Choose a package that fits your needs. Credits never expire.</p>
      </div>

      <div className="max-w-2xl mx-auto mb-8 rounded-3xl border border-emerald-500/20 bg-emerald-500/5 px-5 py-4">
        <div className="flex items-start gap-3">
          <Checkbox
            id="green-tax"
            checked={includeGreenTax}
            onCheckedChange={(checked) => setIncludeGreenTax(checked === true)}
            className="mt-1"
          />
          <div>
            <label htmlFor="green-tax" className="text-sm font-semibold text-foreground cursor-pointer">
              Add optional green tax contribution
            </label>
            <p className="mt-1 text-sm text-muted-foreground">
              Add {Math.round(GREEN_TAX_RATE * 100)}% to fund tree planting, land restoration, and sustainable local agriculture.
            </p>
          </div>
        </div>
      </div>

      {businessActors.length > 0 && (
        <div className="max-w-md mx-auto mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 text-center">Apply credits to</p>
          <Select value={selectedBusinessId} onValueChange={setSelectedBusinessId}>
            <SelectTrigger>
              <SelectValue placeholder="Select business" />
            </SelectTrigger>
            <SelectContent>
              {businessActors.map((businessActor) => (
                <SelectItem key={businessActor.id} value={businessActor.id}>
                  {businessActor.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {creditPackages.map((pkg) => (
          <Card key={pkg.name} className={pkg.name === 'Growth' ? 'border-primary shadow-primary/20' : ''}>
            <CardHeader>
              <CardTitle>{pkg.name}</CardTitle>
              <p className="text-4xl font-bold">${pkg.price}</p>
              <CardDescription>{pkg.description}</CardDescription>
              {includeGreenTax && (
                <p className="text-xs font-medium text-emerald-700">
                  Total today: ${(pkg.price + Number((pkg.price * GREEN_TAX_RATE).toFixed(2))).toFixed(2)} including ${Number((pkg.price * GREEN_TAX_RATE).toFixed(2)).toFixed(2)} green tax.
                </p>
              )}
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary">{pkg.credits.toLocaleString()}</div>
              <p className="text-sm text-muted-foreground">credits</p>
            </CardContent>
            <CardFooter>
              <Button 
                className="w-full" 
                onClick={() => handlePurchase(pkg.credits, pkg.name)} 
                disabled={!user || !!isPurchasing}
              >
                {isPurchasing === pkg.name ? "Processing..." : "Purchase"}
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
       <p className="text-center text-xs text-muted-foreground mt-8">
        Already have credits? Visit your{' '}
        <Link href="/business/dashboard" className="text-primary hover:underline">Business Dashboard</Link>{' '}
        to manage promotions, or open{' '}
        <Link href="/business/analytics" className="text-primary hover:underline">Business Analytics</Link>{' '}
        to track results.
       </p>
    </div>
  );
}

