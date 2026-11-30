# **App Name**: Spotlight Local

## Core Experience

- **Location Type Input:** A predictive search bar (`features/search/components/search-form.tsx`) for entering the vibe or venue type (coffee, karaoke, coworking, etc.).
- **Location Detection:** First attempt precise browser geolocation; fall back to network/IP detection (`/api/ip-location`, used in `features/search/components/search-page.tsx`) when permission is denied so guests still get a useful default.
- **Best Result Selection:** Use an LLM to synthesize reviews + saved spots into a single “Spotlight pick” plus supporting alternates (`features/search/server/actions.ts`).
- **Result Display:** Card layout (`components/result-card.tsx`) with name, description, rating, distance, and tribe notes; include save/share/route actions.
- **Navigation Integration:** Open the user’s preferred maps app (Google Maps currently) with deep-linked directions (handled by result cards + Google Maps service).
- **Guest-friendly Defaults:** Anonymous/guest sessions can search, load tribe recommendations, and see AI reasoning. A lightweight banner in `src/components/app-layout.tsx` reminds them when premium actions (saving spots, joining chats) require an account.

## Style Guidelines

- **Primary color:** Royal purple `#9333EA` (used for CTAs, highlights, and the browser theme-color meta tag).
- **Background:** Weather- and time-driven gradient overlay on top of a dark neutral base (`theme-night`/`theme-day` classes). Fallback is near-black `#050816` with soft blur effects.
- **Accent color:** Carbon black (`#000000`) for chips, badges, and icon fills; keep contrast high against the purple focus states.
- **Typography:** Use Google’s *Inter* for both headings and body; lean on semi-bold weights for CTA labels and AI outputs.
- **Iconography:** Clean, geometric Lucide icons sized 16–32px with subtle pulse/slide animations when highlighting AI actions.
- **Motion:** Apply short fade/slide transitions (`animate-fade-in-up/down`) when results, weather backgrounds, or dialogs appear to reinforce the “AI reveal” moment.
