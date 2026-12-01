import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import { cn } from '@/shared/utils';

/**
 * Placeholder for features that are temporarily out of the product.
 * Keeps a calm, informative surface instead of a dead link.
 */
export function ComingSoon({
  title,
  body,
  bullet,
  className,
}: {
  title: string;
  body: string;
  bullet?: string;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-3xl border border-border/50 bg-card/60 p-6 md:p-8',
        className
      )}
    >
      <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-primary/80">Coming soon</p>
            <h2 className="text-lg font-bold tracking-tight md:text-xl">{title}</h2>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{body}</p>
            {bullet ? <p className="text-xs text-muted-foreground/80">{bullet}</p> : null}
          </div>
        </div>
        <Link
          href="/pulse"
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-border/60 px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-muted md:self-center"
        >
          Explore Pulse <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
