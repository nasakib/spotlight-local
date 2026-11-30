# Side-Nav Wheel & Stories Pin – UI Change Log

_Last updated: 2026-05-15_

This change log documents the UI rework requested for the left-edge side
navigation wheel and the pulse Stories dial.

## 1. Side-Nav Wheel (`src/components/half-wheel-nav.tsx`)

### Wheel size – an "anatomically incorrect" circle
- The expanded shell is now a roughly-circular blob whose diameter is `70vmin`
  – i.e. its radius is ≈ `0.35` of the screen's smaller dimension, sitting
  comfortably in the requested `0.25–0.5 * screen radius` range.
- The previous full-height half-oval (`100dvh × 50vw`) is gone.
- The blob uses an irregular `border-radius`
  (`52% 48% 50% 50% / 55% 45% 55% 45%`) to give it the requested
  hand-drawn / "anatomically incorrect" look rather than a perfect oval.
- It is anchored so its visual centre sits on the **left edge of the
  viewport**, so only the right ~half of the blob is visible on screen and
  it never bleeds into the page content.
- Item arcs are now expressed in `vmin`
  (`r = 26vmin` outer, `r = 13vmin` inner) so every nav item stays inside
  the wheel at any viewport size.

### Closed pill – regular vertical pill on the left edge
- The closed pill is a regular-sized vertical pill (`width: 18px`,
  `height: 96px`) rounded only on the right side, sitting flush against
  the left edge at the vertical centre of the viewport.
- On press / left-edge swipe, the pill morphs (via the shared
  `layoutId="navHub"` motion button) into the mid-sized circular button,
  from which the radar pulses and the larger nav wheel emanate.

### Reversed animation: pill → mid-circle → wheel
- The morph chain now reads in the requested direction:
  1. **Pill** (closed handle on the left edge)
  2. **Mid-sized circle** (~58% of the wheel diameter, also anchored to the
     left edge so only its right half is visible).
  3. **Larger nav wheel emanates** from the mid-circle (the shell springs
     out with `transform-origin: left center`, scaling from `0.55 → 1`).
  4. Items spring in along the arc once the wheel is fully open.
- A `midCircleVisible` / `shellVisible` state machine drives the staged
  timeline; on close it reverses (items collapse → shell shrinks → mid
  circle morphs back into the pill).
- The shared `layoutId="navHub"` motion button morphs `width`, `height`
  and `marginLeft` between the pill and the mid-circle, so the
  transformation reads as a single bubble inflating outward.

### Visible radar pulse on the pill
- Three staggered radar rings (`scale 0.05 → 1.2`, `opacity 0.6 → 0`,
  looping every 2.6s) are now rendered at all times the nav is mounted –
  so the closed pill itself visibly pulses with the radar.
- The previous `mix-blend-mode: screen` (which made the rings invisible
  on the pastel background) has been removed; rings now use a solid
  `2px` border in `hsl(var(--primary)/0.6)` plus a soft radial-gradient
  fill so they are clearly visible against any background.
- Pulse origin tracks the hub coordinates (left edge, vertical centre),
  so when the wheel opens the same pulse layer continues to emanate
  from the wheel's pivot.

## 2. Stories Pins (`src/features/pulse/components/StoriesBar.tsx`)

### SL's iconic pin shape
- The pin shape was rebuilt to match Spotlight's iconic map pin
  (mirrors `src/components/local-map/identity-map-pin.tsx`):
  rounded-square avatar badge (`rounded-[1.15rem]` with a soft
  paper-coloured background ring) sitting on top of a downward-pointing
  triangle pointer (`border-t-[10px]` triangle).
- The previous "half-disc" shape (`rounded-t-full rounded-b-none`) is
  gone — that shape did not resemble a pin and was getting clipped by the
  container's rounded-bottom mask.

### Fits inside the component – no clipping
- Per-pin tile grew slightly (`64×80`) to accommodate the badge + pointer
  + name label without overflow.
- Dial radius (`translateY`) tuned to `160px` so all pins land inside the
  container.

### Horizontal half-circle, rotatable
- Pins are arranged on a horizontal arc (spread up to `120°`, evenly
  distributed) with the dial centred at the top of the component.
- The dial remains horizontally drag-rotatable; pins counter-rotate so
  the avatars stay upright as the dial spins.

## 3. Files changed

- `src/components/half-wheel-nav.tsx`
- `src/features/pulse/components/StoriesBar.tsx`
- `docs/CHANGELOG-half-wheel-nav-and-stories.md` (this file)
