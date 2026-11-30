'use client';

/**
 * Free map fallback.
 *
 * Renders the OpenStreetMap embed for a single point. No API key, no billing
 * account, no client-side SDK. Used when NEXT_PUBLIC_MAP_PROVIDER=osm so the
 * app still shows a real map in demo mode.
 *
 * Trade-off: no custom markers, no click handlers, no dark styling. It is a
 * demo-grade map, not a replacement for the Google view.
 */
export function OsmMapEmbed({
  lat,
  lng,
  zoom = 15,
  className = 'h-full w-full',
  title = 'Map',
}: {
  lat: number;
  lng: number;
  zoom?: number;
  className?: string;
  title?: string;
}) {
  const delta = zoom >= 15 ? 0.008 : zoom >= 13 ? 0.02 : 0.05;
  const bbox = [lng - delta, lat - delta, lng + delta, lat + delta]
    .map((value) => value.toFixed(5))
    .join('%2C');
  const src = 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox
    + '&layer=mapnik&marker=' + lat + '%2C' + lng;

  return (
    <iframe
      title={title}
      src={src}
      className={className + ' border-0'}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
    />
  );
}

export function isOsmMapMode(): boolean {
  return (process.env.NEXT_PUBLIC_MAP_PROVIDER || 'google').toLowerCase() === 'osm';
}
