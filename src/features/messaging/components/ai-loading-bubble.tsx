'use client';

export function AiLoadingBubble() {
  return (
    <div className="flex flex-col gap-2">
      <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-purple-200/90">
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        Spotlight AI
      </div>
      <div className="inline-flex w-fit items-center gap-1 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-purple-200 animate-bounce [animation-delay:-0.3s]" />
        <span className="h-2 w-2 rounded-full bg-purple-300 animate-bounce [animation-delay:-0.15s]" />
        <span className="h-2 w-2 rounded-full bg-fuchsia-300 animate-bounce" />
      </div>
      <p className="text-[11px] text-purple-200/80">Thinking through your request...</p>
    </div>
  );
}
