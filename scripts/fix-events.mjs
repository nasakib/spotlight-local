import fs from 'fs';
import path from 'path';

const file = path.join(process.cwd(), 'src/services/server/social/events.ts');
let content = fs.readFileSync(file, 'utf8');

const oldFuncRegex = /export async function getPublicEvents\(lat\?: number, lng\?: number\): Promise<TribeEvent\[\]> \{[\s\S]*?(?=export async function getFeaturedEvents)/;

const newFunc = `export async function getPublicEvents(lat?: number, lng?: number): Promise<TribeEvent[]> {
  const apiKey = process.env.TICKETMASTER_API_KEY;
  const nowMs = Date.now();
  const threeWeeksMs = 21 * 24 * 60 * 60 * 1000;
  const externalEvents: TribeEvent[] = [];

  // Strict standalone instances: Do not fetch global events. We strictly require local coordinates.
  if (lat === undefined || lng === undefined) {
      return [];
  }

  // ── 1. Try Ticketmaster API first ──
  if (apiKey && apiKey !== 'YOUR_TICKETMASTER_API_KEY') {
    try {
      const now = new Date().toISOString().split('.')[0] + 'Z';
      const threeWeeksFromNow = new Date(nowMs + threeWeeksMs).toISOString().split('.')[0] + 'Z';
      
      // Explicitly enforce latlong and radius to strictly populate the specific locality
      let url = \`https://app.ticketmaster.com/discovery/v2/events.json?apikey=\${apiKey}&size=21&sort=date,asc&startDateTime=\${now}&endDateTime=\${threeWeeksFromNow}\`;
      url += \`&latlong=\${lat},\${lng}&radius=30&unit=miles\`;

      // We remove the next revalidate cache so each locality request is fresh and isolated
      const response = await fetch(url, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();
        if (data._embedded && data._embedded.events && data._embedded.events.length > 0) {
          interface TicketmasterEvent {
            id: string;
            name: string;
            info?: string;
            description?: string;
            url?: string;
            images?: Array<{ url: string; ratio: string; width: number }>;
            classifications?: Array<{ segment?: { name?: string } }>;
            dates?: { start?: { dateTime?: string; localDate?: string } };
            _embedded?: { venues?: Array<{ name?: string; city?: { name?: string }; state?: { stateCode?: string } }> };
          }
          const tmEvents: TribeEvent[] = data._embedded.events.map((event: TicketmasterEvent) => {
            const venue = event._embedded?.venues?.[0]?.name || 'TBA';
            const city = event._embedded?.venues?.[0]?.city?.name || '';
            const state = event._embedded?.venues?.[0]?.state?.stateCode || '';
            const location = [city, state].filter(Boolean).join(', ');
            
            let imageUrl = undefined;
            if (event.images && event.images.length > 0) {
              const image = event.images.find((img: any) => img.ratio === '16_9' && img.width > 600) || event.images[0];
              imageUrl = image.url;
            }
            
            const dateStr = event.dates?.start?.dateTime 
              ? new Date(event.dates.start.dateTime).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
              : (event.dates?.start?.localDate || 'TBA');

            return {
              id: event.id,
              title: event.name,
              description: event.info || event.description || event.name,
              category: event.classifications?.[0]?.segment?.name || 'Event',
              date: dateStr,
              venue: venue,
              location: location,
              imageUrl: imageUrl,
              externalUrl: event.url,
              isFeatured: false,
              createdAt: new Date().toISOString(),
            };
          });

          externalEvents.push(...tmEvents);
        }
      } else {
        console.error('[Events] Ticketmaster API error:', response.status, await response.text());
      }
    } catch (error) {
      console.error('[Events] Error fetching from Ticketmaster:', error);
    }
  }

  // ── 2. Return strictly localized events without global mock fallback ──
  // We remove the fallback to \`seedMockPublicEvents\` which was inserting fake events globally
  // and causing instances to cross-pollinate. If Ticketmaster is empty or no API key is provided,
  // we return an empty array to maintain strict standalone behavior.

  return dedupeTribeEvents(externalEvents);
}

`;

content = content.replace(oldFuncRegex, newFunc);
fs.writeFileSync(file, content, 'utf8');
console.log('Done replacing getPublicEvents.');
