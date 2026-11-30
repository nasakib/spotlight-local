# Spotlight Feature

## Structure
- `components/landing-page.tsx`: Guest-friendly hero CTA + auth handoff.
- Depends on shared providers (`firebase`, `weather`) and `useAsyncFlow` for guest session start.

## Data Flow
```
[LandingPageContent]
   |-- useUser/useAuth (shared firebase)
   |-- useToast for UX pulseback
   '-- router push -> /search
```
