
'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, Lock, Sparkles, UserPlus, Award, MapPin, Calendar, Heart, Zap, Compass } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/shared/providers/firebase/provider';

const useCases = [
  {
    title: "Spontaneous Outings",
    description: "Use the AI Concierge to ask 'Where's a quiet coffee shop near me right now?' and get instant, tailored recommendations.",
    icon: Compass,
  },
  {
    title: "Group Coordination",
    description: "Create a Group Plan, invite your friends, and let the AI suggest venues that fit everyone's budget and vibe.",
    icon: Calendar,
  },
  {
    title: "Date Night Planning",
    description: "Use the Conditional Planner: 'If it rains, find a cozy indoor spot; if sunny, find a rooftop bar.'",
    icon: Zap,
  },
  {
    title: "Hyperlocal Discovery",
    description: "Scroll through the Tribe Pulse to see what hidden gems your neighbors are recommending today.",
    icon: MapPin,
  },
  {
    title: "Support Local",
    description: "Save spots to your profile, leave reviews, and help local businesses thrive by increasing their visibility.",
    icon: Heart,
  }
];

const guestFeatures = [
    'Search for any type of local spot (e.g., "coffee", "park").',
    'View basic details, photos, and ratings for places.',
    'See AI-generated summaries of what makes a place special.',
    'Find end-of-day deals to help reduce food waste.',
    'Read the tribe pulse to see public plans and recommendations from others.',
];

const memberFeatures = [
    'Receive a personalized "AI Top Pick" in search results based on your tastes.',
    'Save your favorite spots to a personal collection for easy access.',
    'Use the AI Daily Planner to create custom itineraries.',
    'Plan group outings with friends using the AI Group Planner.',
    'Create conditional plans that notify you when conditions (like weather) are perfect.',
    'Get personalized event recommendations happening near you.',
    'Join public plans, chat with participants, and share your own plans.',
    'Contribute to the tribe by adding reviews, photos, and notes.',
    'Build your AI-generated profile to get even smarter recommendations over time.',
];

export default function FeaturesPage() {
  const { user } = useUser();

  return (
    <div className="w-full max-w-6xl mx-auto px-4 py-4 flex flex-col items-center">
      <header className="text-center mb-12 flex flex-col items-center">
        <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-primary break-words break-all">
          Unlock Your City
        </h1>
        <p className="mt-4 text-lg text-muted-foreground max-w-2xl text-center break-words">
          Spotlight Local isn&apos;t just a search engine; it&apos;s your personal AI concierge. Discover how to use the app to transform the way you explore your neighborhood.
        </p>
      </header>

      {/* Ideas on how to use the app */}
      <section className="w-full mb-16">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold tracking-tight">How to use Spotlight Local</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 justify-center">
          {useCases.map((useCase, idx) => (
            <Card key={idx} className="rounded-3xl flex flex-col items-center text-center hover:shadow-md transition-shadow border-border/50">
              <CardHeader className="flex flex-col items-center pb-2">
                <div className="p-3 bg-primary/10 rounded-2xl mb-2 text-primary">
                  <useCase.icon className="h-6 w-6" />
                </div>
                <CardTitle className="text-lg break-words">{useCase.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground break-words">{useCase.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Feature lists */}
      <section className="w-full max-w-5xl">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold tracking-tight">Features Breakdown</h2>
        </div>
        <div className="grid md:grid-cols-2 gap-8">
          {/* Guest Features */}
          <Card className="animate-fade-in-up rounded-3xl border-border/50">
            <CardHeader className="text-center sm:text-left">
              <CardTitle className="text-2xl break-words">As a Guest</CardTitle>
              <CardDescription className="break-words">
                You can explore local spots right away with these features.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                {guestFeatures.map((feature, index) => (
                  <li key={index} className="flex items-start gap-3">
                    {feature.includes('food waste') ? <Award className="h-5 w-5 mt-0.5 text-green-500 shrink-0" /> : <CheckCircle className="h-5 w-5 mt-0.5 text-green-500 shrink-0" />}
                    <span className="text-muted-foreground break-words">{feature}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Member Features */}
          <Card className="border-primary/50 shadow-primary/20 animate-fade-in-up rounded-3xl" style={{ animationDelay: '200ms' }}>
            <CardHeader className="text-center sm:text-left">
               <CardTitle className="text-2xl flex items-center justify-center sm:justify-start gap-2 break-words">
                  <Sparkles className="h-6 w-6 text-primary shrink-0" />
                  As a Member (Free)
              </CardTitle>
              <CardDescription className="break-words">
                Sign up for free to unlock powerful personalization features.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-4">
                {memberFeatures.map((feature, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <Lock className="h-5 w-5 mt-0.5 text-primary shrink-0" />
                    <span className="text-muted-foreground break-words">{feature}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </section>

       {!user && (
        <div className="text-center mt-16 bg-primary/5 border border-primary/20 p-8 rounded-3xl w-full max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight">Ready to Unlock More?</h2>
            <p className="text-muted-foreground mt-2 max-w-md mx-auto">Create a free account to get the full personalized experience and start connecting with your tribe.</p>
            <Button asChild size="lg" className="mt-6 rounded-2xl">
                <Link href="/signup">
                    <UserPlus className="mr-2 h-5 w-5" />
                    Sign Up for Free
                </Link>
            </Button>
       </div>
       )}

    </div>
  );
}

