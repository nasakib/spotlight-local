import type { Establishment, SearchAndSelectBestEstablishmentInput } from '@/lib/types';
import { searchGoogleMaps as searchGooglePlaces } from './google';
import { searchOsmPlaces } from './osm';
import { searchAzurePlaces } from './azure';

export { summarizePlaceFlow } from './google';
export { searchOsmPlaces } from './osm';
export { searchAzurePlaces } from './azure';
export { searchGooglePlaces };

export type MapsProvider = 'google' | 'osm' | 'azure';

/**
 * google when an API key is present (better places data, reviews, photos),
 * otherwise the free OpenStreetMap provider.
 *
 * MAPS_PROVIDER=google|osm forces a choice.
 */
export function resolveMapsProvider(): MapsProvider {
  const explicit = (process.env.MAPS_PROVIDER || '').toLowerCase();
  if (explicit === 'google' || explicit === 'osm' || explicit === 'azure') return explicit;
  if (process.env.GOOGLE_MAPS_API_KEY) return 'google';
  if (process.env.AZURE_MAPS_KEY) return 'azure';
  return 'osm';
}

/**
 * The application's single entry point for "find places near here".
 *
 * The historical name is kept so every existing caller keeps working; the
 * implementation is now provider-agnostic.
 */
export async function searchGoogleMaps(
  input: SearchAndSelectBestEstablishmentInput,
  skipSummaries = false
): Promise<Establishment[]> {
  const provider = resolveMapsProvider();
  if (provider === 'google') return searchGooglePlaces(input, skipSummaries);
  if (provider === 'azure') return searchAzurePlaces(input, skipSummaries);
  return searchOsmPlaces(input, skipSummaries);
}
