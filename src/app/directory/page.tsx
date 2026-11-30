'use client';

import { useUser } from '@/shared/providers/firebase/provider';
import { useActor } from '@/shared/providers/actor-context';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Building, MapPin, MessageSquare, Heart, Wallet } from 'lucide-react';
import Link from 'next/link';

export default function DirectoryPage() {
  const { loading } = useUser();
  const { activeActor } = useActor();

  if (loading) {
    return <div className="flex h-screen items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  const isBusiness = activeActor?.type === 'BUSINESS';

  return (
    <div className="w-full min-h-full max-w-4xl mx-auto px-4 py-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="space-y-2">
        <h1 className="text-4xl font-black tracking-tight text-foreground">Directory Hub</h1>
        <p className="text-muted-foreground text-lg">Navigate quickly to your essential features and services.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Core Navigation - Both Roles */}
        <Card className="md-surface border-primary/20 shadow-2xl rounded-3xl overflow-hidden flex flex-col">
          <CardHeader className="bg-primary/5 border-b border-primary/10 pb-6">
            <div className="bg-primary/10 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
              <MapPin className="text-primary w-6 h-6" />
            </div>
            <CardTitle className="text-2xl">Discover</CardTitle>
            <CardDescription>Find local spots and experiences</CardDescription>
          </CardHeader>
          <CardContent className="p-6 flex-1 flex flex-col justify-between">
            <p className="text-muted-foreground mb-6 text-sm">Access the main search hub to explore businesses and tribe recommendations near you.</p>
            <Link href="/search" className="block w-full">
              <Button size="lg" className="w-full rounded-2xl font-bold shadow-lg shadow-primary/20 h-12">Go to Search</Button>
            </Link>
          </CardContent>
        </Card>

        <Card className="md-surface border-primary/20 shadow-2xl rounded-3xl overflow-hidden flex flex-col">
          <CardHeader className="bg-primary/5 border-b border-primary/10 pb-6">
            <div className="bg-primary/10 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
              <MessageSquare className="text-primary w-6 h-6" />
            </div>
            <CardTitle className="text-2xl">Concierge</CardTitle>
            <CardDescription>Your personal AI assistant</CardDescription>
          </CardHeader>
          <CardContent className="p-6 flex-1 flex flex-col justify-between">
            <p className="text-muted-foreground mb-6 text-sm">Ask questions and get tailored recommendations from your locality concierge.</p>
            <Link href="/messages" className="block w-full">
              <Button variant="secondary" size="lg" className="w-full rounded-2xl font-bold border border-primary/20 h-12 hover:bg-primary/10">Open Messages</Button>
            </Link>
          </CardContent>
        </Card>

        {/* User Specific Block */}
        {!isBusiness && (
          <Card className="md-surface border-accent/20 shadow-2xl rounded-3xl overflow-hidden flex flex-col md:col-span-2">
            <CardHeader className="bg-accent/5 border-b border-accent/10 pb-6">
              <div className="bg-accent/10 w-12 h-12 rounded-2xl flex items-center justify-center mb-4">
                <Wallet className="text-accent w-6 h-6" />
              </div>
              <CardTitle className="text-2xl">Credits & Wallet</CardTitle>
              <CardDescription>Manage your balance and transactions</CardDescription>
            </CardHeader>
            <CardContent className="p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex-1">
                <p className="text-muted-foreground text-sm">Purchase credits to unlock premium features and support local businesses through microtransactions.</p>
              </div>
              <Link href="/wallet" className="w-full md:w-auto shrink-0">
                <Button size="lg" className="w-full rounded-2xl font-bold bg-accent text-accent-foreground hover:bg-accent/90 shadow-lg shadow-accent/20 h-12 px-8">
                  <Heart className="w-4 h-4 mr-2" /> Buy Credits
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}

        {/* Business Specific Block */}
        {isBusiness && (
          <Card className="md-surface border-green-500/20 shadow-2xl rounded-3xl overflow-hidden flex flex-col md:col-span-2 bg-gradient-to-br from-green-500/5 to-emerald-600/5">
            <CardHeader className="border-b border-green-500/10 pb-6">
              <div className="bg-green-500/20 w-14 h-14 rounded-2xl flex items-center justify-center mb-4 border border-green-500/30 shadow-inner">
                <Building className="text-green-500 w-7 h-7" />
              </div>
              <CardTitle className="text-3xl text-green-400">Business Dashboard</CardTitle>
              <CardDescription className="text-base text-green-600/80">Manage your locations, inventory, and operations.</CardDescription>
            </CardHeader>
            <CardContent className="p-8 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="flex-1 space-y-4">
                <p className="text-muted-foreground text-sm leading-relaxed">
                  Access powerful tools to track your performance, update inventory, manage business profiles, and review your revenue streams.
                </p>
                <div className="flex gap-2 flex-wrap">
                   <span className="text-xs font-bold bg-green-500/10 text-green-500 px-3 py-1 rounded-full border border-green-500/20">Analytics</span>
                   <span className="text-xs font-bold bg-green-500/10 text-green-500 px-3 py-1 rounded-full border border-green-500/20">Inventory</span>
                   <span className="text-xs font-bold bg-green-500/10 text-green-500 px-3 py-1 rounded-full border border-green-500/20">Profiles</span>
                </div>
              </div>
              <Link href="/business/dashboard" className="w-full md:w-auto shrink-0">
                <Button size="lg" className="w-full rounded-2xl font-black bg-green-500 text-black hover:bg-green-400 shadow-xl shadow-green-500/20 h-14 px-10 text-lg transition-transform hover:scale-[1.02]">
                  Enter Dashboard
                </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

