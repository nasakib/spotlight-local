'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDebouncedCallback } from 'use-debounce';
import { Search, Loader2, Users, MapPin, Sparkles, X } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/shared/utils';
import { searchUsersAction } from '@/app/pulse/actions/search';
import type { UserSearchResult } from '@/services/server/social';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { useWeather } from '@/shared/providers/weather';

/**
 * Global semantic/NLP search bar. Lives in the app header.
 *
 * - Type to search people in real time (debounced).
 * - Press Enter or click "Search 'q' in places" to deep-link to /search?q=...
 *   which runs the existing AI-powered locality search (semantic vibe + budget
 *   + location). The search bar treats the input as natural language.
 * - "/" anywhere on the page focuses this input.
 */
export function GlobalSearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const { resolvedTheme } = useTheme();
  const { timeOfDay } = useWeather();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  const isDarkMode = resolvedTheme === 'dark';
  const isNight = timeOfDay === 'night';
  const isDarkHeader = hasMounted && (isDarkMode || isNight);
  const isEveningOrMorning = hasMounted && (timeOfDay === 'sunset' || timeOfDay === 'sunrise');

  const performSearch = useDebouncedCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setPeople([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    try {
      const result = await searchUsersAction(q.trim());
      setPeople((result.users ?? []).slice(0, 5));
    } catch {
      setPeople([]);
    } finally {
      setIsSearching(false);
    }
  }, 280);

  useEffect(() => {
    performSearch(query);
  }, [query, performSearch]);

  // "/" hotkey focuses search.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || (e.target as HTMLElement | null)?.isContentEditable) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, [open]);

  const submit = useCallback(
    (q?: string) => {
      const value = (q ?? query).trim();
      if (!value) return;
      setOpen(false);
      router.push(`/search?q=${encodeURIComponent(value)}`);
    },
    [query, router]
  );

  return (
    <div ref={containerRef} className="relative w-full max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className={cn(
          'flex items-center gap-2 rounded-full border px-3.5 py-2 transition-all shadow-sm',
          isDarkHeader
            ? 'border-border/40 bg-muted/60 focus-within:bg-muted focus-within:border-border/80 focus-within:ring-2 focus-within:ring-primary/20'
            : isEveningOrMorning
            ? 'border-slate-300/80 bg-slate-100/80 focus-within:bg-white focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-primary/20'
            : 'border-border/80 bg-background/90 focus-within:border-primary/40 focus-within:bg-background focus-within:ring-2 focus-within:ring-primary/15'
        )}
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setOpen(true)}
          placeholder="Search spots, people, vibes…"
          aria-label="Global search"
          className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-muted-foreground/70"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setPeople([]);
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="rounded-full p-1 text-muted-foreground/70 hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <kbd className="hidden h-5 items-center rounded-md border border-border/60 bg-background px-1.5 text-[10px] font-bold text-muted-foreground sm:inline-flex">
          /
        </kbd>
      </form>

      {open && (query.length >= 2 || people.length > 0) && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 max-h-[70vh] overflow-y-auto rounded-3xl border border-border/60 bg-popover/95 p-2 shadow-2xl backdrop-blur-xl"
        >
          {/* Primary: NLP places search */}
          <button
            type="button"
            onClick={() => submit()}
            className="flex w-full items-center gap-3 rounded-2xl bg-primary/10 px-3 py-2.5 text-left transition-colors hover:bg-primary/15"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-foreground">
                Search “{query}” in places
              </p>
              <p className="truncate text-xs text-muted-foreground">
                Run AI-powered locality match
              </p>
            </div>
            <span className="hidden rounded-md border border-border/60 bg-background px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground sm:inline">
              ↵
            </span>
          </button>

          {/* People */}
          <div className="mt-2 px-2 pb-1 pt-2 text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground/70">
            People
          </div>
          {isSearching && people.length === 0 ? (
            <div className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching people…
            </div>
          ) : people.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground">
              No people match “{query}”
            </div>
          ) : (
            <ul className="space-y-0.5">
              {people.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/users/${p.id}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-muted"
                  >
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarImage src={p.photoURL ?? undefined} alt={p.name ?? ''} />
                      <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">
                        {(p.name ?? '?').charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {p.name || 'Anonymous'}
                      </p>
                      {p.username && (
                        <p className="truncate text-xs text-muted-foreground">@{p.username}</p>
                      )}
                    </div>
                    <Users className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                  </Link>
                </li>
              ))}
            </ul>
          )}

          <Link
            href={`/users?q=${encodeURIComponent(query)}`}
            onClick={() => setOpen(false)}
            className="mt-1 flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <MapPin className="h-3.5 w-3.5" /> See all results in Search →
          </Link>
        </div>
      )}
    </div>
  );
}

