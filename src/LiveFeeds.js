// Live planetary feeds shared by the observatory and Palantír mode. Every feed
// reports its own state; nothing substitutes invented readings when one fails.
const json = (url, ms = 20000) => fetch(url, { signal: AbortSignal.timeout(ms) }).then(r => { if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`); return r.json(); });

export async function loadAurora(aurora) {
  const [ovation, kp] = await Promise.allSettled([
    json('https://services.swpc.noaa.gov/json/ovation_aurora_latest.json', 30000),
    json('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json'),
  ]);
  const out = { ovation: null, kp: null };
  if (kp.status === 'fulfilled') {
    // Current format: [{time_tag, Kp, ...}]; the older format was a header row + arrays.
    const rows = kp.value.map(r => Array.isArray(r) ? { time_tag: r[0], Kp: +r[1] } : r).filter(r => Number.isFinite(+r.Kp));
    const last = rows[rows.length - 1];
    if (last) { out.kp = { value: +last.Kp, time: last.time_tag, series: rows.slice(-16).map(r => +r.Kp) }; aurora.setKp(out.kp.value); }
  }
  if (ovation.status === 'fulfilled' && Array.isArray(ovation.value.coordinates)) {
    const o = ovation.value; out.ovation = { observed: o['Observation Time'], forecast: o['Forecast Time'] };
    aurora.setOvation(o.coordinates, out.ovation);
    // Peak probability in each hemisphere, for the readout.
    let north = 0, south = 0; for (const [, lat, v] of o.coordinates) { if (lat > 0) north = Math.max(north, v); else south = Math.max(south, v); }
    Object.assign(out.ovation, { north, south });
  }
  if (!out.ovation && !out.kp) throw new Error('NOAA SWPC unavailable');
  return out;
}

export async function loadQuakes() {
  const d = await json('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
  return d.features.map(f => ({ id: f.id, mag: f.properties.mag, place: f.properties.place, time: f.properties.time, url: f.properties.url, tsunami: f.properties.tsunami, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], depth: f.geometry.coordinates[2] })).filter(q => Number.isFinite(q.mag));
}

export async function loadEvents() {
  const d = await json('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=20');
  return d.events.map(e => { const g = e.geometry[e.geometry.length - 1]; const c = g.type === 'Point' ? g.coordinates : g.coordinates?.[0]?.[0]; return c && { id: e.id, title: e.title, cat: e.categories[0]?.title || 'Event', catId: e.categories[0]?.id, time: Date.parse(g.date), lon: c[0], lat: c[1], url: e.sources?.[0]?.url || e.link }; }).filter(Boolean);
}

// Global surface wind on a 10° grid from Open-Meteo. The API counts each
// coordinate as a call (600/min free tier), so 540 points are fetched in a few
// batched requests and cached for an hour. Returns u/v components in m/s.
export async function loadWind() {
  const KEY = 'shoggoth-wind-v1';
  try { const c = JSON.parse(localStorage.getItem(KEY)); if (c && Date.now() - c.fetched < 3600e3) return { ...c, u: Float32Array.from(c.u), v: Float32Array.from(c.v), temp: Float32Array.from(c.temp) }; } catch { /* storage unavailable */ }
  const step = 10, lats = [], lons = [];
  for (let lat = -70; lat <= 70; lat += step) lats.push(lat);
  for (let lon = -180; lon < 180; lon += step) lons.push(lon);
  const pts = lats.flatMap(lat => lons.map(lon => [lat, lon]));
  const chunks = []; for (let i = 0; i < pts.length; i += 180) chunks.push(pts.slice(i, i + 180));
  const results = await Promise.all(chunks.map(c => json(`https://api.open-meteo.com/v1/forecast?latitude=${c.map(p => p[0]).join(',')}&longitude=${c.map(p => p[1]).join(',')}&current=wind_speed_10m,wind_direction_10m,temperature_2m&wind_speed_unit=ms`, 30000)));
  const flat = results.flatMap(r => Array.isArray(r) ? r : [r]);
  const u = new Float32Array(pts.length), v = new Float32Array(pts.length), temp = new Float32Array(pts.length);
  flat.forEach((r, i) => { const s = r.current?.wind_speed_10m ?? 0, dir = (r.current?.wind_direction_10m ?? 0) * Math.PI / 180; u[i] = -s * Math.sin(dir); v[i] = -s * Math.cos(dir); temp[i] = r.current?.temperature_2m ?? NaN; });
  const out = { lats, lons, u, v, temp, step, time: flat[0]?.current?.time, fetched: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify({ ...out, u: [...u], v: [...v], temp: [...temp] })); } catch { /* quota */ }
  return out;
}
