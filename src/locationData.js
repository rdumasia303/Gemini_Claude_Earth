export const DESTINATIONS = [
  { name: 'Manhattan', country: 'United States', lat: 40.7074, lon: -74.0104, zoom: 15.3, tag: '$12M BROWNSTONES WITH PROTEST SIGNS', wiki: 'Manhattan' },
  { name: 'London', country: 'United Kingdom', lat: 51.5145, lon: -0.0804, zoom: 16, tag: 'STOLEN ART & KLEPTOCRAT CONCIERGE', wiki: 'London' },
  { name: 'Tokyo', country: 'Japan', lat: 35.6812, lon: 139.7671, zoom: 15.7, tag: 'SPOTLESS TRAINS / 70-HOUR WEEKS', wiki: 'Tokyo' },
  { name: 'Dubai', country: 'United Arab Emirates', lat: 25.1972, lon: 55.2744, zoom: 15.4, tag: 'INFLUENCER TAX HAVEN / PASSPORTS HELD', wiki: 'Dubai' },
  { name: 'Hong Kong', country: 'China', lat: 22.2801, lon: 114.1587, zoom: 15.4, tag: 'VERTICAL CLIFFS MEET SECURITY LAW', wiki: 'Hong_Kong' },
  { name: 'San Francisco', country: 'United States', lat: 37.7897, lon: -122.4005, zoom: 15.5, tag: 'SAVING HUMANITY / BANNING APARTMENTS', wiki: 'San_Francisco' },
  { name: 'Rio de Janeiro', country: 'Brazil', lat: -22.9519, lon: -43.2105, zoom: 14.3, tag: 'PENTHOUSES ABOVE GRANITE & FAVELAS', wiki: 'Rio_de_Janeiro' },
  { name: 'Matterhorn', country: 'Switzerland / Italy', lat: 45.9763, lon: 7.6586, zoom: 13.6, tag: '4,478M ROCK · ZERO HYPOCRISY', wiki: 'Matterhorn' },
  { name: 'Grand Canyon', country: 'United States', lat: 36.0998, lon: -112.1125, zoom: 13.4, tag: 'SIX MILLION YEARS OF GEOLOGICAL HONESTY', wiki: 'Grand_Canyon' },
  { name: 'Singapore', country: 'Singapore', lat: 1.2834, lon: 103.8515, zoom: 15.8, tag: 'NO CHEWING GUM / SPOTLESS AUTOCRACY', wiki: 'Singapore' },
  { name: 'Paris', country: 'France', lat: 48.8584, lon: 2.2945, zoom: 15.6, tag: 'RIOTS BY DAY / €4,000 HANDBAGS BY NIGHT', wiki: 'Paris' },
];
export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
}
export async function fetchJSON(url, signal, timeout = 12000) {
  const deadline = AbortSignal.timeout(timeout);
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
  if (!response.ok) throw new Error(`Service returned ${response.status}`);
  return response.json();
}
export async function searchLocations(query, signal) {
  const coord = query.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (coord) {
    const lat = +coord[1], lon = +coord[2];
    if (Math.abs(lat) <= 85 && Math.abs(lon) <= 180) return [{ name: `${lat.toFixed(3)}°, ${lon.toFixed(3)}°`, lat, lon }];
    return [];
  }
  const local = DESTINATIONS.filter(p => p.name.toLowerCase().includes(query.toLowerCase()));
  try {
    const data = await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`, signal, 8000);
    const remote = (data.results || []).map(p => ({ name:p.name, country:p.country, lat:p.latitude, lon:p.longitude, population:p.population, timezone:p.timezone, admin:p.admin1 }));
    return [...local, ...remote.filter(p => !local.some(l => l.name === p.name && l.country === p.country))].slice(0, 7);
  } catch (error) { if (local.length && !signal?.aborted) return local; throw error; }
}
export function weatherName(code) {
  if (!Number.isFinite(code)) return 'Conditions unavailable';
  if (code === 0) return 'Clear skies';
  if (code <= 3) return ['','Mostly clear','Partly cloudy','Overcast'][code];
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow showers';
  return code >= 95 ? 'Thunderstorm' : 'Conditions unavailable';
}
export const formatNumber = (n, digits=0) => Number.isFinite(n) ? n.toLocaleString(undefined, {maximumFractionDigits:digits}) : '—';
export function distanceKm(a, b) {
  const r=Math.PI/180, dlat=(b.lat-a.lat)*r, dlon=(b.lon-a.lon)*r;
  return 6371*2*Math.asin(Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dlon/2)**2));
}
