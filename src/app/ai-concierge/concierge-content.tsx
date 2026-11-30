'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';

import { Sparkles, BrainCircuit, Utensils, Paintbrush, Activity, ChevronRight, FileText, Info, Mic, MicOff, Loader2 } from 'lucide-react';
import { generateInterestRecommendations } from './actions';
import type { InterestRecommendation } from '@/lib/types';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import Link from 'next/link';
import { cn } from '@/shared/utils';

/**
 * AI Concierge page content — extracted for lazy loading via next/dynamic.
 * Uses window.SpeechRecognition so it MUST be loaded with ssr: false.
 */
export default function AiConciergeContent() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [interests, setInterests] = useState('');
  const [recommendations, setRecommendations] = useState<InterestRecommendation[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);

  const startListening = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ title: 'Speech recognition not supported in this browser.', variant: 'destructive' });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onresult = (event: any) => {
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }

      if (finalTranscript) {
        setInterests(prev => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + finalTranscript);
      }
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    recognition.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).recognition = recognition;
    recognition.start();
  };

  const stopListening = () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((window as any).recognition) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (window as any).recognition.stop();
      setIsListening(false);
    }
  };

  const handleGenerateRecommendations = async () => {
    if (!user) {
      router.push('/signin?redirect=/ai-concierge');
      return;
    }
    if (!interests.trim()) {
        toast({ title: 'Please tell us about your interests.', variant: 'destructive' });
        return;
    }
    setIsLoading(true);
    setRecommendations(null);
    try {
        const result = await generateInterestRecommendations(interests, user.uid);
        if (result.error || !result.recommendations) {
            throw new Error(result.error || "The AI failed to generate recommendations.");
        }
        setRecommendations(result.recommendations);
    } catch (error) {
       toast({
        title: 'Error Generating Recommendations',
        description: (error as Error).message,
        variant: 'destructive',
      });
    } finally {
        setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8 sm:py-12">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
          <Sparkles className="h-8 w-8 text-primary animate-pulse" />
          Spotlight AI
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground">
          Help our AI get to know you better. The more you share, the better the recommendations.
        </p>
      </header>
      
      {!user && (
        <Alert className="mb-8 border-primary/50 text-center">
            <Info className="h-4 w-4" />
            <AlertTitle>Sign In to Use Spotlight AI</AlertTitle>
            <AlertDescription>
                This feature uses AI to give you personalized recommendations based on your input and saved spots.
            </AlertDescription>
                <Button asChild className="mt-4">
                <Link href="/signin?redirect=/ai-concierge">Sign In to Continue</Link>
            </Button>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Tell Us About Yourself</CardTitle>
          <CardDescription>
            This information is combined with your saved spots to generate highly personalized recommendations.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="interests">Your Interests & Vibe</Label>
              <Button
                variant="ghost"
                size="sm"
                className={cn(
                  "h-8 gap-1.5 rounded-full px-3 text-[11px] font-bold uppercase tracking-wider transition-all",
                  isListening 
                    ? "bg-destructive/10 text-destructive hover:bg-destructive/20 animate-pulse" 
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                )}
                onClick={isListening ? stopListening : startListening}
                disabled={isLoading || !user}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" />
                    Stop Listening
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" />
                    Speak Interests
                  </>
                )}
              </Button>
            </div>
            <div className="relative">
              <Textarea
                id="interests"
                placeholder="e.g., 'I'm a foodie who loves spicy Asian cuisine and cozy bookstores. Looking for something fun to do this weekend, maybe live jazz or a good movie...'"
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                disabled={isLoading || !user}
                rows={6}
                className={cn(
                  "pr-12 transition-all duration-300",
                  isListening && "ring-2 ring-destructive/50 border-destructive/50 shadow-[0_0_15px_rgba(239,68,68,0.1)]"
                )}
              />
              {isListening && (
                <div className="absolute top-3 right-3">
                   <Loader2 className="h-5 w-5 animate-spin text-destructive/50" />
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {isListening 
                ? "I'm listening... speak naturally and I'll transcribe it for you." 
                : "Share details like hobbies, favorite foods, or the kind of atmosphere you are looking for."}
            </p>
          </div>
          <Button onClick={handleGenerateRecommendations} disabled={isLoading || !user} className="w-full">
            {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-5 w-5" />}
            Get AI Recommendations
          </Button>
        </CardContent>
      </Card>

      {isLoading && (
          <div className="mt-8 space-y-4">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
          </div>
      )}

      {recommendations && (
          <div className="mt-8">
              <h2 className="text-2xl font-bold tracking-tight mb-4 flex items-center gap-2 animate-fade-in-up">
                  
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-6 w-6 text-primary" />
                  Here are some ideas for you...
              </h2>
              <div className="space-y-4">
                  {recommendations.map((rec, index) => (
                      <Card key={index} className="bg-muted animate-fade-in-up" style={{ animationDelay: `${index * 100}ms`}}>
                          <CardHeader>
                              <CardTitle className="flex items-center gap-3">
                                  {rec.category === 'Food & Drink' && <Utensils className="h-5 w-5 text-primary" />}
                                  {rec.category === 'Arts & Culture' && <Paintbrush className="h-5 w-5 text-primary" />}
                                  {rec.category === 'Activities' && <Activity className="h-5 w-5 text-primary" />}
                                  <span>{rec.category}</span>
                              </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-3">
                              <p className="font-semibold text-foreground flex items-start gap-2 select-text">
                                  <ChevronRight className="h-5 w-5 mt-0.5 shrink-0" />
                                  <span>{rec.suggestion}</span>
                              </p>
                              <p className="text-sm text-muted-foreground flex items-start gap-2 border-l-2 border-border pl-4 ml-2 select-text">
                                  <FileText className="h-4 w-4 mt-0.5 shrink-0" />
                                  <span>{rec.reason}</span>
                              </p>
                          </CardContent>
                      </Card>
                  ))}
              </div>
          </div>
      )}
    </div>
  );
}

