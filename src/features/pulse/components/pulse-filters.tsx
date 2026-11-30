'use client';

import { useState } from 'react';
import { cn } from '@/shared/utils';
import { Image as ImageIcon, Calendar, Filter, UserSearch, X, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export interface PulseFilterState {
  type: 'all' | 'post' | 'plan' | 'recommendation';
  mediaOnly: boolean;
  timeframe: 'all' | 'today' | 'week';
  author: string;
}

interface PulseFiltersProps {
  filters: PulseFilterState;
  onChange: (newFilters: PulseFilterState) => void;
}

export function PulseFilters({ filters, onChange }: PulseFiltersProps) {
  const [isAuthorFocused, setIsAuthorFocused] = useState(false);

  const toggleType = (t: PulseFilterState['type']) => {
    onChange({ ...filters, type: filters.type === t ? 'all' : t });
  };

  const hasActiveFilters = filters.type !== 'all' || filters.mediaOnly || filters.timeframe !== 'all' || !!filters.author;

  return (
    <div className="w-full bg-background border border-border/40 rounded-3xl shadow-sm py-2.5 px-4 md:px-6 relative z-10">
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar w-full pb-1">
        
        {/* Clear Filters Button */}
        <AnimatePresence>
          {hasActiveFilters && (
            <motion.button
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              onClick={() => onChange({ type: 'all', mediaOnly: false, timeframe: 'all', author: '' })}
              className="flex items-center justify-center shrink-0 h-8 w-8 rounded-full bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
            >
              <X className="h-4 w-4" />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Filter Indicator Icon */}
        {!hasActiveFilters && (
          <div className="flex items-center justify-center shrink-0 h-8 w-8 rounded-full bg-primary/10 text-primary">
            <Filter className="h-4 w-4" />
          </div>
        )}

        {/* Type Filter */}
        <div className="flex bg-muted rounded-full p-0.5 shrink-0">
          {(['post', 'plan', 'recommendation'] as const).map((t) => (
            <button
              key={t}
              onClick={() => toggleType(t)}
              className={cn(
                "px-3 py-1.5 text-[11px] font-bold rounded-full capitalize transition-all",
                filters.type === t 
                  ? "bg-background shadow-sm text-primary" 
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t}s
            </button>
          ))}
        </div>

        {/* Media Only Toggle */}
        <button
          onClick={() => onChange({ ...filters, mediaOnly: !filters.mediaOnly })}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 shrink-0 rounded-full text-[11px] font-bold transition-all border bubbly-interaction",
            filters.mediaOnly
              ? "bg-primary/10 border-primary/20 text-primary"
              : "bg-muted border-transparent text-muted-foreground hover:bg-muted/80"
          )}
        >
          <ImageIcon className="h-3 w-3" />
          Media Only
        </button>

        {/* Timeframe Filter */}
        <button
          onClick={() => {
            const nextMap: Record<PulseFilterState['timeframe'], PulseFilterState['timeframe']> = {
              'all': 'today',
              'today': 'week',
              'week': 'all'
            };
            onChange({ ...filters, timeframe: nextMap[filters.timeframe] });
          }}
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 shrink-0 rounded-full text-[11px] font-bold transition-all border bubbly-interaction",
            filters.timeframe !== 'all'
              ? "bg-orange-500/10 border-orange-500/20 text-orange-600 dark:text-orange-400"
              : "bg-muted border-transparent text-muted-foreground hover:bg-muted/80"
          )}
        >
          <Calendar className="h-3 w-3" />
          {filters.timeframe === 'all' ? 'Any Time' : filters.timeframe === 'today' ? 'Today' : 'This Week'}
        </button>

        {/* Author Input Filter */}
        <div
          className={cn(
            "flex items-center shrink-0 rounded-full text-[11px] font-bold transition-all border relative",
            filters.author || isAuthorFocused
              ? "bg-purple-500/10 border-purple-500/20 text-purple-600 dark:text-purple-400"
              : "bg-muted border-transparent text-muted-foreground hover:bg-muted/80"
          )}
        >
          <div className="pl-3 py-1.5 flex items-center justify-center">
            {filters.author ? <Sparkles className="h-3 w-3 animate-pulse" /> : <UserSearch className="h-3 w-3" />}
          </div>
          <input
            type="text"
            placeholder="Filter by @username..."
            value={filters.author}
            onFocus={() => setIsAuthorFocused(true)}
            onBlur={() => setIsAuthorFocused(false)}
            onChange={(e) => onChange({ ...filters, author: e.target.value })}
            className="bg-transparent border-none focus:outline-none focus:ring-0 px-2 py-1.5 w-[140px] placeholder:text-muted-foreground/60 text-current"
          />
        </div>

      </div>
    </div>
  );
}

