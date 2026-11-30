'use client';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useRouter } from 'next/navigation';
import { CalendarRange, Bookmark, Users, GitBranch } from 'lucide-react';

export default function PlansDropdown({ 
  renderTrigger, 
  dropdownSide
}: { 
  renderTrigger: () => React.ReactNode; 
  dropdownSide?: "top" | "right" | "bottom" | "left"; 
}) {
  const router = useRouter();

  const menuItems = [
    { label: 'Calendar', icon: CalendarRange, href: '/calendar' },
    { label: 'Saved Plans', icon: Bookmark, href: '/saved-plans' },
    { label: 'Group Planner', icon: Users, href: '/group-planner' },
    { label: 'Conditional Planner', icon: GitBranch, href: '/conditional-planner' },
  ];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {renderTrigger()}
      </DropdownMenuTrigger>
      
      <DropdownMenuContent 
        className="w-56 p-2 rounded-2xl bg-background/95 backdrop-blur-xl border-border/40 shadow-[0_10px_40px_rgba(0,0,0,0.2)] animate-in fade-in zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2" 
        align="center" 
        side={dropdownSide || "top"}
        sideOffset={16}
      >
        <div className="px-2 py-1.5 mb-1">
          <p className="text-sm font-semibold text-foreground/80 tracking-tight">Your Plans</p>
        </div>
        
        <DropdownMenuSeparator className="bg-border/40 mb-2" />
        
        <div className="space-y-1">
          {menuItems.map((item) => (
            <DropdownMenuItem 
              key={item.href}
              className="group flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors focus:bg-primary/10 focus:text-primary"
              onClick={() => router.push(item.href)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-surface/50 text-muted-foreground group-hover:bg-primary/20 group-hover:text-primary transition-colors">
                <item.icon className="h-4 w-4" />
              </div>
              <span className="font-medium">{item.label}</span>
            </DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

