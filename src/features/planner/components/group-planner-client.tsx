
'use client';

import Image from 'next/image';
import { useState, useEffect, FormEvent } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Icons } from '@/components/icons';
import { X, UserPlus, Search, Wand2, Sparkles, MapPin, Download, DollarSign } from 'lucide-react';
import type { FirebaseUser, DailyPlan, GroupPlanInput } from '@/lib/types';
import { searchUsers, generateGroupPlanAction } from '@/app/group-planner/actions';
import { useDebounce } from 'use-debounce';
import * as ics from 'ics';
import { cn } from '@/shared/utils';


export function GroupPlannerClient() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [formData, setFormData] = useState<Omit<GroupPlanInput, 'userIds'>>({
    location: '',
    interests: '',
    timeOfDay: 'full day',
    budget: undefined,
  });
  const [invitedFriends, setInvitedFriends] = useState<FirebaseUser[]>([]);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerated, setIsGenerated] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted) {
      const savedLocation = localStorage.getItem('userLocation');
      if (savedLocation) {
          setFormData(prev => ({...prev, location: savedLocation}));
      }
    }
  }, [isMounted, setFormData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const handleBudgetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const numericBudget = value === '' ? undefined : parseInt(value, 10);
       if (numericBudget !== undefined && (isNaN(numericBudget) || numericBudget < 0)) {
        return;
    }
      setFormData(prev => ({ ...prev, budget: numericBudget }));
  };

  const handleGeneratePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
        router.push('/signin?redirect=/group-planner');
        return;
    }
     if (!formData.location || !formData.interests) {
      toast({
        title: 'Missing Information',
        description: 'Please provide the location and group interests.',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    setPlan(null);
    try {
        const userIds = [user.uid, ...invitedFriends.map(f => f.uid)];
        const input: GroupPlanInput = {
            ...formData,
            userIds,
            budget: formData.budget || undefined,
        };
        const result = await generateGroupPlanAction(input);
        if (result.error || !result.plan) {
            throw new Error(result.error || "The AI failed to generate a plan.");
        }
        setPlan(result.plan);
        setIsGenerated(true);

    } catch (error: unknown) {
       toast({
        title: 'Error Generating Plan',
        description: error instanceof Error ? error.message : 'An unknown error occurred.',
        variant: 'destructive',
      });
    } finally {
        setIsLoading(false);
    }
  };
  
  const parseTime = (timeStr: string): [number, number] => {
    const now = new Date();
    let hours = now.getHours();
    let minutes = 0;

    const timeMatch = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (timeMatch) {
        hours = parseInt(timeMatch[1], 10);
        minutes = parseInt(timeMatch[2], 10);
        const period = timeMatch[3];
        if (period?.toUpperCase() === 'PM' && hours < 12) {
        hours += 12;
        }
        if (period?.toUpperCase() === 'AM' && hours === 12) {
        hours = 0;
        }
    } else if (timeStr.toLowerCase().includes('morning')) {
        hours = 9;
    } else if (timeStr.toLowerCase().includes('afternoon')) {
        hours = 14;
    } else if (timeStr.toLowerCase().includes('evening')) {
        hours = 19;
    }

    return [hours, minutes];
  }


  const handleAddToCalendar = async () => {
    if (!plan) return;
    
    const events: ics.EventAttributes[] = plan.activities.map(activity => {
        const now = new Date();
        const [startHour, startMinute] = parseTime(activity.time);

        const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), startHour, startMinute);
        const endDate = new Date(startDate.getTime() + 60 * 60 * 1000); // Assume 1 hour duration

        return {
            title: activity.description,
            start: [startDate.getFullYear(), startDate.getMonth() + 1, startDate.getDate(), startDate.getHours(), startDate.getMinutes()] as ics.DateArray,
            end: [endDate.getFullYear(), endDate.getMonth() + 1, endDate.getDate(), endDate.getHours(), endDate.getMinutes()] as ics.DateArray,
            description: `Part of your "${plan.title}" group plan.`,
            location: activity.establishment || '',
        };
    });

    const { error, value } = ics.createEvents(events);

    if (error || !value) {
        toast({ title: 'Error Creating Calendar File', description: error?.message, variant: 'destructive' });
        return;
    }
    
    const blob = new Blob([value], { type: 'text/calendar;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', 'group-plan.ics');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast({ title: 'Calendar File Created!', description: 'Your group plan has been downloaded.' });
  };
  
  const handleStartOver = () => {
      setPlan(null);
      setIsGenerated(false);
      setInvitedFriends([]);
      // Reset other form data if desired
      // setFormData({ location: '', interests: '', timeOfDay: 'full day', budget: undefined });
  };


  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8 sm:py-12">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
          <Wand2 className="h-8 w-8" />
          AI Group Planner
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground">
          Plan the perfect group outing. Add friends and let the AI handle the coordination!
        </p>
      </header>
        
        <div className={cn("transition-opacity duration-500", isGenerated ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100')}>
            <Card className="animate-fade-in-up">
              <form onSubmit={handleGeneratePlan}>
                <CardHeader>
                    <CardTitle>Create Your Group Plan</CardTitle>
                    <CardDescription>Tell us the basics and invite friends. The AI will consider everyone&apos;s tastes!</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="location">Where are you planning this?</Label>
                        <Input id="location" placeholder="e.g., New York, NY or a specific address" value={formData.location} onChange={handleInputChange} />
                         <p className="text-xs text-muted-foreground">Provide a city, neighborhood, or address for the plan.</p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="interests">What are the group&apos;s interests?</Label>
                        <Textarea id="interests" placeholder="e.g., 'A mix of foodies and art lovers', 'Something outdoorsy but not too strenuous', 'Live music and good cocktails...'" value={formData.interests} onChange={handleInputChange} />
                         <p className="text-xs text-muted-foreground">Describe what the group enjoys to help the AI tailor the plan.</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="budget" className="font-medium flex items-center gap-2">
                        <DollarSign className="h-4 w-4" />
                        Budget Per Person (Optional)
                      </Label>
                      <Input
                        id="budget"
                        type="number"
                        placeholder="e.g., 50 for $50"
                        value={formData.budget === undefined ? '' : formData.budget}
                        onChange={handleBudgetChange}
                        disabled={isLoading}
                      />
                       <p className="text-xs text-muted-foreground">Set an approximate budget to help the AI find suitable activities.</p>
                  </div>
                  <FriendSearch onInvite={(friend) => setInvitedFriends(prev => [...prev, friend])} invitedFriends={invitedFriends} />
                  
                  { (invitedFriends.length > 0 || user) &&
                    <div className="mt-6">
                        <h3 className="text-lg font-semibold">Planning Group</h3>
                        <div className="mt-2 space-y-2">
                            <InvitedFriendCard user={user} isProposer />
                            {invitedFriends.map(friend => (
                                <InvitedFriendCard 
                                    key={friend.uid} 
                                    user={friend} 
                                    onRemove={() => setInvitedFriends(prev => prev.filter(f => f.uid !== friend.uid))}
                                />
                            ))}
                        </div>
                    </div>
                  }
                </CardContent>
                <CardFooter>
                    <Button type="submit" disabled={isLoading} className="w-full">
                        {isLoading ? <Icons.spinner className="mr-2" /> : <Sparkles className="mr-2 h-5 w-5" />}
                        Generate Group Plan
                    </Button>
                </CardFooter>
                </form>
            </Card>
        </div>

      {isLoading && (
          <div className="mt-8 flex justify-center">
              <Icons.spinner className="h-8 w-8" />
          </div>
      )}

      {isGenerated && plan && (
          <Card className="animate-fade-in-up">
              <CardHeader>
                   <div className="flex items-center gap-3 text-primary">
                      
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-8 w-8" />
                      <CardTitle className="text-3xl">{plan.title}</CardTitle>
                  </div>
                <CardDescription className="pt-2 select-text">{plan.summary}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {plan.activities.map((activity, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground font-bold">
                        {index + 1}
                      </div>
                      {index < plan.activities.length - 1 && (
                        <div className="w-px flex-grow bg-border" />
                      )}
                    </div>
                    <div className="flex-1 pb-6">
                      <p className="font-semibold text-foreground">{activity.time}</p>
                      <p className="text-muted-foreground select-text">{activity.description}</p>
                      {activity.establishment && (
                        <div className="mt-2 flex items-center gap-2 text-sm text-primary">
                          <MapPin className="h-4 w-4" />
                          <span>{activity.establishment}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </CardContent>
              <CardFooter className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Button onClick={handleStartOver} variant="outline">Start Over</Button>
                  <Button onClick={handleAddToCalendar}>
                      <Download className="mr-2 h-4 w-4" />
                      Add to Calendar
                  </Button>
              </CardFooter>
          </Card>
      )}

    </div>
  );
}


function FriendSearch({ onInvite, invitedFriends }: { onInvite: (friend: FirebaseUser) => void, invitedFriends: FirebaseUser[] }) {
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedQuery] = useDebounce(searchQuery, 300);
    const [results, setResults] = useState<FirebaseUser[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const { user } = useUser();

    useEffect(() => {
        if (!user) return; // Don't search if user is not logged in
        if (debouncedQuery.length > 2) {
            setIsSearching(true);
            searchUsers(debouncedQuery).then(users => {
                setResults(users);
                setIsSearching(false);
            });
        } else {
            setResults([]);
        }
    }, [debouncedQuery, user]);

    const handleInvite = (friend: FirebaseUser) => {
        onInvite(friend);
        setSearchQuery('');
        setResults([]);
    }

    if (!user) {
        return null;
    }

    const filteredResults = results.filter(
        r => r.uid !== user?.uid && !invitedFriends.some(f => f.uid === r.uid)
    );

    return (
        <div className="space-y-2">
            <Label htmlFor="friend-search">Invite Friends</Label>
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input id="friend-search" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search for friends by name..." className="pl-10" />
            </div>
             <p className="text-xs text-muted-foreground">The AI will use their saved spots to find something everyone will enjoy.</p>
            {isSearching && <p className="text-sm text-muted-foreground">Searching...</p>}
            {filteredResults.length > 0 && (
                <div className="space-y-2 border rounded-md p-2 max-h-48 overflow-y-auto">
                    {filteredResults.map(friend => (
                        <div key={friend.uid} className="flex items-center justify-between">
                             <div className="flex items-center gap-2">
                                <Avatar className="h-8 w-8">
                                    <AvatarImage src={friend.photoURL || ''} />
                                    <AvatarFallback>{friend.displayName?.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <span>{friend.displayName}</span>
                            </div>
                            <Button size="sm" variant="outline" onClick={() => handleInvite(friend)}>
                                <UserPlus className="mr-2 h-4 w-4" />
                                Invite
                            </Button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function InvitedFriendCard({ user, onRemove, isProposer = false }: { user: FirebaseUser | null, onRemove?: () => void, isProposer?: boolean }) {
    if (!user) return null;
    return (
        <div className="flex items-center justify-between rounded-md border p-3 bg-muted">
            <div className="flex items-center gap-3">
                <Avatar>
                    <AvatarImage src={user.photoURL || ''} />
                    <AvatarFallback>{user.displayName?.charAt(0)}</AvatarFallback>
                </Avatar>
                <div>
                    <p className="font-semibold">{user.displayName} {isProposer && '(You)'}</p>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                </div>
            </div>
            {!isProposer && onRemove && (
                 <Button size="icon" variant="ghost" onClick={onRemove}>
                    <X className="h-4 w-4" />
                </Button>
            )}
        </div>
    )
}

