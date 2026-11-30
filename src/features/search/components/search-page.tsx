
'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import type {
  SearchAndSelectBestEstablishmentInput,
} from '../../../lib/types';
import SearchForm from './search-form';
import { ResultCard } from './result-card';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '../../../components/ui/alert';
import {
  Terminal,
  Bot,
  MapIcon,
  Sparkles,
  Heart,
  Wand2,
  Users,
  SearchX,
  FileCode,
  Copy,
  Info,
  X,
} from 'lucide-react';
import { SkeletonCard } from '../../../components/skeleton-card';
import Link from 'next/link';
import { useUser, useFirebase } from '../../../shared/providers/firebase/provider';
import { Button } from '../../../components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../../components/ui/card';
import { useToast } from '../../../shared/hooks/use-toast';
import { useWeather } from '../../../shared/providers/weather';
import WeatherDisplay from '../../../components/weather-display';
import Script from 'next/script';
import { preconnect } from 'react-dom';
import { useSearch } from '../hooks/use-search';
import { useAsyncFlow } from '../../../shared/hooks/use-async-flow';

async function fetchApproxLocation(): Promise<string> {
  const response = await fetch('/api/ip-location');
  if (!response.ok) throw new Error('Unable to fetch approximate location.');
  const data = await response.json();
  if (data?.location) {
    return data.location;
  }
  throw new Error('Location not found in response.');
}


function SearchPageContent() {
  preconnect('https://www.googletagmanager.com');
  preconnect('https://api.openweathermap.org');

  const { user } = useUser();
  const { isConfigured } = useFirebase();
  const { location, setLocation, weather, isWeatherLoading } = useWeather();
  const { toast } = useToast();
  const [isMounted, setIsMounted] = useState(false);
  const searchParams = useSearchParams();
  const naturalQuery = searchParams?.get('q')?.trim() ?? '';
  const autoSearchedRef = useRef<string | null>(null);

  const {
    state: searchState,
    handleSearch,
    handleCopyError,
    dismissNewFeatureAlert,
  } = useSearch(user);

  const {
    bestResult,
    otherResults,
    isLoading,
    isAILoading,
    noResults,
    error,
    showSignInPrompt,
    showNewFeatureAlert,
  } = searchState;

  const { run: runFetchApproxLocation, isLoading: isFetchingLocation } = useAsyncFlow(fetchApproxLocation, {
    onSuccess: (newLocation) => {
      setLocation(newLocation);
      localStorage.setItem('userLocation', newLocation);
      toast({
        title: 'Approximate Location Detected',
        description: "We used your network location as a fallback. Update it if it looks off.",
      });
    },
    onError: (error) => {
      toast({
        title: 'Location Unavailable',
        description: error instanceof Error ? error.message : 'Please enter your location manually.',
        variant: 'destructive',
      });
    },
  });

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isMounted) return;

    const savedLocation = localStorage.getItem('userLocation');
    if (savedLocation) {
      setLocation(savedLocation);
      return;
    }

    const requestCurrentLocation = () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            const newLocationQuery = `${position.coords.latitude},${position.coords.longitude}`;
            setLocation(newLocationQuery);
            localStorage.setItem('userLocation', newLocationQuery);
            toast({
              title: 'Location Detected',
              description: "We've detected your location using your browser.",
            });
          },
          () => {
            runFetchApproxLocation();
          },
          { enableHighAccuracy: true }
        );
      } else {
        runFetchApproxLocation();
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions && navigator.permissions.query) {
      navigator.permissions.query({ name: 'geolocation' })
        .then((permissionStatus) => {
          if (permissionStatus.state === 'denied') {
            runFetchApproxLocation();
          } else {
            requestCurrentLocation();
          }
        })
        .catch(() => {
          requestCurrentLocation();
        });
    } else {
      requestCurrentLocation();
    }
  }, [isMounted, setLocation, runFetchApproxLocation, toast]);

  // Auto-run the AI-powered locality search whenever the user lands on
  // /search?q=… (e.g. via the global "Search with AI" button). The natural
  // language `q` is fed straight into the AI as both the place type and the
  // free-form preferences, so a single click from the global search bar
  // produces results on the paper-pastel SL search page without further input.
  useEffect(() => {
    if (!isMounted) return;
    if (!naturalQuery) return;
    if (autoSearchedRef.current === naturalQuery) return;
    const searchLocation = location || localStorage.getItem('userLocation') || '';
    if (!searchLocation) return;
    autoSearchedRef.current = naturalQuery;
    handleSearch({
      placeType: naturalQuery,
      distance: 5,
      locationQuery: searchLocation,
      preferences: naturalQuery,
    });
  }, [isMounted, naturalQuery, location, handleSearch]);

  const handleLocationClick = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const newLocationQuery = `${position.coords.latitude},${position.coords.longitude}`;
          setLocation(newLocationQuery);
          localStorage.setItem('userLocation', newLocationQuery);
          toast({
            title: 'Location Found!',
            description: "We've got your current location.",
          });
        },
        () => {
          toast({
            title: 'Location Error',
            description: 'We could not access precise location. Trying network-based location instead.',
          });
          runFetchApproxLocation();
        },
        { enableHighAccuracy: true }
      );
    } else {
      toast({
        title: 'Location Not Supported',
        description: 'Sorry, your browser does not support geolocation.',
        variant: 'destructive',
      });
    }
  };
  const onSearchSubmit = (
    placeType: string,
    distance: number,
    searchLocation: string,
    preferences: string,
    budget?: number,
    isSurpriseMe?: boolean
  ) => {
    if (searchLocation !== location) {
      setLocation(searchLocation);
    }
    localStorage.setItem('userLocation', searchLocation);

    const searchInput: SearchAndSelectBestEstablishmentInput = {
      placeType: isSurpriseMe ? (placeType || 'exciting local spot, hidden gem, or highly-rated unique activity') : placeType,
      distance,
      locationQuery: searchLocation,
      preferences,
      budget,
      isSurpriseMe,
    };

    handleSearch(searchInput);
  };
  if (!isMounted) {
    return (
      <div className="w-full max-w-3xl mx-auto px-4 py-4">
        <header className="text-center mb-8 animate-fade-in-down">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-primary">
            Spotlight Local
          </h1>
          <p className="mt-3 text-lg md:text-xl text-muted-foreground">
            Your AI guide to the best local spots.
          </p>
        </header>
        <div className="space-y-4 mt-10">
          <SkeletonCard isFeatured={true} />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="flex items-center justify-center h-full">
        <Alert variant="destructive" className="max-w-lg">
          <FileCode className="h-4 w-4" />
          <AlertTitle>Configuration Incomplete</AlertTitle>
          <AlertDescription>
            This application requires API keys to function correctly. Please follow the instructions in the <strong>README.md</strong> file to set up your <code>.env</code> file with the necessary Firebase and Google Maps credentials.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col w-full max-w-4xl mx-auto min-h-[calc(100vh-2rem)] my-2 sm:my-4 px-4 py-8 sm:px-8 border border-border/20 rounded-2xl sm:rounded-3xl bg-background/80 backdrop-blur-2xl overflow-hidden shadow-sm">
      <Script
        async
        src="https://www.googletagmanager.com/gtag/js?id=G-7F6CHVJNQB"
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-7F6CHVJNQB');
        `}
      </Script>

      <header className="text-center mb-10 animate-fade-in-down">
        <h1 className="text-4xl md:text-5xl font-black tracking-tight text-primary mb-3">
          Spotlight Local
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground font-semibold mb-8">
          Your AI-Powered Guide to the Best Local Spots.
        </p>
        <div className="max-w-md mx-auto">
          <WeatherDisplay weather={weather} isLoading={isWeatherLoading} />
        </div>
      </header>

      {error && (
        <Alert variant="destructive" className="mb-8 animate-fade-in-up border-destructive/20 bg-destructive/5 shadow-lg shadow-destructive/5">
          <div className="flex flex-col gap-4">
            <div>
              <AlertTitle className="font-bold">Search Interrupted</AlertTitle>
              <AlertDescription className="text-sm opacity-90">{error}</AlertDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => runFetchApproxLocation()} className="font-bold">
                Use Network Location
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="font-bold border-destructive/30 hover:bg-destructive/10"
                onClick={() =>
                  handleSearch({
                    placeType: '24 hour',
                    distance: 10,
                    locationQuery: location,
                    preferences: 'Any spot that is currently open',
                  })
                }
              >
                Find Open Spots
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {showNewFeatureAlert && (
        <Alert className="mb-8 animate-fade-in-up border-primary/20 bg-primary/5 shadow-lg shadow-primary/5 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-muted-foreground hover:bg-primary/10 rounded-full"
              onClick={dismissNewFeatureAlert}
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
          <Info className="h-5 w-5 text-primary" />
          <AlertTitle className="font-bold text-primary">New Intelligence Added!</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            We&apos;ve upgraded our AI to provide predictive suggestions and deeper review summaries for every search.
          </AlertDescription>
        </Alert>
      )}

      <div className="md-surface-strong p-6 md:p-10 animate-fade-in-up">
        <SearchForm
          onSearch={onSearchSubmit}
          isLoading={isLoading || isFetchingLocation}
          locationQuery={location}
          setLocationQuery={setLocation}
          onLocationClick={handleLocationClick}
          className="mb-0"
        />
      </div>

      <div className="mt-10 space-y-6">
        {isLoading && (
          <div className="space-y-6">
            <SkeletonCard isFeatured={true} />
            <div className="grid md:grid-cols-2 gap-6">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </div>
        )}

        {searchState.error && (
          <Alert variant="destructive" className="animate-fade-in-up border-destructive/20 bg-destructive/5 shadow-xl rounded-2xl p-6">
            <div className="flex justify-between items-start gap-4">
              <div className="flex items-center gap-3 font-bold text-lg">
                <Terminal className="h-6 w-6" />
                <AlertTitle className="mt-1">System Error</AlertTitle>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleCopyError}
                className="rounded-full hover:bg-destructive/10"
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <AlertDescription className="mt-3 text-sm opacity-80 leading-relaxed">
              We encountered an issue connecting to our AI engine. Please verify your credentials and network connection.
            </AlertDescription>
            <div className="mt-6 bg-black/80 text-green-400 p-4 rounded-xl text-xs font-mono select-text border border-white/10 shadow-inner">
              <pre className="whitespace-pre-wrap leading-relaxed">{searchState.error}</pre>
            </div>
          </Alert>
        )}

        {noResults && (
          <Alert className="animate-fade-in-up border-primary/20 bg-primary/5 rounded-3xl p-10 text-center flex flex-col items-center">
            <div className="bg-primary/10 p-5 rounded-full mb-6">
              <SearchX className="h-10 w-10 text-primary" />
            </div>
            <AlertTitle className="text-2xl font-black tracking-tight mb-2">No Hidden Gems Found</AlertTitle>
            <AlertDescription className="text-base text-muted-foreground max-w-sm">
              Our AI explored the area but couldn&apos;t match your specific vibe. Try expanding your radius or using simpler terms.
            </AlertDescription>
            <Button variant="outline" className="mt-8 rounded-full font-bold px-8" onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}>
              Adjust Search
            </Button>
          </Alert>
        )}

        {!isLoading &&
          !searchState.error &&
          !noResults &&
          (otherResults.length > 0 || bestResult || showSignInPrompt) && (
            <div className="flex flex-col gap-8">
              {isAILoading && !bestResult && (
                <div className="animate-pulse space-y-4">
                  <div className="flex items-center gap-2 text-primary font-bold px-1">
                    <Bot className="h-5 w-5 animate-bounce" />
                    <span>AI is picking the perfect spot for you...</span>
                  </div>
                  <SkeletonCard isFeatured={true} />
                </div>
              )}

              {bestResult && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                  <ResultCard result={bestResult} isFeatured={true} isAiTopPick={true} />
                </div>
              )}

              {showSignInPrompt && (
                <Card className="animate-fade-in-up md-surface border-primary/20 shadow-sm rounded-3xl overflow-hidden relative border-dashed">
                  <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none">
                    <Sparkles className="h-48 w-48 rotate-12" />
                  </div>
                  <CardHeader className="text-center pt-12 pb-6">
                    <CardTitle className="text-3xl font-black tracking-tight flex items-center justify-center gap-3">
                      <Sparkles className="h-8 w-8 text-primary" />
                      Unlock Full Locality
                    </CardTitle>
                    <CardDescription className="text-lg mt-2 font-semibold text-muted-foreground">
                      Create a free account to enable our most powerful features.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-10 px-6 sm:px-10 pb-12 relative z-10">
                    <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
                      {[
                        { icon: Bot, title: 'Personalized Picks', desc: 'Our AI learns your taste to find spots you will actually love.' },
                        { icon: Heart, title: 'Saved Collections', desc: 'Sync your favorite local gems across all your devices.' },
                        { icon: Wand2, title: 'Smart Itineraries', desc: 'Let AI craft perfect daily plans based on your interests.' },
                        { icon: Users, title: 'Tribe Pulse', desc: 'Connect with locals to share tips, photos, and live updates.' },
                      ].map((feat, i) => (
                        <div key={i} className="flex gap-4 p-4 rounded-2xl bg-background border border-border/20 ">
                          <div className="bg-primary/10 p-2.5 rounded-xl h-fit">
                            <feat.icon className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <h4 className="font-bold text-sm mb-1">{feat.title}</h4>
                            <p className="text-xs text-muted-foreground font-medium leading-relaxed">{feat.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                    <Button asChild size="lg" className="w-full h-14 rounded-2xl text-lg font-black shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform">
                      <Link href="/signin">Sign In / Join Spotlight</Link>
                    </Button>
                  </CardContent>
                </Card>
              )}

              {otherResults.length > 0 && (
                <div className="animate-fade-in-up" style={{ animationDelay: '200ms' }}>
                  <div className="flex items-center justify-between mb-8 border-b border-border/40 pb-4">
                    <h2 className="text-2xl font-black tracking-tight flex items-center gap-3">
                      <MapIcon className="h-7 w-7 text-primary" />
                      Explore More
                    </h2>
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">{otherResults.length} Spots Nearby</span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4 sm:gap-6">
                    {otherResults.map((result, index) => (
                      <div
                        key={result.placeId || result.name}
                        className="animate-fade-in-up"
                        style={{ animationDelay: `${index * 100}ms` }}
                      >
                        <ResultCard result={result} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
      </div>
    </div>
  );
}

export default SearchPageContent;


