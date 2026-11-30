
'use client';

import Image from 'next/image';
import { useState, useEffect, FormEvent, useRef } from 'react';
import { useUser } from '@/shared/providers/firebase/provider';
import { useRouter } from 'next/navigation';
import { useToast } from '@/shared/hooks/use-toast';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Icons } from '@/components/icons';
import { createPlanIdeasAction, savePlanAction } from '@/app/conditional-planner/actions';
import type {
  CreateConditionalPlanInput,
  PlanIdeasOutput,
  PlanIdea,
  SavedPlanConditions,
} from '@/lib/types';
import {
  Timer,
  Sparkles,
  Sun,
  Snowflake,
  CloudRain,
  Thermometer,
  Calendar as CalendarIcon,
  Wand2,
  Save,
  CalendarClock,
  DollarSign,
} from 'lucide-react';

export function ConditionalPlannerClient() {
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  const [formState, setFormState] = useState<Omit<CreateConditionalPlanInput, 'userId'>>({
      location: '',
      planDescription: '',
      weather: 'any',
      temperature: 70,
      occasion: '',
      budget: undefined,
  });
  const [isMounted, setIsMounted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiResponse, setAiResponse] = useState<PlanIdeasOutput | null>(null);
  const [savingStates, setSavingStates] = useState<Record<number, boolean>>({});
  const cache = useRef(new Map<string, PlanIdeasOutput>());

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (isMounted) {
      const savedLocation = localStorage.getItem('userLocation');
      if (savedLocation) {
        setFormState(prev => ({ ...prev, location: savedLocation }));
      }
    }
  }, [isMounted]);

  // Handles form submission to generate plan ideas from the AI.
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/signin?redirect=/conditional-planner');
      return;
    }
    if (!formState.location.trim()) {
      toast({
        title: 'Location is required',
        description: 'Please enter a location for your plan.',
        variant: 'destructive',
      });
      return;
    }
    if (!formState.planDescription.trim()) {
      toast({
        title: 'Plan description is required',
        description: 'Please describe your ideal plan.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    setAiResponse(null);

    const cacheKey = JSON.stringify(formState);
    if (cache.current.has(cacheKey)) {
      setAiResponse(cache.current.get(cacheKey)!);
      setIsSubmitting(false);
      return;
    }

    try {
      const input: CreateConditionalPlanInput = {
        userId: user.uid,
        ...formState,
        budget: formState.budget || undefined,
      };

      const result = await createPlanIdeasAction(input);

      if (result.error || !result.output) {
        throw new Error(result.error || 'Failed to generate plan ideas.');
      }

      setAiResponse(result.output);
      cache.current.set(cacheKey, result.output);
    } catch (error) {
      toast({
        title: 'Error Creating Plan Ideas',
        description: (error as Error).message,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Saves a selected plan idea to the user's profile.
  const handleSavePlan = async (plan: PlanIdea, index: number) => {
    if (!user) {
      router.push('/signin?redirect=/conditional-planner');
      return;
    }
    setSavingStates((prev) => ({ ...prev, [index]: true }));

    try {
      // Construct the conditions object from the current form state.
      const conditions: SavedPlanConditions = {
        location: formState.location,
        weather: formState.weather,
        temperature: formState.temperature,
        occasion: formState.occasion,
        budget: formState.budget,
      };

      const result = await savePlanAction(user.uid, plan, conditions);
      if (result.error) {
        throw new Error(result.error);
      }
      toast({
        title: 'Plan Saved!',
        description: `"${plan.title}" has been saved. We'll notify you when the conditions are met!`,
      });
    } catch (error) {
      toast({
        title: 'Error Saving Plan',
        description: (error as Error).message,
        variant: 'destructive',
      });
    } finally {
      setSavingStates((prev) => ({ ...prev, [index]: false }));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { id, value } = e.target;
    setFormState(prev => ({...prev, [id]: value}));
  };

  const handleBudgetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const budgetValue = value === '' ? undefined : parseInt(value, 10);
      if (budgetValue !== undefined && (isNaN(budgetValue) || budgetValue < 0)) {
        return;
      }
      setFormState(prev => ({...prev, budget: budgetValue}));
  }

  const handleSelectChange = (id: string, value: string) => {
     setFormState(prev => ({...prev, [id]: value}));
  };
  
  const handleSliderChange = (value: number[]) => {
      setFormState(prev => ({...prev, temperature: value[0]}));
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8 sm:py-12">
      <header className="text-center mb-8">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-primary flex items-center justify-center gap-3">
          <Timer className="h-8 w-8" />
          Conditional Planner
        </h1>
        <p className="mt-3 text-md md:text-lg text-muted-foreground">
          Set your perfect conditions, and let the AI generate creative ideas
          for you.
        </p>
      </header>

      <Card>
        <form onSubmit={handleSubmit}>
          <CardHeader>
            <CardTitle>Define Your Ideal Day</CardTitle>
            <CardDescription>
              Tell us what conditions would make for a perfect outing. The AI will generate ideas and save them, notifying you when the conditions are just right.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="location">
                Where should this plan take place?
              </Label>
              <Input
                id="location"
                placeholder="e.g., San Francisco, CA"
                value={formState.location}
                onChange={handleInputChange}
                disabled={isSubmitting}
              />
               <p className="text-xs text-muted-foreground">Enter a city or a general area for your plan.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="planDescription">
                <Wand2 className="inline-block mr-2 h-4 w-4" />
                Describe your ideal plan or vibe
              </Label>
              <Textarea
                id="planDescription"
                placeholder="e.g., 'A scenic bike ride that ends at a brewery with an outdoor patio', or 'A lazy afternoon reading in a cozy cafe...'"
                rows={4}
                value={formState.planDescription}
                onChange={handleInputChange}
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">The more details you provide, the better the AI&apos;s suggestions will be.</p>
            </div>

            <div className="space-y-2">
                <Label htmlFor="budget" className='flex items-center gap-2'>
                    <DollarSign className="inline-block h-4 w-4" />
                    Budget Per Person (Optional)
                </Label>
                <Input
                    id="budget"
                    type="number"
                    placeholder="e.g., 50 for $50"
                    value={formState.budget === undefined ? '' : formState.budget}
                    onChange={handleBudgetChange}
                    disabled={isSubmitting}
                />
                <p className="text-xs text-muted-foreground">Set an approximate budget to help the AI find suitable activities.</p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>
                  <CloudRain className="inline-block mr-2 h-4 w-4" />
                  Weather (optional)
                </Label>
                <Select
                  onValueChange={(value) => handleSelectChange('weather', value)}
                  value={formState.weather || 'any'}
                  disabled={isSubmitting}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Any Weather" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="any">Any Weather</SelectItem>
                    <SelectItem value="sunny">
                      <Sun className="inline-block mr-2 h-4 w-4" />
                      Sunny
                    </SelectItem>
                    <SelectItem value="snowy">
                      <Snowflake className="inline-block mr-2 h-4 w-4" />
                      Snowy
                    </SelectItem>
                    <SelectItem value="rainy">
                      <CloudRain className="inline-block mr-2 h-4 w-4" />
                      Rainy
                    </SelectItem>
                  </SelectContent>
                </Select>
                 <p className="text-xs text-muted-foreground">Pick a weather condition to trigger your plan.</p>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label>
                    <Thermometer className="inline-block mr-2 h-4 w-4" />
                    Temperature (optional)
                  </Label>
                  <span className="text-sm text-muted-foreground font-medium">
                    {formState.temperature}°F
                  </span>
                </div>
                <Slider
                  min={0}
                  max={100}
                  step={5}
                  value={[formState.temperature || 70]}
                  onValueChange={handleSliderChange}
                  disabled={isSubmitting}
                />
                 <p className="text-xs text-muted-foreground">Set your ideal temperature.</p>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="occasion">
                <CalendarIcon className="inline-block mr-2 h-4 w-4" />
                Occasion / Holiday (optional)
              </Label>
              <Input
                id="occasion"
                placeholder="e.g., Anniversary, Halloween, first day of spring..."
                value={formState.occasion}
                onChange={handleInputChange}
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">Let the AI know if this plan is for a specific event or holiday.</p>
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? (
                <Icons.spinner className="mr-2" />
              ) : (
                <Sparkles className="mr-2 h-5 w-5" />
              )}
              Generate Plan Ideas
            </Button>
          </CardFooter>
        </form>
      </Card>

      {isSubmitting && (
        <div className="mt-8 flex justify-center">
          <Icons.spinner className="h-8 w-8" />
        </div>
      )}

      {aiResponse && (
        <div className="mt-8 space-y-2">
          <h2 className="text-2xl font-bold tracking-tight mb-4 flex items-center gap-2 animate-fade-in-up">
            
<Image src="/icon.svg" alt="sL" width={48} height={48} className="h-6 w-6 text-primary" />
            Here are some ideas for you...
          </h2>
          <Accordion
            type="single"
            collapsible
            className="w-full space-y-4"
          >
            {aiResponse.planIdeas.map((idea, index) => (
              <Card
                key={index}
                className="animate-fade-in-up"
                style={{ animationDelay: `${index * 150}ms` }}
              >
                <AccordionItem value={`item-${index}`} className="border-b-0">
                  <AccordionTrigger className="p-6 text-left hover:no-underline">
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold">{idea.title}</h3>
                      <p className="text-sm text-muted-foreground mt-1 select-text">
                        {idea.description}
                      </p>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="p-6 pt-0">
                    <div className="space-y-4">
                      {idea.suggestedDate && (
                        <div className="flex items-center gap-2 text-sm font-medium text-primary bg-primary/10 p-2 rounded-md">
                          <CalendarClock className="h-4 w-4" />
                          <span>{idea.suggestedDate}</span>
                        </div>
                      )}
                      <ul className="space-y-2 text-sm text-muted-foreground list-disc pl-5 select-text">
                        {idea.activities.map((activity, i) => (
                          <li key={i}>{activity}</li>
                        ))}
                      </ul>
                      <Button
                        onClick={() => handleSavePlan(idea, index)}
                        disabled={savingStates[index]}
                        className="w-full"
                      >
                        {savingStates[index] ? (
                          <Icons.spinner className="mr-2" />
                        ) : (
                          <Save className="mr-2 h-4 w-4" />
                        )}
                        Save Plan
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              </Card>
            ))}
          </Accordion>
        </div>
      )}
    </div>
  );
}

