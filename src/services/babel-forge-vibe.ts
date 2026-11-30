export interface VibeZone {
  id: string;
  latitude: number;
  longitude: number;
  radiusMeters: number; // For visualization
  vibe: string;
  energyLevel: number; // 0-100 scale
  activeWearablesCount: number;
}

export const VIBE_OPTIONS = [
  'Lively and Energized',
  'Chill and Relaxed',
  'Electric and Buzzing',
  'Focused and Productive',
  'Warm and Welcoming',
  'Creative and Inspired'
];

/**
 * Simulates fetching clustered geospatial wearable data from the BabelForge SDK.
 * In a real scenario, this would query a backend service that aggregates heart rate, 
 * movement, and other anonymized biometric data into localized "vibes".
 */
export async function getLiveVibeZones(centerLat: number, centerLng: number): Promise<VibeZone[]> {
  // Simulate network delay
  await new Promise(resolve => setTimeout(resolve, 600));

  const zones: VibeZone[] = [];
  
  // Generate 3 to 6 distinct vibe zones around the user's location
  // using a seeded random approach for stable-ish results per session, 
  // but Math.random() is fine for this mock.
  const numZones = Math.floor(Math.random() * 4) + 3;
  
  for (let i = 0; i < numZones; i++) {
    // Random offset within roughly ~2-3 miles (~0.04 degrees)
    const latOffset = (Math.random() - 0.5) * 0.08;
    const lngOffset = (Math.random() - 0.5) * 0.08;
    
    // Determine vibe and corresponding energy level roughly
    const vibeIndex = Math.floor(Math.random() * VIBE_OPTIONS.length);
    const vibe = VIBE_OPTIONS[vibeIndex];
    
    let baseEnergy = 50;
    if (vibe.includes('Electric') || vibe.includes('Energized')) baseEnergy = 80;
    if (vibe.includes('Chill') || vibe.includes('Relaxed')) baseEnergy = 20;
    if (vibe.includes('Focused') || vibe.includes('Creative')) baseEnergy = 50;
    
    const energyLevel = Math.max(0, Math.min(100, baseEnergy + (Math.random() - 0.5) * 20));
    
    zones.push({
      id: `vibe_zone_${i}_${Date.now()}`,
      latitude: centerLat + latOffset,
      longitude: centerLng + lngOffset,
      radiusMeters: Math.floor(Math.random() * 800) + 400, // 400m to 1.2km radius
      vibe,
      energyLevel: Math.floor(energyLevel),
      activeWearablesCount: Math.floor(Math.random() * 800) + 50
    });
  }
  
  return zones;
}
