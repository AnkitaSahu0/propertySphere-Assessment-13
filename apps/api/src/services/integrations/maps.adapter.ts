export interface GeocodeResult {
  latitude: number;
  longitude: number;
  provider: string;
  approximate: boolean;
}

const CITY_ANCHORS: Record<string, { lat: number; lon: number }> = {
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  bangalore: { lat: 12.9716, lon: 77.5946 },
  mumbai: { lat: 19.076, lon: 72.8777 },
  pune: { lat: 18.5204, lon: 73.8567 },
  hyderabad: { lat: 17.385, lon: 78.4867 },
  gurugram: { lat: 28.4595, lon: 77.0266 },
  delhi: { lat: 28.6139, lon: 77.209 },
};

export async function geocodeAddress(address: string, city: string): Promise<GeocodeResult> {
  const key = city.trim().toLowerCase();
  const anchor = CITY_ANCHORS[key] || { lat: 12.9716, lon: 77.5946 };

  // Deterministic small offset from address string so repeated calls are consistent without external dependency
  let hash = 0;
  for (let i = 0; i < address.length; i++) {
    hash = (hash * 31 + address.charCodeAt(i)) % 10000;
  }
  const latOffset = ((hash % 100) - 50) * 0.0004;
  const lonOffset = ((Math.floor(hash / 100) % 100) - 50) * 0.0004;

  return {
    latitude: Number((anchor.lat + latOffset).toFixed(6)),
    longitude: Number((anchor.lon + lonOffset).toFixed(6)),
    provider: 'maps_sandbox',
    approximate: true,
  };
}
