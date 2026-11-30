import { describe, it, expect } from 'vitest';
import { buildFuzzySearchUrl, buildGeocodeUrl, mapAzureResults, haversineMiles } from './azure';

const CENTER = { lat: 34.0932, lon: -83.7613 };

describe('Azure Maps provider', () => {
  it('builds a fuzzy search URL with radius and centre', () => {
    const url = new URL(buildFuzzySearchUrl({ query: 'coffee', lat: CENTER.lat, lon: CENTER.lon, radiusMeters: 8047 }));
    expect(url.origin).toBe('https://atlas.microsoft.com');
    expect(url.pathname).toBe('/search/fuzzy/json');
    expect(url.searchParams.get('api-version')).toBe('1.0');
    expect(url.searchParams.get('query')).toBe('coffee');
    expect(url.searchParams.get('lat')).toBe(String(CENTER.lat));
    expect(url.searchParams.get('radius')).toBe('8047');
    expect(url.searchParams.get('typeahead')).toBe('false');
  });

  it('builds a geocode URL', () => {
    const url = new URL(buildGeocodeUrl('Hoschton, GA'));
    expect(url.pathname).toBe('/geocode');
    expect(url.searchParams.get('query')).toBe('Hoschton, GA');
    expect(url.searchParams.get('api-version')).toBe('2023-06-01');
  });

  it('maps results, drops distant ones, dedupes and sorts by distance', () => {
    const near = { ...CENTER, lat: CENTER.lat + 0.005 };
    const far = { lat: CENTER.lat + 1, lon: CENTER.lon };

    const mapped = mapAzureResults(
      [
        { position: far, poi: { name: 'Far Cafe' }, address: { freeformAddress: '1 Far Rd' } },
        { position: near, poi: { name: 'Near Cafe' }, address: { freeformAddress: '2 Near Rd' } },
        { position: near, poi: { name: 'Near Cafe' }, address: { freeformAddress: '2 Near Rd' } },
        { position: near, poi: { name: 'Bakery' }, address: { freeformAddress: '3 Near Rd' } },
      ],
      CENTER,
      5,
      true
    );

    expect(mapped.map((p) => p.name)).toEqual(['Near Cafe', 'Bakery']);
    expect(mapped[0].placeId).toBeDefined();
    expect(mapped[0].placeId?.startsWith('azure:')).toBe(true);
    expect(mapped[0].rating).toBe(0);
    expect(mapped[0].reviewData).toBe('');
  });

  it('computes mileage with the haversine formula', () => {
    const d = haversineMiles(CENTER.lat, CENTER.lon, CENTER.lat + 0.0145, CENTER.lon);
    expect(d).toBeGreaterThan(0.9);
    expect(d).toBeLessThan(1.1);
  });
});
