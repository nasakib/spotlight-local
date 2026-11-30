'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Compass, CalendarDays, ShieldCheck, Sparkles, UserRound, ArrowRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useUser } from '@/shared/providers/firebase/provider';

const NEXT_STEPS = [
  {
    href: '/pulse',
    icon: Sparkles,
    title: 'Jump Into the Pulse',
    description: 'See what your city is talking about right now and start following local voices.',
  },
  {
    href: '/profile',
    icon: UserRound,
    title: 'Complete Your Profile',
    description: 'Add a photo, tune your theme, and set a short status when you feel like it.',
  },
  {
    href: '/calendar',
    icon: CalendarDays,
    title: 'Connect Your Calendar',
    description: 'Save events and plans in one place so your local schedule stays organized.',
  },
  {
    href: '/settings/privacy',
    icon: ShieldCheck,
    title: 'Review Privacy',
    description: 'Choose how visible you want to be before you start interacting with the tribe.',
  },
];

export default function GetStartedPage() {
  const { user, loading } = useUser();
  const router = useRouter();

  if (loading) {
    return (
      <main className="w-full max-w-5xl mx-auto px-4 py-16">
        <div className="flex items-center justify-center py-24 text-muted-foreground">Preparing your setup...</div>
      </main>
    );
  }

  if (!user || user.isAnonymous) {
    return (
      <main className="w-full max-w-2xl mx-auto px-4 py-16">
        <Card className="rounded-3xl border border-border/20 bg-background/95 shadow-sm">
          <CardHeader className="space-y-3">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
              <Compass className="h-3.5 w-3.5" />
              Members Only
            </div>
            <CardTitle className="text-3xl font-black tracking-tight">Finish creating your account</CardTitle>
            <CardDescription className="text-sm leading-relaxed text-muted-foreground">
              Get Started is where profile polish happens after sign-in. Use Google or email/password first, then come back here.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="rounded-2xl font-bold sm:flex-1">
              <Link href="/signup?redirect=/get-started">Create Account</Link>
            </Button>
            <Button asChild variant="outline" className="rounded-2xl font-bold sm:flex-1">
              <Link href="/signin?redirect=/get-started">Sign In</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="w-full max-w-5xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <header className="rounded-3xl border border-border/20 bg-gradient-to-br from-primary/10 via-background to-accent/10 px-6 py-8 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-primary">
          <Sparkles className="h-3.5 w-3.5" />
          Get Started
        </div>
        <h1 className="mt-4 text-3xl sm:text-4xl font-black tracking-tight">You’re in. The rest can happen gradually.</h1>
        <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed text-muted-foreground">
          Spotlight Local now supports lightweight onboarding. Browse immediately, then finish your profile, privacy, and calendar setup when you have a minute.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button className="rounded-2xl font-bold" onClick={() => router.push('/pulse')}>
            Start Browsing <ArrowRight className="h-4 w-4 ml-2" />
          </Button>
          <Button variant="outline" className="rounded-2xl font-bold" onClick={() => router.push('/profile')}>
            Complete Profile Later
          </Button>
        </div>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {NEXT_STEPS.map(({ href, icon: Icon, title, description }) => (
          <Link key={href} href={href} className="block">
            <Card className="h-full rounded-3xl border border-border/20 bg-card/90 hover:border-primary/30 hover:bg-card transition-colors shadow-sm">
              <CardHeader>
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <CardTitle className="text-xl font-black tracking-tight">{title}</CardTitle>
                <CardDescription className="text-sm leading-relaxed text-muted-foreground">
                  {description}
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </section>
    </main>
  );
}
