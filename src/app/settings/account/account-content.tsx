'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { signOut } from 'firebase/auth';
import {
  ArrowLeft,
  User as UserIcon,
  Sun,
  Moon,
  Laptop,
  Eye,
  Shield,
  Download,
  LogOut,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useUser, useAuth } from '@/shared/providers/firebase/provider';
import { useAccessibility, type ColorblindMode } from '@/shared/providers/accessibility-provider';
import { usePWAInstall } from '@/shared/hooks/use-pwa-install';
import { useToast } from '@/shared/hooks/use-toast';
import { cn } from '@/shared/utils';

type ThemeChoice = 'light' | 'dark' | 'system';

const THEME_OPTIONS: { value: ThemeChoice; label: string; icon: React.ReactNode }[] = [
  { value: 'light', label: 'Light', icon: <Sun className="h-4 w-4" /> },
  { value: 'dark', label: 'Dark', icon: <Moon className="h-4 w-4" /> },
  { value: 'system', label: 'System', icon: <Laptop className="h-4 w-4" /> },
];

/**
 * Account settings content — extracted for lazy loading via next/dynamic.
 * Uses usePWAInstall which accesses browser APIs (ssr: false).
 */
export default function AccountSettingsContent() {
  const { user, loading: authLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const {
    colorblindMode,
    setColorblindMode,
    borderless,
    setBorderless,
  } = useAccessibility();
  const { isInstallable, install } = usePWAInstall();

  if (authLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    router.push('/signin?redirect=/settings/account');
    return null;
  }

  const handleSignOut = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      router.push('/');
      toast({ title: 'Signed Out', description: 'You have been successfully signed out.' });
    } catch {
      toast({ title: 'Error', description: 'Failed to sign out. Please try again.', variant: 'destructive' });
    }
  };

  const activeTheme = (theme as ThemeChoice) || 'system';

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => router.back()}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Account Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Control how Spotlight Local looks, feels, and shares your information.
          </p>
        </div>
      </div>

      {/* Account */}
      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-primary" />
            Account
          </CardTitle>
          <CardDescription>
            Signed in as <span className="font-semibold text-foreground">{user.displayName || user.email || 'User'}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild variant="outline" className="w-full justify-start rounded-xl h-11">
            <Link href="/profile">
              <UserIcon className="h-4 w-4 mr-2" /> View my profile
            </Link>
          </Button>
          {isInstallable && (
            <Button
              variant="outline"
              className="w-full justify-start rounded-xl h-11"
              onClick={install}
            >
              <Download className="h-4 w-4 mr-2" /> Install Spotlight Local app
            </Button>
          )}
          <Button
            variant="outline"
            className="w-full justify-start rounded-xl h-11 text-destructive hover:text-destructive"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4 mr-2" /> Sign out
          </Button>
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Appearance
          </CardTitle>
          <CardDescription>Pick the theme that feels right for the time of day.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                className={cn(
                  'flex flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition-all',
                  activeTheme === option.value
                    ? 'border-primary/50 bg-primary/5 ring-2 ring-primary/20 text-primary'
                    : 'border-border/40 hover:border-border/80 hover:bg-muted/50 text-foreground',
                )}
                aria-pressed={activeTheme === option.value}
              >
                {option.icon}
                <span className="text-sm font-semibold">{option.label}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Accessibility */}
      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Eye className="h-5 w-5 text-primary" />
            Accessibility
          </CardTitle>
          <CardDescription>
            Adjust visuals to make the app comfortable for your eyes.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label htmlFor="colorblind-select" className="text-sm font-medium leading-none">
              Colorblind mode
            </Label>
            <p className="text-xs text-muted-foreground">
              Daltonization filters shift indistinguishable colors so they&apos;re easier to tell apart.
            </p>
            <Select
              value={colorblindMode}
              onValueChange={(v) => setColorblindMode(v as ColorblindMode)}
            >
              <SelectTrigger id="colorblind-select">
                <SelectValue placeholder="Select mode" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None / Default</SelectItem>
                <SelectItem value="protanopia">Protanopia (Red-Blind)</SelectItem>
                <SelectItem value="deuteranopia">Deuteranopia (Green-Blind)</SelectItem>
                <SelectItem value="tritanopia">Tritanopia (Blue-Blind)</SelectItem>
                <SelectItem value="achromatopsia">Achromatopsia (Grayscale)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <Label htmlFor="borderless-toggle" className="text-sm font-medium leading-none">
                Borderless mode
              </Label>
              <p className="text-xs text-muted-foreground">
                Hide hard borders and distinguish components with soft shadows and pastel gradients, like 3D paper cutouts.
              </p>
            </div>
            <Switch
              id="borderless-toggle"
              checked={borderless}
              onCheckedChange={setBorderless}
            />
          </div>
        </CardContent>
      </Card>

      {/* Privacy */}
      <Card className="border-border/60 bg-background rounded-3xl overflow-hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Privacy
          </CardTitle>
          <CardDescription>
            Control how your location and presence are shared with the network.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button asChild variant="outline" className="w-full justify-start rounded-xl h-11">
            <Link href="/settings/privacy">
              <Shield className="h-4 w-4 mr-2" /> Location privacy
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full justify-start rounded-xl h-11">
            <Link href="/privacy">
              <Eye className="h-4 w-4 mr-2" /> Privacy policy
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

