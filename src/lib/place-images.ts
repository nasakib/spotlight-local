/**
 * Best-effort place imagery without a paid photo API.
 *
 * Azure Maps (our place provider) does not return photos, so we resolve a
 * representative image from Wikipedia/Wikimedia Commons by name. Results are
 * cached in-process; callers fall back to a branded cover when nothing matches.
 */

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MISS_TTL_MS = 2 * 60 * 1000;
const TIMEOUT_MS = 4000;
const cache = new Map<string, { url: string | null; at: number }>();

const BAD_NAME = /(logo|map|flag|coat[ _]of[ _]arms|seal|diagram|chart|signature|poster|banner|icon)/i;
const GOOD_EXT = /\.(jpe?g|png|webp)(\?|$)/i;

function cacheKey(name: string, address?: string) {
  return (name + '|' + (address || '')).toLowerCase().slice(0, 160);
}

async function getJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'SpotlightLocal/1.0 (+https://www.spotlight-local.xyz)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      next: { revalidate: 86400 },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

function pickCommonsImage(payload: unknown, tokens: string[]): string | null {
  const pages = (payload as { query?: { pages?: Record<string, unknown> } })?.query?.pages;
  if (!pages) return null;
  const candidates = Object.values(pages) as Array<{
    title?: string;
    imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
  }>;
  for (const page of candidates) {
    const title = page.title || '';
    if (!title || BAD_NAME.test(title)) continue;
    // For named places, require at least one meaningful token so unrelated
    // search hits (people, events) do not end up as the place photo.
    if (tokens.length > 0 && !tokens.some((token) => title.toLowerCase().includes(token))) continue;
    const info = page.imageinfo?.[0];
    const url = info?.thumburl || info?.url;
    if (!url || !url.startsWith('https://') || !GOOD_EXT.test(url)) continue;
    if (info?.mime && !info.mime.startsWith('image/')) continue;
    return url;
  }
  return null;
}

async function resolve(name: string, address?: string): Promise<string | null> {
  const clean = name.trim();
  if (clean.length < 3) return null;

  // Landmarks and cities usually have a Wikipedia page with a lead image.
  const summary = await getJson(
    'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(clean.replace(/\s+/g, '_'))
  );
  const thumb = (summary as { thumbnail?: { source?: string } } | null)?.thumbnail?.source;
  if (thumb && thumb.startsWith('https://') && GOOD_EXT.test(thumb) && !BAD_NAME.test(thumb)) {
    return thumb;
  }

  const tokens = nameTokens(clean);
  for (const query of [clean + ' storefront', clean]) {
    const commons = await getJson(
      'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search' +
        '&gsrsearch=' + encodeURIComponent(query + ' filetype:bitmap') +
        '&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url%7Cmime&iiurlwidth=900'
    );
    const image = pickCommonsImage(commons, tokens);
    if (image) return image;
  }
  return null;
}

export async function findPlaceImage(name: string, address?: string): Promise<string | null> {
  const key = cacheKey(name, address);
  const hit = cache.get(key);
  if (hit) {
    const ttl = hit.url ? CACHE_TTL_MS : MISS_TTL_MS;
    if (Date.now() - hit.at < ttl) return hit.url;
  }

  const url = await resolve(name, address);
  if (cache.size > 400) cache.clear();
  cache.set(key, { url, at: Date.now() });
  return url;
}
