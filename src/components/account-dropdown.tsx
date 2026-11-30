
'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useUser, useAuth } from '@/shared/providers/firebase';
import { useActor } from '@/shared/providers/actor-context';
import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { User as UserIcon, LogOut, ChevronUp, Check, Building, Download, Settings, SlidersHorizontal } from 'lucide-react';
import { useToast } from '@/shared/hooks/use-toast';
import { Button } from './ui/button';
import { useSidebar } from './ui/sidebar';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePWAInstall } from '@/shared/hooks/use-pwa-install';
import { useState } from 'react';
import { AccessibilitySettingsDialog } from '@/shared/components/accessibility-settings-dialog';

export default function AccountDropdown({ 
  renderTrigger, 
  dropdownSide
}: { 
  renderTrigger?: () => React.ReactNode; 
  dropdownSide?: "top" | "right" | "bottom" | "left"; 
} = {}) {
  const { user } = useUser();
  const { activeActor, availableActors, setActiveActor } = useActor();
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const { open, isMobile } = useSidebar();
  const { isInstallable, install } = usePWAInstall();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleSignOut = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      router.push('/');
      toast({
        title: 'Signed Out',
        description: 'You have been successfully signed out.',
      });
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to sign out. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const getInitials = (name: string | null | undefined) => {
    if (!name) return 'U';
    const names = name.split(' ').filter(Boolean);
    if (names.length > 1) {
      return (names[0][0] + names[names.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };


  if (!user || user.isAnonymous) {
    return (
      <Button onClick={() => router.push('/signin')} className="w-full font-bold shadow-sm shadow-primary/10 rounded-xl py-5">
        Sign In / Join
      </Button>
    );
  }

  const actorDisplay = activeActor || {
    id: user.uid,
    type: 'USER',
    name: user.displayName || 'User',
    image: user.photoURL || undefined,
    balance: 0
  };

  const formatBalance = (balance?: number) => {
    if (balance === undefined) return '';
    return `${balance} Credits`;
  };

  const isExpanded = isMobile ? true : open;

  if(!isExpanded) {
    return (
      <>
        <DropdownMenu>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            {renderTrigger ? (
                                renderTrigger()
                            ) : (
                                <Button variant="ghost" className="p-2 h-auto relative">
                                    <Avatar className="h-8 w-8">
                                        <AvatarImage src={actorDisplay.image} alt={actorDisplay.name} />
                                        <AvatarFallback>{getInitials(actorDisplay.name)}</AvatarFallback>
                                    </Avatar>
                                </Button>
                            )}
                        </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="right" align="center">My Account</TooltipContent>
                </Tooltip>
            </TooltipProvider>
            <DropdownMenuContent side={dropdownSide} align="end" sideOffset={4} className="w-56 mb-2 ml-2">
                <DropdownMenuLabel>
                    <div className="flex justify-between items-center">
                      <div className="min-w-0">
                        <p className="text-sm font-medium leading-none truncate">{actorDisplay.name}</p>
                        <p className="text-xs leading-none text-muted-foreground truncate">{actorDisplay.type === 'USER' ? user.email : 'Business Account'}</p>
                      </div>
                      <div className="shrink-0 bg-primary/10 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full ml-2">
                        {formatBalance(actorDisplay.balance)}
                      </div>
                    </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Switch Account</DropdownMenuLabel>
                {availableActors.map((actor) => (
                  <DropdownMenuItem key={`${actor.type}:${actor.id}`} onSelect={() => setActiveActor(actor)}>
                        <Avatar className="mr-2 h-4 w-4">
                            <AvatarImage src={actor.image} alt={actor.name} />
                            <AvatarFallback>{getInitials(actor.name)}</AvatarFallback>
                        </Avatar>
                        <span className="truncate">{actor.name}</span>
                    {activeActor?.id === actor.id && activeActor?.type === actor.type && <Check className="ml-auto h-4 w-4" />}
                    </DropdownMenuItem>
                ))}
                
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => router.push('/profile')}>
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span>My Profile</span>
                </DropdownMenuItem>
                {isInstallable && (
                    <DropdownMenuItem onSelect={install}>
                        <Download className="mr-2 h-4 w-4" />
                        <span>Download App</span>
                    </DropdownMenuItem>
                )}
                <DropdownMenuItem onSelect={() => router.push('/settings/account')}>
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    <span>Account Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
                    <Settings className="mr-2 h-4 w-4" />
                    <span>Accessibility Settings</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={handleSignOut}>
                  <LogOut className="mr-2 h-4 w-4" />
                  <span>Sign Out</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>

        <AccessibilitySettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
      </>
    )
  }

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {renderTrigger ? (
            renderTrigger()
        ) : (
            <Button variant="ghost" className="w-full justify-between items-center p-2 h-auto">
                <div className="flex items-center gap-2 overflow-hidden flex-1 min-w-0">
                    <Avatar className="h-8 w-8">
                        <AvatarImage src={actorDisplay.image} alt={actorDisplay.name} />
                        <AvatarFallback>{getInitials(actorDisplay.name)}</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col items-start text-left overflow-hidden min-w-0">
                         <p className="text-sm font-medium leading-none truncate">{actorDisplay.name}</p>
                         <p className="text-[10px] truncate font-semibold mt-0.5 text-primary">{formatBalance(actorDisplay.balance)}</p>
                    </div>
                </div>
                <ChevronUp className="h-4 w-4 shrink-0" />
            </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={dropdownSide} align="center" sideOffset={8} className="w-56 rounded-xl border-border/40 shadow-xl">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Switch Account</DropdownMenuLabel>
        {availableActors.map((actor) => (
          <DropdownMenuItem key={`${actor.type}:${actor.id}`} onSelect={() => setActiveActor(actor)}>
                <div className="flex items-center w-full">
                    {actor.type === 'USER' ? <UserIcon className="mr-2 h-4 w-4" /> : <Building className="mr-2 h-4 w-4" />}
                    <span className="truncate">{actor.name}</span>
              {activeActor?.id === actor.id && activeActor?.type === actor.type && <Check className="ml-auto h-4 w-4" />}
                </div>
            </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/profile')}>
            <UserIcon className="mr-2 h-4 w-4" />
            <span>My Profile</span>
        </DropdownMenuItem>
        {isInstallable && (
            <DropdownMenuItem onSelect={install}>
                <Download className="mr-2 h-4 w-4" />
                <span>Download App</span>
            </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => router.push('/settings/account')}>
            <SlidersHorizontal className="mr-2 h-4 w-4" />
            <span>Account Settings</span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
            <Settings className="mr-2 h-4 w-4" />
            <span>Accessibility Settings</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleSignOut}>
          <LogOut className="mr-2 h-4 w-4" />
          <span>Sign Out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <AccessibilitySettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}

