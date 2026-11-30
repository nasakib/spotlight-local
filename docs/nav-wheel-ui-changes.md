# Nav Wheel & Stories UI Experimental Changes

This document outlines the intentions and implementation details of the experimental "Nav Half-Wheel" and "Stories Arch" UI changes. These changes are currently stashed/branched away in favor of the consolidated sidebar.

## 1. Nav Half-Wheel
**Intent:** Provide an ergonomic, thumb-friendly navigation system for mobile devices that expands from a pill on the left edge into a semi-circle.

**Implementation Details:**
- **Shape & Elasticity:** The wheel was styled to stretch vertically (an ellipse with `WHEEL_VH_X=60vh` and `WHEEL_VH_Y=70vh`). The `framer-motion` elasticity was tightly constrained (`dragElastic={{ left: 0.3, right: 0 }}`) to prevent the user from ever dragging the wheel fully to the right, strictly enforcing the "half-wheel" aesthetic.
- **Swipe-to-Close:** Drag constraints and velocity checks were added so that a quick swipe to the left instantly dismisses the wheel. Swipe-back browser navigation was disabled globally using `overscroll-behavior-x: none` to prevent conflicts.
- **Dynamic Contextual Coloring:** Using `useWeather`, the closed wheel pill dynamically shifted colors. During 'day' or 'dawn', it used the primary brand color. During 'night' or 'sunset', it used a deep `purple-900` to match Spotlight Local conventions.
- **Dropdown Coverage:** To ensure all pages were accessible without crowding the wheel, we implemented `pulse-dropdown.tsx`, `pulse-dropdown.tsx`, and `tribes-dropdown.tsx`. The `ItemBubble` components were refactored with `forwardRef` to seamlessly trigger these Radix UI dropdowns.

## 2. Stories Arch & "Your Story" Pin
**Intent:** Revamp the top stories dial from a flat carousel into an arched, horizontally-cut pizza arrangement emanating from a central hub.

**Implementation Details:**
- **Arch Layout:** The outer dial was shifted downwards and constrained to a 180-degree spread, making the story pins rotate around a bottom-anchored hub.
- **Pin Orientation:** The `StoryPin` counter-rotation was fixed so that the Spotlight Local pin shape (rounded square atop a downward-pointing triangle) always remained perfectly upright, with the pointy side strictly pointing downwards.
- **Central Hub & Animations:** The "Your Story" button was flush-centered within the hub. We added a low-res, pixelated `mix-blend-overlay` animation to the hub's background that reacted to weather and time of day (e.g., purple pulsing glow, blurring slightly during rain).

## 3. Decoupled Notifications
**Intent:** Separate calendar alerts from general activity.
**Implementation Details:**
- The `NotificationBell` component was extended with a `variant` prop (`'general'` or `'calendar'`).
- The Calendar variant explicitly filters for reservations and calendar events, utilizing a `CalendarCheck` icon.
- Both bells were placed in the top header and within the Nav Wheel's inner account arc.

## How to Restore
These features are preserved in the git history and the `feature/nav-wheel-ui` branch. You can restore them by checking out that branch or cherry-picking the relevant UI commits.