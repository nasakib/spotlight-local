
'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  SidebarFooter,
  useSidebar,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Search, Flame, MessageCircleMore, BrainCircuit, TicketCheck, Sunrise, UsersRound, CloudLightning, LayoutGrid, TrendingUp, ShoppingBag, UserCircle2, Building, ChevronDown, Bell, Heart, Download, Globe2, Activity, Sparkles } from 'lucide-react';
import dynamic from 'next/dynamic';

const AccountDropdown = dynamic(() => import('./account-dropdown'), { ssr: false });
const WearablesModal = dynamic(() => import('./wearables-modal'), { ssr: false });
import { NotificationBell } from './notification-bell';
import { useActor } from '@/shared/providers/actor-context';

const plannerSubItems = [
    { href: '/planner', label: 'Daily Planner', icon: Sunrise },
    { href: '/group-planner', label: 'Group Planner', icon: UsersRound },
    { href: '/conditional-planner', label: 'Conditional Planner', icon: CloudLightning },
];
const plannerHrefs = plannerSubItems.map((item) => item.href);

const menuItems = [
    // ── Discover (the things people open every session) ──
    { href: '/ai-concierge', label: 'Spotlight AI', icon: Sparkles },
    { href: '/pulse', label: 'Pulse', icon: Flame },
    { href: '/locality', label: 'Locality', icon: TicketCheck },
    { href: '/search', label: 'Search', icon: Search },
    { href: '/tribes', label: 'Tribes', icon: Globe2 },

    // ── Conversations ──
    { href: '/messages', label: 'Messages', icon: MessageCircleMore },
    { href: '#alerts', label: 'Alerts', icon: Bell, isNotification: true },
];


const businessMenuItems = [
    { href: '/business/dashboard', label: 'Overview', icon: LayoutGrid },
    { href: '/business/analytics', label: 'Analytics', icon: TrendingUp },
    { href: '/business/offerings', label: 'My Offerings', icon: ShoppingBag },
]

const clinicalMenuItems = [
    { href: '/clinical', label: 'Clinical Lab', icon: BrainCircuit },
]

export default function AppSidebar() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { activeActor, availableActors } = useActor();
  const [isWearablesOpen, setIsWearablesOpen] = useState(false);

    const ownedBusinessActors = availableActors.filter((actor) => actor.type === 'BUSINESS');
    const selectedBusinessId = activeActor?.type === 'BUSINESS'
        ? activeActor.id
        : ownedBusinessActors[0]?.id;

    const withBusinessId = (href: string, businessId?: string) => {
        if (!businessId) return href;
        return `${href}?businessId=${encodeURIComponent(businessId)}`;
    };

  const handleLinkClick = () => {
    setOpenMobile(false);
  };

  const isBusiness = activeActor?.type === 'BUSINESS';

  return (
    <Sidebar className="border-border/40 shadow-sm">
        <SidebarHeader className="py-4 px-4 bg-background sticky top-0 z-10 border-b border-border/30">
            <Link href="/" className="flex items-center gap-3">
                <Image src="/icon.svg" alt="sL" width={48} height={48} className="w-9 h-9 text-primary" />
                <span className="text-xl font-bold tracking-tight group-data-[collapsed=true]:hidden">sL</span>
            </Link>
        </SidebarHeader>
        <SidebarContent className="overflow-y-auto px-3 py-4 flex flex-col gap-2 sl-scrollbar sl-scrollbar-menu lg:sl-scrollbar-desktop-hidden">
            <SidebarMenu className="space-y-1">
                {activeActor?.type === 'USER' && (
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            asChild
                            size="lg"
                            className="text-base h-12 w-full justify-start rounded-xl mb-2 transition-all hover:bg-muted hover:scale-[1.02]"
                            isActive={pathname === `/users/${activeActor.id}`}
                            tooltip={{content: 'My Profile'}}
                            onClick={handleLinkClick}
                            >
                            <Link href={`/users/${activeActor.id}`} className="flex items-center gap-3 w-full">
                                <UserCircle2 className="h-6 w-6 shrink-0" />
                                <span className="group-data-[collapsed=true]:hidden font-semibold">My Profile</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                )}
                {menuItems.map((item) => {
                    if ('isNotification' in item && item.isNotification) {
                        return (
                            <SidebarMenuItem key={item.href}>
                                <NotificationBell 
                                    renderTrigger={(unreadCount) => (
                                        <SidebarMenuButton
                                            asChild
                                            size="lg"
                                            isActive={pathname === item.href}
                                            tooltip={{content: item.label}}
                                            className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02] cursor-pointer"
                                        >
                                            <div className="flex items-center gap-3 w-full relative">
                                                <item.icon className={`h-6 w-6 shrink-0 ${pathname === item.href ? 'text-primary' : 'text-muted-foreground'}`} />
                                                <span className="group-data-[collapsed=true]:hidden font-medium">{item.label}</span>
                                                {unreadCount > 0 && (
                                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 h-5 min-w-[20px] rounded-full bg-red-500 text-[10px] font-bold text-white flex items-center justify-center px-1.5 shadow-lg shadow-red-500/30 animate-in zoom-in duration-200">
                                                        {unreadCount > 99 ? '99+' : unreadCount}
                                                    </span>
                                                )}
                                            </div>
                                        </SidebarMenuButton>
                                    )}
                                />
                            </SidebarMenuItem>
                        );
                    }
                    
                    return (
                        <SidebarMenuItem key={item.href}>
                            <SidebarMenuButton
                                asChild
                                size="lg"
                                isActive={pathname === item.href}
                                tooltip={{content: item.label}}
                                onClick={handleLinkClick}
                                className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02]"
                            >
                                <Link href={item.href} className="flex items-center gap-3 w-full relative">
                                    <item.icon className={`h-6 w-6 shrink-0 ${pathname === item.href ? 'text-primary' : 'text-muted-foreground'}`} />
                                    <span className="group-data-[collapsed=true]:hidden font-medium">{item.label}</span>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    );
                })}

                {/* ── Planners hub: collapsible group ── */}
                <SidebarMenuItem>
                    <Collapsible defaultOpen={plannerHrefs.includes(pathname)} className="group/planners">
                        <CollapsibleTrigger asChild>
                            <SidebarMenuButton
                                size="lg"
                                isActive={plannerHrefs.includes(pathname)}
                                tooltip={{ content: 'Planners' }}
                                className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02]"
                            >
                                <Sunrise className={`h-6 w-6 shrink-0 ${plannerHrefs.includes(pathname) ? 'text-primary' : 'text-muted-foreground'}`} />
                                <span className="group-data-[collapsed=true]:hidden font-medium flex-1 text-left">Planners</span>
                                <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]/planners:rotate-180 group-data-[collapsed=true]:hidden text-muted-foreground" />
                            </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                            <SidebarMenuSub>
                                {plannerSubItems.map((sub) => (
                                    <SidebarMenuSubItem key={sub.href}>
                                        <SidebarMenuSubButton
                                            asChild
                                            isActive={pathname === sub.href}
                                            onClick={handleLinkClick}
                                            className="h-9 rounded-lg"
                                        >
                                            <Link href={sub.href} className="flex items-center gap-2">
                                                <sub.icon className="h-4 w-4 shrink-0" />
                                                <span>{sub.label}</span>
                                            </Link>
                                        </SidebarMenuSubButton>
                                    </SidebarMenuSubItem>
                                ))}
                            </SidebarMenuSub>
                        </CollapsibleContent>
                    </Collapsible>
                </SidebarMenuItem>
            </SidebarMenu>
            
            <SidebarMenu className="mt-4 space-y-1 border-t border-border/40 pt-4">
                <p className="px-3 py-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground/60 group-data-[collapsed=true]:hidden">
                    Research
                </p>
                {clinicalMenuItems.map((item) => (
                    <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                            asChild
                            size="lg"
                            className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02]"
                            isActive={pathname === item.href}
                            tooltip={{content: item.label}}
                            onClick={handleLinkClick}
                            >
                            <Link href={item.href} className="flex items-center gap-3 w-full">
                                <item.icon className={`h-6 w-6 shrink-0 ${pathname === item.href ? 'text-primary' : 'text-muted-foreground'}`} />
                                <span className="group-data-[collapsed=true]:hidden font-semibold">{item.label}</span>
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                ))}
            </SidebarMenu>

            {(isBusiness || activeActor?.type === 'USER') && (
                <SidebarMenu className="mt-6 space-y-1 border-t border-border/40 pt-4">
                    <p className="px-3 py-2 text-[11px] font-black uppercase tracking-widest text-muted-foreground/60 group-data-[collapsed=true]:hidden">
                        {isBusiness ? 'Business Tools' : 'For Businesses'}
                    </p>
                    {isBusiness ? (
                        businessMenuItems.map((item) => (
                            <SidebarMenuItem key={item.href}>
                                <SidebarMenuButton
                                    asChild
                                    size="lg"
                                    className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02]"
                                    isActive={pathname === item.href}
                                    tooltip={{content: item.label}}
                                    onClick={handleLinkClick}
                                    >
                                    <Link href={withBusinessId(item.href, selectedBusinessId)} className="flex items-center gap-3 w-full">
                                        <item.icon className="h-6 w-6 text-primary shrink-0" />
                                        <span className="group-data-[collapsed=true]:hidden font-semibold">{item.label}</span>
                                    </Link>
                                </SidebarMenuButton>
                            </SidebarMenuItem>
                        ))
                    ) : ownedBusinessActors.length > 0 ? (
                        <>
                            {businessMenuItems.map((item) => (
                                <SidebarMenuItem key={item.href}>
                                    <SidebarMenuButton
                                        asChild
                                        size="lg"
                                        className="text-base h-12 w-full justify-start rounded-xl transition-all hover:bg-muted hover:scale-[1.02]"
                                        isActive={pathname === item.href}
                                        tooltip={{ content: item.label }}
                                        onClick={handleLinkClick}
                                    >
                                        <Link href={withBusinessId(item.href, selectedBusinessId)} className="flex items-center gap-3 w-full">
                                            <item.icon className="h-6 w-6 text-primary shrink-0" />
                                            <span className="group-data-[collapsed=true]:hidden font-semibold">{item.label}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                            <div className="px-3 pt-2 group-data-[collapsed=true]:hidden">
                                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground/60 mb-2">Your Businesses</p>
                                <div className="space-y-1.5">
                                    {ownedBusinessActors.map((businessActor) => (
                                        <Link
                                            key={businessActor.id}
                                            href={withBusinessId('/business/dashboard', businessActor.id)}
                                            onClick={handleLinkClick}
                                            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                                        >
                                            <Building className="h-3.5 w-3.5 shrink-0" />
                                            <span className="truncate">{businessActor.name}</span>
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        </>
                    ) : (
                        <SidebarMenuItem>
                             <SidebarMenuButton asChild size="lg" className="text-base h-12 w-full justify-start rounded-xl bg-primary/5 hover:bg-primary/10 transition-all border border-primary/10" tooltip={{content: 'Create a Business'}}>
                                <Link href="/for-businesses" className="flex items-center gap-3 w-full">
                                    <ShoppingBag className="h-6 w-6 text-primary shrink-0" />
                                    <span className="group-data-[collapsed=true]:hidden font-semibold text-primary">Grow Your Brand</span>
                                </Link>
                             </SidebarMenuButton>
                        </SidebarMenuItem>
                    )}
                </SidebarMenu>
            )}
            <div className="mt-auto pt-6 group-data-[collapsed=true]:hidden pb-4 space-y-3">
                <div className="bg-gradient-to-br from-green-500/10 to-primary/10 rounded-2xl p-4 border border-green-500/20 text-center">
                    <Activity className="h-6 w-6 text-green-500 mx-auto mb-2 animate-pulse" />
                    <p className="text-sm font-bold text-foreground mb-1">Wearables</p>
                    <p className="text-[11px] text-muted-foreground mb-3 leading-tight">Contribute biometric data.</p>
                    <Button onClick={() => setIsWearablesOpen(true)} size="sm" variant="outline" className="w-full rounded-xl font-bold shadow-sm shadow-green-500/10 border-green-500/30 text-green-500 hover:bg-green-500/10">Pair Device</Button>
                </div>

                <div className="bg-gradient-to-br from-accent/10 to-primary/10 rounded-2xl p-4 border border-primary/20 text-center">
                    <Heart className="h-6 w-6 text-primary mx-auto mb-2" />
                    <p className="text-sm font-bold text-foreground mb-1">Wallet</p>
                    <p className="text-[11px] text-muted-foreground mb-3 leading-tight">Top off your credits for premium features.</p>
                    <Link href="/wallet" onClick={handleLinkClick}>
                        <Button size="sm" variant="outline" className="w-full rounded-xl font-bold shadow-sm shadow-primary/10 border-primary/30 text-primary hover:bg-primary/10">Buy Credits</Button>
                    </Link>
                </div>

                <div className="bg-gradient-to-br from-primary/10 to-accent/10 rounded-2xl p-4 border border-primary/20 text-center">
                    <Download className="h-6 w-6 text-primary mx-auto mb-2" />
                    <p className="text-sm font-bold text-foreground mb-1">Get the App</p>
                    <p className="text-[11px] text-muted-foreground mb-3 leading-tight">Install Spotlight Local for a faster, native experience.</p>
                    <Link href="/install-app" onClick={handleLinkClick}>
                        <Button size="sm" className="w-full rounded-xl font-bold shadow-md shadow-primary/20">Install Spotlight Local</Button>
                    </Link>
                </div>
            </div>
        </SidebarContent>
        <SidebarFooter className="border-t border-border/30 bg-muted p-4">
            <AccountDropdown />
        </SidebarFooter>
        <WearablesModal isOpen={isWearablesOpen} onClose={() => setIsWearablesOpen(false)} />
    </Sidebar>
  );
}

