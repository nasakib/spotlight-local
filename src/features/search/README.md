# Search Feature

## Modules
- `components/search-page.tsx`: Orchestrates weather/location state, renders forms/results.
- `components/search-form.tsx`: Predictive intent form.
- `hooks/use-search.ts`: Client hook managing async flow, toasts, local storage.
- `server/actions.ts`: `findBestPlace` server action (Gemini + Google Maps + Firestore saved spots).

## Flow Diagram
```
[SearchPageContent]
   |-- SearchForm (intent input)
   |-- useSearch(user)
         |-- findBestPlace (server)
              |-- searchGoogleMaps -> promotions/profile
              |-- selectBestEstablishment (Genkit prompt)
         '-- updates bestResult + otherResults
   |-- ResultCard (shared) + SavedSpot interactions
```
