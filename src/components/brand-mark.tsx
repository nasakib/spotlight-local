'use client';

import { useId } from 'react';

/**
 * Inline brand mark. Kept as a component (rather than an <Image>) so the mark
 * stays crisp at any size and never depends on the image optimizer, which
 * refuses SVG by default.
 */
export function BrandMark({ className, title = 'Spotlight Local' }: { className?: string; title?: string }) {
  const raw = useId();
  const id = raw.replace(/[^a-zA-Z0-9]/g, '');
  const bg = 'bg' + id;
  const beam = 'beam' + id;
  const glow = 'glow' + id;
  const hole = 'hole' + id;
  const pin = 'pin' + id;
  const soft = 'soft' + id;
  const shadow = 'shadow' + id;
  const clip = 'clip' + id;

  return (
    <svg
      viewBox="0 0 512 512"
      className={className}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1c1332" />
          <stop offset="1" stopColor="#09060f" />
        </linearGradient>
        <linearGradient id={beam} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b7a3ff" stopOpacity="0.55" />
          <stop offset="0.55" stopColor="#8b5cf6" stopOpacity="0.22" />
          <stop offset="1" stopColor="#7c3aed" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.4" r="0.5">
          <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.38" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={hole} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#ded4ff" />
          <stop offset="0.55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#5b21b6" />
        </radialGradient>
        <linearGradient id={pin} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#ded4ff" />
        </linearGradient>
        <filter id={soft} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter id={shadow} x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy="12" stdDeviation="24" floodColor="#7c3aed" floodOpacity="0.6" />
        </filter>
        <clipPath id={clip}>
          <rect width="512" height="512" rx="112" />
        </clipPath>
      </defs>

      <rect width="512" height="512" rx="112" fill={'url(#' + bg + ')'} />
      <g clipPath={'url(#' + clip + ')'}>
        <ellipse cx="256" cy="240" rx="240" ry="240" fill={'url(#' + glow + ')'} />
        <path d="M256 0 L84 486 L428 486 Z" fill={'url(#' + beam + ')'} filter={'url(#' + soft + ')'} />
        <circle cx="256" cy="228" r="150" fill="none" stroke="#8b5cf6" strokeOpacity="0.22" strokeWidth="6" />
        <circle cx="256" cy="228" r="190" fill="none" stroke="#8b5cf6" strokeOpacity="0.12" strokeWidth="6" />
        <g filter={'url(#' + shadow + ')'}>
          <path
            d="M256 108c-62 0-112 50-112 112 0 83 112 218 112 218s112-135 112-218c0-62-50-112-112-112z"
            fill={'url(#' + pin + ')'}
          />
          <circle cx="256" cy="220" r="47" fill={'url(#' + hole + ')'} />
          <circle cx="240" cy="204" r="12" fill="#ffffff" fillOpacity="0.88" />
        </g>
      </g>
    </svg>
  );
}
