
'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/shared/hooks/use-toast';
import { LocateFixed, SearchIcon, DollarSign, Sparkles } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';

import { cn } from '@/shared/utils';

interface SearchFormProps {
  onSearch: (placeType: string, distance: number, locationQuery: string, preferences: string, budget?: number, isSurpriseMe?: boolean) => void;
  isLoading: boolean;
  locationQuery: string;
  setLocationQuery: (value: string) => void;
  onLocationClick: () => void;
  className?: string;
}

const predictivePlaceholders = [
    "e.g., coffee shop, bookstore, park...",
    "e.g., quiet restaurants, live music venues...",
    "e.g., vegan food, art galleries, hiking trails...",
    "e.g., dog-friendly cafes, rooftop bars...",
    "e.g., museums, libraries, public markets..."
];

export default function SearchForm({ onSearch, isLoading, locationQuery, setLocationQuery, onLocationClick, className }: SearchFormProps) {
  const [placeType, setPlaceType] = useState('');
  const [distance, setDistance] = useState(5); // Default distance in miles
  const [preferences, setPreferences] = useState('');
  const [budget, setBudget] = useState<number | undefined>(undefined);
  const [placeholder, setPlaceholder] = useState(predictivePlaceholders[0]);
  const { toast } = useToast();
  
  useEffect(() => {
    const interval = setInterval(() => {
        setPlaceholder(prev => {
            const currentIndex = predictivePlaceholders.indexOf(prev);
            const nextIndex = (currentIndex + 1) % predictivePlaceholders.length;
            return predictivePlaceholders[nextIndex];
        });
    }, 3000); // Change placeholder every 3 seconds

    return () => clearInterval(interval);
  }, []);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!placeType.trim()) {
      toast({
        title: 'What are you looking for?',
        description: 'Please enter a place type (e.g., "coffee") to start your search.',
        variant: 'destructive',
      })
      return;
    }
     if (!locationQuery.trim()) {
      toast({
        title: 'Location Needed',
        description: 'Please enter a location or use the button to find places near you.',
        variant: 'destructive',
      })
      return;
    }
    onSearch(placeType, distance, locationQuery, preferences, budget);
  };

  const handleBudgetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const numericValue = value === '' ? undefined : parseInt(value, 10);
    if (numericValue !== undefined && (isNaN(numericValue) || numericValue < 0)) {
        return;
    }
    setBudget(numericValue);
  }

  return (
    <form onSubmit={handleSubmit} className={cn("flex flex-col gap-8 animate-fade-in-up", className)}>
      
      <div className="flex flex-col gap-3">
        <Label htmlFor="placeType" className="font-medium">
          What are you looking for?
        </Label>
        <Input
          id="placeType"
          name="placeType"
          placeholder={placeholder}
          className="w-full h-12 text-base"
          value={placeType}
          onChange={(e) => setPlaceType(e.target.value)}
          disabled={isLoading}
        />
      </div>

      <div className="flex flex-col gap-3">
          <Label htmlFor="locationQuery" className="font-medium">
            Your Location (e.g., city, address, or coordinates)
          </Label>
          <div className="flex gap-2 items-center">
            <Input
              id="locationQuery"
              name="locationQuery"
              placeholder="e.g., Atlanta, GA or your current address"
              className="w-full h-12 text-base"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              disabled={isLoading}
            />
            <Button 
              type="button" 
              size="icon" 
              variant="default"
              className="h-12 w-12 shrink-0" 
              onClick={onLocationClick} 
              disabled={isLoading}
              aria-label="Get current location"
            >
              <LocateFixed className="h-5 w-5" />
            </Button>
          </div>
      </div>
      
      <div className="flex flex-col gap-3">
        <Label htmlFor="preferences" className="font-medium">
            Vibe & Preferences (Optional)
        </Label>
        <Textarea
          id="preferences"
          name="preferences"
          placeholder="e.g., 'a quiet place to read', 'a lively spot for a date', 'scenic view'..."
          value={preferences}
          onChange={(e) => setPreferences(e.target.value)}
          disabled={isLoading}
        />
      </div>

       <div className="flex flex-col gap-3">
        <Label htmlFor="budget" className="font-medium flex items-center gap-2">
          <DollarSign className="h-4 w-4" />
          Budget Per Person (Optional)
        </Label>
        <Input
          id="budget"
          type="number"
          placeholder="e.g., 25 for $25"
          value={budget === undefined ? '' : budget}
          onChange={handleBudgetChange}
          disabled={isLoading}
        />
       </div>

      <div className="flex flex-col gap-4">
        <div className='flex justify-between items-center'>
            <Label htmlFor="distance" className="font-medium">
            Search Radius
            </Label>
            <span className="text-sm text-muted-foreground font-medium">{distance} miles</span>
        </div>
        <Slider
          id="distance"
          min={1}
          max={30}
          step={1}
          value={[distance]}
          onValueChange={(value) => setDistance(value[0])}
          disabled={isLoading}
          className="py-4"
        />
      </div>

      <Button type="submit" size="lg" className="w-full h-14 text-lg font-bold mt-8 shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform" disabled={isLoading}>
        <SearchIcon className="mr-2 h-5 w-5" />
        Search
      </Button>

      <Button
        type="button"
        variant="secondary"
        onClick={(e) => {
          e.preventDefault();
          onSearch(placeType, distance, locationQuery, preferences, budget, true);
        }}
        className="w-full h-12 font-semibold mt-3 text-secondary-foreground hover:bg-secondary/80 border border-primary/20 border-dashed"
        disabled={isLoading}
      >
        <Sparkles className="mr-2 h-4 w-4 text-primary" />
        Surprise Me
      </Button>
    </form>
  );
}

