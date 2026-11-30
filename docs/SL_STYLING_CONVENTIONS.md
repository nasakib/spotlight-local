# Spotlight Local Styling Conventions

This document defines shared visual conventions for Spotlight Local surfaces.

## Core Principles
- Preserve high-contrast readability across all active themes (Spotlight Local contrast standards: WCAG AA compliant minimum).
- Use rounded, tactile controls with clear interactive states.
- Keep compact controls icon-first on mobile, text-augmented on larger screens.
- Favor subtle layered gradients over flat blocks for premium surfaces.
- **Glued Flush on Paper Aesthetic:** Components should feel premium and tactile, as if glued flush onto high-quality paper. Cards and containers should have minimalistic dropshadows but distinct, crisp borders (e.g., `border-border/20`) that blend seamlessly into the background without heavy elevation.
- **Melting Buttons:** Buttons should be strategically placed to be distinct yet "melt" into the design. Use transparent or low-opacity backgrounds (`bg-transparent`, `bg-primary/5`) with hover states that bring them forward, ensuring they do not clutter the visual hierarchy.
- **Nomenclature:** User-facing local groups and tribe hubs are officially termed **Tribes**. Internal collections and APIs remain `tribes`.

## Typography & Scale (post May 14, 2026)
- Root font-size scales fluidly: **17px** below `md`, **18px** at `md`+, **18.5px** at `xl`+ (set in `src/app/globals.css`). Do **not** use `html { zoom: ... }` again — it shrinks every absolute unit and re-introduces the "synthetic" UI feel.
- Headings use `clamp()` for fluid display sizes: `h1` 1.875–3rem, `h2` 1.5–2.25rem, `h3` 1.25–1.75rem, `.text-display` 2.25–4rem.
- Tight display letter-spacing (`-0.024em` → `-0.03em`) and 1.02–1.15 line-heights.
- Body line-height **1.6**, paragraphs **1.65**, body letter-spacing **-0.005em**, with `font-feature-settings: "ss01","cv11","kern"`.
- Inputs use `px-5 py-3` for tactile feel.
- Default `--radius` is **1.75rem** — every shadcn surface inherits this. Buttons/icon controls remain `rounded-full`; cards/dialogs/popovers use `rounded-2xl` or `rounded-3xl`.
- Nunito is loaded with weights up to **900** for display headlines.

## Mobile UX
- Mobile primary navigation is the bottom-anchored glass pill in `src/components/mobile-bottom-nav.tsx` — safe-area aware, `md:hidden`, 5 destinations + a centered raised AI Concierge FAB.
- Reserve `pb-24` (or larger) on scrollable surfaces so content clears the bottom nav.
- Header global search bar (`src/components/global-search-bar.tsx`) collapses gracefully on small screens — keep its container `flex-1 min-w-0`.

## Scrollbar Conventions
Use the shared classes defined in src/app/globals.css.

- sl-scrollbar: default branded scrollbar for all scrollable regions.
- sl-scrollbar-menu: tuned thumb gradient for navigation surfaces.
- sl-scrollbar-desktop-hidden: hides scrollbar chrome on desktop while preserving scroll behavior.
- hide-scrollbar: utility to hide scrollbars on all breakpoints.

Behavior rules:
- Primary navigation containers should use sl-scrollbar and sl-scrollbar-menu.
- Desktop menu rails may add sl-scrollbar-desktop-hidden when visual minimalism is preferred.
- Existing custom-scrollbar usage remains compatible and inherits the same Spotlight Local styling.

## Reply Navigation Conventions
- Directional traversal controls remain available for threaded conversations.
- On mobile, keep these controls compact and icon-first to preserve reading width.
- Remove node-centric labels from dense reply surfaces.

## Tribe Destination Conventions
- Tribe pages should read as standalone destinations with dedicated pulse, media, chat, and control surfaces.
- Always surface creator attribution in the hero layer and social surfaces.
- Governance cards must show status, votes, remaining quorum, and actor visibility.

## Theme Contrast Conventions
- Text legibility is automatically preserved via calculated luminance:
  - **Light Backgrounds:** Default text switches to dark purple (`#7c3aed`).
  - **Dark Non-Purple Backgrounds:** Default text switches to white (`#ffffff`).
  - **Dark Purple Backgrounds:** Default text remains off-white/light purple (`#faf5ff`). Use white (`#ffffff`), except when there is a light/white gradient in the background (accent color is light). In that case, use dark gray (`#1f2937`) to maintain legibility against the gradient.
