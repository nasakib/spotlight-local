'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirebase } from '@/shared/providers/firebase/provider';
import { useToast } from '@/shared/hooks/use-toast';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MapPin, Eye, EyeOff, Shield, Radio, Loader2, ArrowLeft, Activity } from 'lucide-react';
import { cn } from '@/shared/utils';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { Switch } from '@/components/ui/switch';

type LocationMode = 'exact' | 'approximate' | 'hidden';

interface LocationModeOption {
  value: LocationMode;
  label: string;
  description: string;
  icon: React.ReactNode;
  color: string;
}

const MODES: LocationModeOption[] = [
  {
    value: 'exact',
    label: 'Exact Location',
    description: 'Full GPS accuracy. Best for hyper-local discovery and directions.',
    icon: <MapPin className="h-5 w-5" />,
    color: 'text-green-500',
  },
  {
    value: 'approximate',
    label: 'Approximate (City-Level)',
    description: 'Rounded to ~1 km. You appear in your city but not your exact street.',
    icon: <Radio className="h-5 w-5" />,
    color: 'text-amber-500',
  },
  {
    value: 'hidden',
    label: 'Offline / Hidden',
    description: 'Location tracking disabled. You won\'t appear on maps or receive proximity alerts.',
    icon: <EyeOff className="h-5 w-5" />,
    color: 'text-red-500',
  },
];

export default function LocationPrivacyPage() {
  const { user, loading: authLoading } = useUser();
  const { firestore } = useFirebase();
  const router = useRouter();
  const { toast } = useToast();
  const [mode, setMode] = useState<LocationMode>('exact');
  const [wearableOptIn, setWearableOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Load current setting from Firestore user doc
  useEffect(() => {
    if (authLoading || !user || !firestore) return;
    (async () => {
      try {
        const userDoc = await getDoc(doc(firestore, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data();
          if (data?.locationMode && ['exact', 'approximate', 'hidden'].includes(data.locationMode)) {
            setMode(data.locationMode as LocationMode);
          }
          if (data?.wearableTelemetryOptIn !== undefined) {
            setWearableOptIn(data.wearableTelemetryOptIn);
          }
        }
      } catch {
        // Default to 'exact' if we can't read
      }
      setLoaded(true);
    })();
  }, [user, authLoading, firestore]);

  const handleSaveLocation = async (newMode: LocationMode) => {
    if (!user || !firestore || newMode === mode) return;
    setSaving(true);
    try {
      await updateDoc(doc(firestore, 'users', user.uid), {
        locationMode: newMode,
      });
      setMode(newMode);
      toast({
        title: 'Location preference updated',
        description: `Switched to "${MODES.find(m => m.value === newMode)?.label}".`,
      });
    } catch {
      toast({ title: 'Failed to update setting', variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleWearableToggle = async (checked: boolean) => {
    if (!user || !firestore) return;
    setSaving(true);
    try {
      await updateDoc(doc(firestore, 'users', user.uid), {
        wearableTelemetryOptIn: checked,
      });
      setWearableOptIn(checked);
      toast({
        title: 'Wearable Telemetry Updated',
        description: checked ? "You are now contributing to the Universal Connectome." : "Your wearable data is now completely private.",
      });
    } catch {
      toast({ title: 'Failed to update setting', variant: 'destructive' });
    }
    setSaving(false);
  };

  if (authLoading || !loaded) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    router.push('/signin?redirect=/settings/privacy');
    return null;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Location Privacy</h1>
          <p className="text-muted-foreground text-sm mt-1">Control how your location is shared with the Spotlight Local network.</p>
        </div>
      </div>

      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            BabelForge Wearable Telemetry
          </CardTitle>
          <CardDescription>
            Choose whether to securely and anonymously share your biological telemetry (HRV, GSR) with the Universal Connectome to unlock dynamic local deals.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-4 rounded-2xl border border-border/40 hover:border-border/80 transition-all">
            <div className="flex-1 min-w-0 pr-4">
              <span className="font-semibold text-[15px]">Connectome Participation</span>
              <p className="text-sm text-muted-foreground mt-1">
                If enabled, your local pulse state will anonymously merge with the community to power &quot;Vibe Zones&quot; and unlock exclusive Flash Deals on the Pulse dashboard.
              </p>
            </div>
            <Switch 
              checked={wearableOptIn} 
              onCheckedChange={handleWearableToggle}
              disabled={saving}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Location Sharing Mode
          </CardTitle>
          <CardDescription>
            Choose how precise your location is when interacting with the pulse, ads, and proximity features.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {MODES.map((option) => (
            <button
              key={option.value}
              type="button"
              disabled={saving}
              onClick={() => handleSaveLocation(option.value)}
              className={cn(
                "w-full flex items-start gap-4 p-4 rounded-2xl border transition-all text-left",
                mode === option.value
                  ? "border-primary/50 bg-primary/5 ring-2 ring-primary/20 shadow-sm"
                  : "border-border/40 hover:border-border/80 hover:bg-muted/50"
              )}
            >
              <div className={cn("mt-0.5 shrink-0", option.color)}>
                {option.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[15px]">{option.label}</span>
                  {mode === option.value && (
                    <span className="text-[10px] font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-full uppercase tracking-wider">Active</span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-1">{option.description}</p>
              </div>
              <div className={cn(
                "mt-1 h-5 w-5 rounded-full border-2 shrink-0 flex items-center justify-center transition-colors",
                mode === option.value ? "border-primary bg-primary" : "border-border/60"
              )}>
                {mode === option.value && (
                  <div className="h-2 w-2 rounded-full bg-primary-foreground" />
                )}
              </div>
            </button>
          ))}
        </CardContent>
      </Card>

      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Eye className="h-4 w-4 text-muted-foreground" />
            What this means
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="text-sm text-muted-foreground space-y-2">
            <li className="flex items-start gap-2">
              <span className="text-green-500 font-bold text-xs mt-0.5">●</span>
              <span><strong>Exact</strong> — Full discovery experience. Nearby businesses, events, and posts are visible. You appear on the map.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-amber-500 font-bold text-xs mt-0.5">●</span>
              <span><strong>Approximate</strong> — City-level visibility. You still see local content, but your pin is generalized.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-red-500 font-bold text-xs mt-0.5">●</span>
              <span><strong>Hidden</strong> — Fully invisible. No GPS tracking, no proximity notifications, no map presence.</span>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

