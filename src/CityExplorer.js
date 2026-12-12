import * as maplibre from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
maplibre.setWorkerUrl(mapWorkerUrl);
maplibre.setWorkerCount(2);
import { DESTINATIONS, escapeHTML as esc, fetchJSON, searchLocations, weatherName, formatNumber, distanceKm } from './locationData.js';

// Fallback Esri World Imagery Wayback releases (2014 → recent) if the live config index is unreachable.
const FALLBACK_WAYBACK = [
  { id: '10', label: '2014-02' },
  { id: '14942', label: '2016-06' },
  { id: '13192', label: '2018-06' },
  { id: '26120', label: '2020-06' },
  { id: '41468', label: '2022-06' },
  { id: '3515', label: '2024-06' },
  { id: 'latest', label: 'LATEST' },
];

function parseKMLToGeoJSON(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  const features = [];
  const parseCoords = str => str.trim().split(/\s+/).map(p => p.split(',').map(Number)).filter(c => c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])).map(c => [c[0], c[1]]);
  for (const pm of doc.querySelectorAll('Placemark')) {
    const name = pm.querySelector('name')?.textContent?.trim() || 'KML Feature';
    const desc = pm.querySelector('description')?.textContent?.trim() || '';
    const pt = pm.querySelector('Point > coordinates');
    const ls = pm.querySelector('LineString > coordinates');
    const pg = pm.querySelector('Polygon outerBoundaryIs LinearRing coordinates, Polygon coordinates');
    if (pt) {
      const c = parseCoords(pt.textContent)[0];
      if (c) features.push({ type: 'Feature', properties: { name, desc }, geometry: { type: 'Point', coordinates: c } });
    } else if (ls) {
      const c = parseCoords(ls.textContent);
      if (c.length > 1) features.push({ type: 'Feature', properties: { name, desc }, geometry: { type: 'LineString', coordinates: c } });
    } else if (pg) {
      const c = parseCoords(pg.textContent);
      if (c.length > 2) features.push({ type: 'Feature', properties: { name, desc }, geometry: { type: 'Polygon', coordinates: [c] } });
    }
  }
  return { type: 'FeatureCollection', features };
}

function collectBounds(geojson) {
  const b = new maplibre.LngLatBounds();
  let count = 0;
  const walk = c => {
    if (!Array.isArray(c)) return;
    if (typeof c[0] === 'number' && typeof c[1] === 'number') { b.extend([c[0], c[1]]); count++; }
    else c.forEach(walk);
  };
  const feats = geojson.type === 'FeatureCollection' ? geojson.features : geojson.type === 'Feature' ? [geojson] : [{ geometry: geojson }];
  for (const f of feats || []) walk(f?.geometry?.coordinates);
  return count ? b : null;
}

export class CityExplorer {
  constructor({ onExit }) {
    this.onExit = onExit;
    this.active = false;
    this.request = 0;
    this.mode = 'hybrid';
    this.terrainOn = true;
    this.markers = [];
    this.measurePoints = [];
    this.waybackReleases = null;
    this.waybackActive = false;
    this.waybackIndex = 0;

    this.root = document.getElementById('surface-view');
    this.root.innerHTML = `<div id="city-map"></div><div class="surface-shade"></div>
      <section class="surface-context"><header class="surface-heading"><div class="eyebrow">SURFACE ENGINE // 3D TERRAIN · SATELLITE · WAYBACK</div><h1 id="city-name">Descending to surface.</h1><p id="city-coordinate"></p></header>
      <aside class="city-intel"><nav class="intel-tabs"><button data-intel="brief" class="selected">BRIEF</button><button data-intel="conditions">CONDITIONS</button><button data-intel="nearby">NEARBY</button></nav>
      <div class="intel-scroll"><section data-intel-panel="brief"><div id="city-summary" class="feed-loading">Assembling location intelligence…</div><div class="urban-verdict" id="city-verdict"></div><div class="source-note">SHOGGOTH AUDIT // SATIRE</div></section>
      <section data-intel-panel="conditions" hidden><div id="city-weather"></div><div id="city-air"></div></section>
      <section data-intel-panel="nearby" hidden><p class="intel-intro">Encyclopedia places within 10 km of the selected coordinates. Select one to fly there and read its history.</p><button id="city-rescan" class="dossier-action">SCAN CURRENT MAP CENTRE ↗</button><div id="city-nearby"></div></section></div></aside>
      </section>
      <div class="city-search-wrap"><form id="city-search-form"><input id="city-search" aria-label="Search cities or coordinates" placeholder="Search any city, mountain, or lat, lon" autocomplete="off"><button aria-label="Search">↗</button></form><div id="city-search-results"></div></div>
      <div class="city-mode-controls">
        <button data-map-mode="hybrid" class="selected">HYBRID 3D</button>
        <button data-map-mode="satellite">SATELLITE 3D</button>
        <button data-map-mode="anatomy">ANATOMY 3D</button>
        <button id="city-terrain" class="selected" aria-pressed="true">⛰ TERRAIN</button>
        <button id="city-wayback" aria-pressed="false">◷ TIME TRAVEL</button>
        <button id="city-flat" aria-pressed="false">2D / 3D</button>
        <button id="city-orbit" aria-pressed="false">↻ ORBIT</button>
        <button id="city-measure" aria-pressed="false">⌁ PROFILE</button>
        <button id="city-import" title="Import GeoJSON or KML (or drag-and-drop onto map)">⊞ IMPORT</button>
        <button id="city-share">COPY LINK ↗</button>
      </div>
      <input id="city-file-input" type="file" accept=".geojson,.json,.kml" hidden>
      <div id="wayback-bar" class="wayback-bar" hidden>
        <div class="wb-head"><span>◷ HISTORICAL SATELLITE · ESRI WAYBACK</span><strong id="wb-date">LATEST</strong><button id="wb-close" aria-label="Close time travel">×</button></div>
        <input id="wb-slider" type="range" min="0" max="6" value="6" step="1" aria-label="Historical satellite imagery year">
        <div class="wb-ticks"><span id="wb-min">2014</span><span>SCRUB A DECADE OF REAL SATELLITE IMAGERY OVER 3D TERRAIN</span><span id="wb-max">LATEST</span></div>
      </div>
      <div id="elevation-panel" class="elevation-panel" hidden>
        <div class="ep-head"><span>⌁ PATH &amp; 3D ELEVATION PROFILE</span><button id="ep-clear">CLEAR ×</button></div>
        <div class="ep-stats" id="ep-stats">Click 2+ points on the terrain to measure distance, climb, and grade.</div>
        <svg id="ep-svg" viewBox="0 0 360 96" preserveAspectRatio="none"></svg>
      </div>
      <div id="city-object" hidden></div><div class="city-map-status" id="city-map-status" role="status">LOADING 3D TERRAIN &amp; SATELLITE IMAGERY…</div>
      <footer class="surface-footer"><div class="destination-strip">${DESTINATIONS.map((d, i) => `<button data-destination="${i}"><span>${String(i + 1).padStart(2, '0')}</span>${d.name}<small>${d.tag}</small></button>`).join('')}</div><div class="surface-help"><span>SCROLL: ZOOM · RIGHT-DRAG / CTRL+DRAG: 3D TILT · DROP GEOJSON/KML ON MAP · CLICK BUILDING: INSPECT</span><button id="city-return">↑ RETURN TO ORBIT</button></div></footer>`;
    this.bind();
  }

  bind() {
    this.root.querySelector('#city-return').onclick = () => this.onExit();
    this.root.querySelectorAll('[data-destination]').forEach(b => b.onclick = () => this.open(DESTINATIONS[+b.dataset.destination]));
    this.root.querySelectorAll('[data-intel]').forEach(b => b.onclick = () => this.tab(b.dataset.intel));
    this.root.querySelectorAll('[data-map-mode]').forEach(b => b.onclick = () => this.setMapMode(b.dataset.mapMode));

    this.root.querySelector('#city-terrain').onclick = e => {
      this.terrainOn = !this.terrainOn;
      e.currentTarget.classList.toggle('selected', this.terrainOn);
      e.currentTarget.setAttribute('aria-pressed', String(this.terrainOn));
      if (this.map && this.ready) {
        this.map.setTerrain(this.terrainOn ? { source: 'aws-terrain', exaggeration: 1.35 } : null);
      }
    };

    this.root.querySelector('#city-wayback').onclick = () => this.toggleWayback();
    this.root.querySelector('#wb-close').onclick = () => this.toggleWayback(false);
    this.root.querySelector('#wb-slider').oninput = e => this.applyWayback(+e.target.value);

    this.root.querySelector('#city-flat').onclick = e => {
      if (!this.map) return;
      const flat = this.map.getPitch() > 10;
      this.map.easeTo({ pitch: flat ? 0 : 66, duration: 800 });
      e.currentTarget.setAttribute('aria-pressed', String(flat));
    };

    this.root.querySelector('#city-orbit').onclick = e => {
      this.orbit = !this.orbit;
      e.currentTarget.classList.toggle('selected', this.orbit);
      e.currentTarget.setAttribute('aria-pressed', String(this.orbit));
    };

    this.root.querySelector('#city-measure').onclick = e => {
      this.measuring = !this.measuring;
      this.measurePoints = [];
      e.currentTarget.classList.toggle('selected', this.measuring);
      e.currentTarget.setAttribute('aria-pressed', String(this.measuring));
      const ep = this.root.querySelector('#elevation-panel');
      ep.hidden = !this.measuring;
      if (!this.measuring) this.clearRuler();
      else {
        this.root.querySelector('#ep-stats').textContent = 'Click 2+ points across terrain or streets to plot distance, climb & elevation profile.';
        this.root.querySelector('#ep-svg').innerHTML = '';
        this.root.querySelector('#city-map-status').textContent = 'ELEVATION PROFILE // CLICK WAYPOINTS ON THE MAP';
      }
    };

    this.root.querySelector('#ep-clear').onclick = () => {
      this.measurePoints = [];
      this.clearRuler();
      this.root.querySelector('#ep-stats').textContent = 'Cleared. Click 2+ points on the map.';
      this.root.querySelector('#ep-svg').innerHTML = '';
    };

    // GeoJSON / KML file import (button + drag-and-drop)
    const fileInput = this.root.querySelector('#city-file-input');
    this.root.querySelector('#city-import').onclick = () => fileInput.click();
    fileInput.onchange = e => { const f = e.target.files?.[0]; if (f) this.importFile(f); fileInput.value = ''; };
    this.root.addEventListener('dragover', e => { e.preventDefault(); });
    this.root.addEventListener('drop', e => {
      e.preventDefault();
      const f = e.dataTransfer?.files?.[0];
      if (f && /\.(geojson|json|kml)$/i.test(f.name)) this.importFile(f);
    });

    this.root.querySelector('#city-share').onclick = async e => {
      if (!this.map) return;
      const button = e.currentTarget;
      const c = this.map.getCenter(), url = new URL(location.href);
      url.hash = `city=${c.lat.toFixed(5)},${c.lng.toFixed(5)},${this.map.getZoom().toFixed(1)}`;
      try { await navigator.clipboard.writeText(url.href); button.textContent = 'LINK COPIED ✓'; }
      catch { button.textContent = 'LINK IN ADDRESS BAR ✓'; history.replaceState(null, '', url); }
      setTimeout(() => { this.root.querySelector('#city-share').textContent = 'COPY LINK ↗'; }, 3000);
    };

    this.root.querySelector('#city-search-form').onsubmit = async e => {
      e.preventDefault();
      const q = this.root.querySelector('#city-search').value.trim(), results = this.root.querySelector('#city-search-results');
      if (q.length < 2) return;
      this.searchAbort?.abort(); this.searchAbort = new AbortController();
      const controller = this.searchAbort; results.textContent = 'Finding places…';
      try {
        const found = await searchLocations(q, controller.signal);
        if (controller.signal.aborted) return;
        results.replaceChildren();
        if (!found.length) results.textContent = 'No places found. Try a city, mountain, or lat, lon.';
        found.forEach(place => {
          const b = document.createElement('button');
          b.textContent = [place.name, place.admin, place.country].filter(Boolean).join(' · ');
          b.onclick = () => { results.replaceChildren(); this.open(place); };
          results.append(b);
        });
      } catch { if (!controller.signal.aborted) results.textContent = 'Search unavailable. Destination shortcuts below still work.'; }
    };

    this.root.querySelector('#city-rescan').onclick = () => { if (this.map) { const c = this.map.getCenter(); this.nearby({ lat: c.lat, lon: c.lng }, this.request); } };
  }

  async toggleWayback(force) {
    const next = force ?? !this.waybackActive;
    this.waybackActive = next;
    const btn = this.root.querySelector('#city-wayback');
    const bar = this.root.querySelector('#wayback-bar');
    btn.classList.toggle('selected', next);
    btn.setAttribute('aria-pressed', String(next));
    bar.hidden = !next;
    if (!next) {
      this.setSatelliteUrl('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}');
      this.root.querySelector('#wb-date').textContent = 'LATEST';
      return;
    }
    if (this.mode === 'anatomy') this.setMapMode('hybrid');
    if (!this.waybackReleases) {
      this.root.querySelector('#wb-date').textContent = 'LOADING ARCHIVE…';
      try {
        const cfg = await fetchJSON('https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json', null, 8000);
        // Sample ~1 release per year (2014 → latest) for a clean, fast scrubber
        const byYear = new Map();
        for (const [id, info] of Object.entries(cfg)) {
          const m = String(info.itemTitle || '').match(/(\d{4}-\d{2}-\d{2})/);
          if (!m) continue;
          const yr = m[1].slice(0, 4);
          if (!byYear.has(yr) || m[1] > byYear.get(yr).date) byYear.set(yr, { id, date: m[1], label: m[1] });
        }
        const sorted = [...byYear.values()].sort((a, b) => a.date.localeCompare(b.date));
        this.waybackReleases = sorted.length >= 3 ? [...sorted, { id: 'latest', label: 'LATEST' }] : FALLBACK_WAYBACK;
      } catch {
        this.waybackReleases = FALLBACK_WAYBACK;
      }
      const slider = this.root.querySelector('#wb-slider');
      slider.min = '0';
      slider.max = String(this.waybackReleases.length - 1);
      slider.value = String(this.waybackReleases.length - 1);
      this.root.querySelector('#wb-min').textContent = this.waybackReleases[0].label.slice(0, 4);
      this.root.querySelector('#wb-max').textContent = 'LATEST';
    }
    this.applyWayback(+this.root.querySelector('#wb-slider').value);
  }

  applyWayback(idx) {
    if (!this.waybackReleases) return;
    const rel = this.waybackReleases[idx] || this.waybackReleases[this.waybackReleases.length - 1];
    this.waybackIndex = idx;
    this.root.querySelector('#wb-date').textContent = rel.label;
    const url = rel.id === 'latest'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${rel.id}/{z}/{y}/{x}`;
    this.setSatelliteUrl(url);
    this.root.querySelector('#city-map-status').textContent = rel.id === 'latest'
      ? 'SATELLITE 3D · CURRENT ESRI WORLD IMAGERY'
      : `HISTORICAL SATELLITE · ESRI WAYBACK ${rel.label}`;
  }

  setSatelliteUrl(url) {
    if (!this.map || !this.ready) return;
    if (this.map.getLayer('satellite-imagery')) this.map.removeLayer('satellite-imagery');
    if (this.map.getSource('satellite')) this.map.removeSource('satellite');
    this.map.addSource('satellite', {
      type: 'raster',
      tiles: [url],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics'
    });
    const first = this.map.getStyle().layers.find(l => l.type !== 'background');
    this.map.addLayer({
      id: 'satellite-imagery',
      type: 'raster',
      source: 'satellite',
      layout: { visibility: this.mode === 'anatomy' ? 'none' : 'visible' },
      paint: { 'raster-saturation': 0.04, 'raster-contrast': 0.05 }
    }, first?.id);
  }

  async importFile(file) {
    if (!this.map || !this.ready) return;
    try {
      const text = await file.text();
      const geojson = /\.kml$/i.test(file.name) ? parseKMLToGeoJSON(text) : JSON.parse(text);
      if (this.map.getSource('user-import')) {
        this.map.getSource('user-import').setData(geojson);
      } else {
        this.map.addSource('user-import', { type: 'geojson', data: geojson });
        this.map.addLayer({ id: 'user-import-fill', type: 'fill', source: 'user-import', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#e8b84b', 'fill-opacity': 0.28 } });
        this.map.addLayer({ id: 'user-import-line', type: 'line', source: 'user-import', paint: { 'line-color': '#ff4d2e', 'line-width': 2.5 } });
        this.map.addLayer({ id: 'user-import-pt', type: 'circle', source: 'user-import', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#e8b84b', 'circle-radius': 6, 'circle-stroke-color': '#0b0b0e', 'circle-stroke-width': 2 } });
      }
      const bounds = collectBounds(geojson);
      if (bounds) this.map.fitBounds(bounds, { padding: 80, maxZoom: 16, pitch: 55, duration: 1400 });
      const n = geojson.features?.length ?? 1;
      this.root.querySelector('#city-map-status').textContent = `IMPORTED ${file.name.toUpperCase()} · ${n} FEATURE${n === 1 ? '' : 'S'} RENDERED ON 3D TERRAIN`;
    } catch (err) {
      this.root.querySelector('#city-map-status').textContent = `IMPORT FAILED (${err.message}) · DROP VALID GEOJSON OR KML`;
    }
  }

  tab(name) {
    this.intelTab = name;
    this.markers.forEach(m => { m.getElement().style.display = name === 'nearby' ? 'block' : 'none'; });
    this.root.querySelectorAll('[data-intel]').forEach(b => b.classList.toggle('selected', b.dataset.intel === name));
    this.root.querySelectorAll('[data-intel-panel]').forEach(p => p.hidden = p.dataset.intelPanel !== name);
  }

  async open(place) {
    this.active = true;
    this.place = { ...place, lat: Math.max(-85, Math.min(85, +place.lat)), lon: ((+place.lon + 180) % 360 + 360) % 360 - 180 };
    place = this.place;
    this.abort?.abort(); this.abort = new AbortController();
    const request = ++this.request;
    this.root.querySelector('#city-name').textContent = place.name || 'Surface scan';
    this.root.querySelector('#city-coordinate').textContent = `${place.country ? place.country + ' / ' : ''}${place.lat.toFixed(4)}° ${place.lon.toFixed(4)}°`;
    this.root.querySelector('#city-summary').textContent = 'Retrieving location history…';
    this.root.querySelector('#city-weather').textContent = 'Retrieving weather model…';
    this.root.querySelector('#city-air').textContent = 'Retrieving atmospheric model…';
    this.root.querySelector('#city-object').hidden = true;
    this.root.querySelector('#city-verdict').textContent = this.verdict(place.name);
    this.tab('brief');
    this.orbit = false;
    this.root.querySelector('#city-orbit').classList.remove('selected');
    this.root.querySelector('#city-orbit').setAttribute('aria-pressed', 'false');
    this.root.querySelectorAll('[data-destination]').forEach(b => b.classList.toggle('selected', DESTINATIONS[+b.dataset.destination].name === place.name));

    const zoom = place.zoom || 15.2;
    if (!this.map) {
      this.map = new maplibre.Map({
        container: 'city-map',
        style: `${import.meta.env.BASE_URL}city-style.json`,
        center: [place.lon, place.lat],
        zoom,
        pitch: 64,
        bearing: -22,
        maxPitch: 82,
        maxZoom: 20,
        minZoom: 2,
        canvasContextAttributes: { antialias: true },
        attributionControl: false,
        maxTileCacheSize: 180
      });
      this.map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), 'top-right');
      this.map.addControl(new maplibre.AttributionControl({ compact: true }), 'bottom-right');
      this.map.addControl(new maplibre.ScaleControl({ unit: 'metric' }), 'bottom-left');
      this.map.on('load', () => {
        this.ready = true;
        this.setMapMode(this.mode);
        this.map.setPadding(this.padding());
        this.bindMap();
        this.root.querySelector('#city-map-status').textContent = 'HYBRID 3D · REAL SATELLITE + AWS 3D TERRAIN + OSM BUILDINGS';
      });
      this.map.on('error', () => { this.root.querySelector('#city-map-status').textContent = 'SOME TILES UNAVAILABLE · CHECK CONNECTION / TRY ANOTHER VIEW'; });
      this.map.on('dragstart', () => { this.orbit = false; this.root.querySelector('#city-orbit').classList.remove('selected'); this.root.querySelector('#city-orbit').setAttribute('aria-pressed', 'false'); });
      const updateCoordinates = () => {
        if (!this.active) return;
        const c = this.map.getCenter();
        const elev = this.elevation(c);
        const altStr = Number.isFinite(elev) ? ` · ELEV ${Math.round(elev).toLocaleString()}\u00a0m` : '';
        this.root.querySelector('#city-coordinate').textContent = `${this.place.country ? this.place.country + ' / ' : ''}${c.lat.toFixed(4)}° ${c.lng.toFixed(4)}° · Z${this.map.getZoom().toFixed(1)}${altStr}`;
      };
      this.map.on('move', updateCoordinates);
      this.map.on('idle', updateCoordinates);
      this.map.on('mousemove', e => {
        if (!this.active || !this.ready || !this.terrainOn) return;
        const elev = this.elevation(e.lngLat);
        if (Number.isFinite(elev)) {
          this.root.querySelector('#city-coordinate').textContent = `${this.place.country ? this.place.country + ' / ' : ''}${e.lngLat.lat.toFixed(4)}° ${e.lngLat.lng.toFixed(4)}° · CURSOR ${Math.round(elev).toLocaleString()}\u00a0m`;
        }
      });
    } else {
      this.map.resize();
      this.map.setPadding(this.padding());
      const current = this.map.getCenter();
      const target = { center: [place.lon, place.lat], zoom, pitch: 64, bearing: -22 };
      // Long flights would request terrain and raster tiles across several
      // continents, delaying the first usable frame at the destination.
      if (distanceKm({ lat:current.lat, lon:current.lng }, place) > 100) this.map.jumpTo(target);
      else this.map.flyTo({ ...target, duration: 1400, essential: false });
    }
    if (['Surface scan', 'Shared location'].includes(place.name)) this.identify(place, request);
    else this.summary(place, request);
    this.conditions(place, request);
    this.nearby(place, request);
    clearTimeout(this.tileTimeout);
    this.tileTimeout = setTimeout(() => {
      if (this.active && !this.ready) this.root.querySelector('#city-map-status').innerHTML = 'MAP CONNECTION DELAYED <button id="city-map-retry">RETRY ↗</button>';
      const b = this.root.querySelector('#city-map-retry');
      if (b) b.onclick = () => { this.map.setStyle(`${import.meta.env.BASE_URL}city-style.json`); };
    }, 15000);
  }

  padding() { return innerWidth > 900 ? { left: 340, right: 60, top: 80, bottom: 110 } : { left: 0, right: 0, top: 90, bottom: 220 }; }

  elevation(point) {
    if (!this.ready || !this.terrainOn || !this.map.isSourceLoaded('aws-terrain')) return null;
    // MapLibre reports rendered elevations, including the visual relief boost.
    const height = this.map.queryTerrainElevation(point);
    return Number.isFinite(height) ? height / (this.map.getTerrain()?.exaggeration || 1) : null;
  }

  bindMap() {
    this.map.on('click', e => {
      if (this.measuring) { this.measure(e.lngLat); return; }
      const features = this.map.queryRenderedFeatures(e.point).filter(f => f.sourceLayer === 'building' || f.sourceLayer === 'poi');
      if (!features.length) { this.root.querySelector('#city-object').hidden = true; return; }
      const f = features[0], p = f.properties, card = this.root.querySelector('#city-object');
      const height = Number(p.render_height), minimum = Number(p.render_min_height);
      const ground = this.elevation(e.lngLat);
      card.hidden = false;
      card.innerHTML = `<button class="object-close" aria-label="Close building inspector">×</button><div class="eyebrow">${f.sourceLayer === 'building' ? '3D BUILDING FOOTPRINT' : 'POINT OF INTEREST'}</div><h3>${esc(p.name_en || p.name || p.class || 'Mapped structure')}</h3><div class="object-grid">${Number.isFinite(height) ? `<div><b>${height} m</b><span>HEIGHT</span></div>` : ''}${Number.isFinite(ground) ? `<div><b>${Math.round(ground)} m</b><span>GROUND ELEV</span></div>` : ''}${Number.isFinite(minimum) && minimum > 0 ? `<div><b>${minimum} m</b><span>BASE</span></div>` : ''}<div><b>${esc(p.subclass || p.class || 'OSM')}</b><span>TYPE</span></div></div><p>OpenStreetMap footprint draped on AWS 3D terrain DEM.</p><a href="https://www.openstreetmap.org/?mlat=${e.lngLat.lat}&mlon=${e.lngLat.lng}#map=19/${e.lngLat.lat}/${e.lngLat.lng}" target="_blank" rel="noopener noreferrer">INSPECT ON OPENSTREETMAP ↗</a>`;
      card.querySelector('.object-close').onclick = () => card.hidden = true;
    });
  }

  setMapMode(mode) {
    this.mode = mode;
    this.root.querySelectorAll('[data-map-mode]').forEach(b => b.classList.toggle('selected', b.dataset.mapMode === mode));
    if (!this.ready) return;
    if (!this.map.getSource('satellite')) {
      this.setSatelliteUrl('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}');
    }
    const isSat = mode === 'satellite';
    const isHybrid = mode === 'hybrid';
    const isAnatomy = mode === 'anatomy';
    for (const l of this.map.getStyle().layers) {
      if (l.id === 'satellite-imagery') {
        this.map.setLayoutProperty(l.id, 'visibility', isAnatomy ? 'none' : 'visible');
      } else if (l.id === 'terrain-hillshade') {
        this.map.setLayoutProperty(l.id, 'visibility', isAnatomy ? 'visible' : 'none');
      } else if (l.id === 'building-3d') {
        this.map.setLayoutProperty(l.id, 'visibility', isSat ? 'none' : 'visible');
        if (!isSat) this.map.setPaintProperty(l.id, 'fill-extrusion-opacity', isHybrid ? 0.52 : 0.92);
      } else if (l.id.startsWith('ruler-') || l.id.startsWith('user-import')) {
        // Keep user overlays visible
      } else if (l.type === 'symbol') {
        this.map.setLayoutProperty(l.id, 'visibility', isSat ? 'none' : 'visible');
      } else if (['fill', 'line', 'raster'].includes(l.type)) {
        this.map.setLayoutProperty(l.id, 'visibility', isAnatomy ? 'visible' : 'none');
      }
    }
    this.root.querySelector('#city-map-status').textContent =
      isHybrid ? 'HYBRID 3D · REAL SATELLITE + AWS 3D TERRAIN + 3D BUILDINGS'
      : isSat ? 'SATELLITE 3D · PURE AERIAL IMAGERY DRAPED OVER 3D DEM TERRAIN'
      : 'ANATOMY 3D · OBSIDIAN & BRASS ARCHITECTURAL VECTOR + 3D TERRAIN';
  }

  clearRuler() {
    if (this.map?.getSource('ruler')) this.map.getSource('ruler').setData({ type: 'FeatureCollection', features: [] });
  }

  measure(coordinate) {
    this.measurePoints.push({ lat: coordinate.lat, lon: coordinate.lng });
    const features = this.measurePoints.map((p, i) => ({
      type: 'Feature',
      properties: { idx: i + 1 },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] }
    }));
    if (this.measurePoints.length >= 2) {
      features.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: this.measurePoints.map(p => [p.lon, p.lat]) }
      });
    }
    const data = { type: 'FeatureCollection', features };
    if (!this.map.getSource('ruler')) {
      this.map.addSource('ruler', { type: 'geojson', data });
      this.map.addLayer({ id: 'ruler-line', type: 'line', source: 'ruler', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#e8b84b', 'line-width': 3, 'line-dasharray': [2, 1] } });
      this.map.addLayer({ id: 'ruler-points', type: 'circle', source: 'ruler', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#ff4d2e', 'circle-radius': 5.5, 'circle-stroke-color': '#0b0b0e', 'circle-stroke-width': 2 } });
    } else {
      this.map.getSource('ruler').setData(data);
    }

    if (this.measurePoints.length < 2) {
      const e0 = this.elevation([coordinate.lng, coordinate.lat]);
      this.root.querySelector('#ep-stats').textContent = `Point 1 set (${Number.isFinite(e0) ? Math.round(e0) + ' m' : '—'}). Click next point to plot 3D elevation profile.`;
      return;
    }

    // Compute multi-segment distance + sample 48 terrain elevation points along the path
    let totalKm = 0;
    const segs = [];
    for (let i = 1; i < this.measurePoints.length; i++) {
      const a = this.measurePoints[i - 1], b = this.measurePoints[i];
      const d = distanceKm(a, b);
      segs.push({ a, b, d, start: totalKm });
      totalKm += d;
    }

    const SAMPLES = 48;
    const elevs = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const target = (i / SAMPLES) * totalKm;
      const seg = segs.find(s => target <= s.start + s.d + 1e-9) || segs[segs.length - 1];
      const f = seg.d > 0 ? Math.min(1, Math.max(0, (target - seg.start) / seg.d)) : 0;
      const lat = seg.a.lat + (seg.b.lat - seg.a.lat) * f;
      const lon = seg.a.lon + (seg.b.lon - seg.a.lon) * f;
      const el = this.elevation([lon, lat]);
      if (el === null) {
        this.root.querySelector('#ep-stats').textContent = 'Elevation unavailable. Enable terrain and wait for the map to load before placing a waypoint.';
        this.root.querySelector('#ep-svg').replaceChildren();
        return;
      }
      elevs.push(el);
    }

    const minE = Math.min(...elevs), maxE = Math.max(...elevs), span = Math.max(10, maxE - minE);
    let gain = 0, maxGrade = 0;
    const stepM = Math.max(1, (totalKm * 1000) / SAMPLES);
    for (let i = 1; i < elevs.length; i++) {
      const dh = elevs[i] - elevs[i - 1];
      if (dh > 0) gain += dh;
      maxGrade = Math.max(maxGrade, Math.abs(dh / stepM) * 100);
    }

    const W = 360, H = 96;
    const pts = elevs.map((e, i) => `${((i / SAMPLES) * W).toFixed(1)},${(H - 10 - ((e - minE) / span) * (H - 22)).toFixed(1)}`);
    const area = `0,${H} ${pts.join(' ')} ${W},${H}`;
    this.root.querySelector('#ep-svg').innerHTML = `<defs><linearGradient id="epg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e8b84b" stop-opacity="0.45"/><stop offset="100%" stop-color="#ff4d2e" stop-opacity="0.04"/></linearGradient></defs><polygon points="${area}" fill="url(#epg)"/><polyline points="${pts.join(' ')}" fill="none" stroke="#e8b84b" stroke-width="2"/>`;
    const distLabel = totalKm >= 1 ? `${totalKm.toFixed(2)} km` : `${Math.round(totalKm * 1000)} m`;
    this.root.querySelector('#ep-stats').innerHTML = `<b>${distLabel}</b> · MIN <b>${Math.round(minE)}m</b> · MAX <b>${Math.round(maxE)}m</b> · CLIMB <b>+${Math.round(gain)}m</b> · MAX GRADE <b>${maxGrade.toFixed(1)}%</b>`;
    this.root.querySelector('#city-map-status').textContent = `PATH ${distLabel} · ${this.measurePoints.length} WAYPOINTS · CLICK TO EXTEND`;
  }

  async identify(place, request) {
    try {
      const data = await fetchJSON(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${place.lat}&lon=${place.lon}&zoom=12`, this.abort.signal);
      if (request !== this.request) return;
      const a = data.address || {};
      const name = a.city || a.town || a.village || a.municipality || a.county || a.state || a.country || 'Open water';
      Object.assign(place, { name, country: a.country });
      this.root.querySelector('#city-name').textContent = name;
      this.summary(place, request);
    } catch { if (request === this.request) this.summary(place, request); }
  }

  async summary(place, request) {
    const summaryRequest = this.summaryRequest = (this.summaryRequest || 0) + 1;
    const box = this.root.querySelector('#city-summary');
    try {
      const name = place.wiki || place.name;
      const data = await fetchJSON(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`, this.abort.signal);
      if (request !== this.request || summaryRequest !== this.summaryRequest) return;
      if (!data.extract) throw Error('No summary');
      let extract = esc(data.extract);
      if (extract.includes('1 Undershaft') && extract.includes('One London')) {
        extract = extract.replace(/One London/g, '1 Undershaft (also dubbed "One London")');
      }
      extract = extract.replace(/after The Shard\)\./g, 'after The Shard.');
      box.innerHTML = `<div class="eyebrow">THE PLACE, BEYOND THE BROCHURE</div>${data.thumbnail?.source?.startsWith('https://') ? `<img class="city-brief-image" src="${esc(data.thumbnail.source)}" alt="${esc(data.title)}">` : ''}<p>${extract}</p>${place.population ? `<div class="source-note">GeoNames population entry: ${formatNumber(place.population)}</div>` : ''}<a class="wiki-link" target="_blank" rel="noopener noreferrer" href="https://en.wikipedia.org/wiki/${encodeURIComponent(name)}">WIKIPEDIA / READ FULL HISTORY ↗</a>`;
    } catch {
      if (request !== this.request || summaryRequest !== this.summaryRequest) return;
      box.innerHTML = `<div class="eyebrow">LOCATION DOSSIER</div><p>${esc(place.name || 'Selected coordinates')} ${place.country ? 'is in ' + esc(place.country) + '.' : ''} Explore 3D terrain and satellite imagery, scrub historical Wayback releases, or plot a live elevation profile.</p><p class="source-note">Encyclopedia summary unavailable for this exact name.</p><a class="wiki-link" href="https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(place.name || '')}" target="_blank" rel="noopener noreferrer">SEARCH WIKIPEDIA ↗</a>`;
    }
  }

  async conditions(place, request) {
    const coords = `latitude=${place.lat.toFixed(4)}&longitude=${place.lon.toFixed(4)}`, signal = this.abort.signal;
    const weather = fetchJSON(`https://api.open-meteo.com/v1/forecast?${coords}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max&forecast_days=3&timezone=auto`, signal);
    const air = fetchJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?${coords}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&timezone=auto`, signal);
    await Promise.allSettled([
      weather.then(data => {
        if (request !== this.request) return;
        const w = data.current, d = data.daily, temp = w.temperature_2m;
        const tempObservation = temp > 35 ? 'Air-conditioning set to Arctic indoors while wondering why the street feels like an oven.' : temp < -10 ? 'Proper cold. Even the local activists are staying inside today.' : 'Pleasant enough that nobody can blame the weather for their mood.';
        this.root.querySelector('#city-weather').innerHTML = `<div class="eyebrow">WEATHER MODEL / ${esc(data.timezone)}</div><div class="weather-hero">${formatNumber(temp, 1)}<span>°C</span><small>${weatherName(w.weather_code)}</small></div><div class="condition-grid"><div><b>${formatNumber(w.apparent_temperature, 1)}°</b><span>FEELS LIKE</span></div><div><b>${formatNumber(w.relative_humidity_2m)}%</b><span>HUMIDITY</span></div><div><b>${formatNumber(w.wind_speed_10m, 1)}</b><span>WIND / KM/H</span></div><div><b>${formatNumber(w.precipitation, 1)}</b><span>PRECIP / MM</span></div></div><p class="source-note">${tempObservation}</p><div class="forecast-days">${d.time.map((day, i) => `<div><span>${new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}</span><strong>${Math.round(d.temperature_2m_max[i])}° <small>${Math.round(d.temperature_2m_min[i])}°</small></strong><span>${formatNumber(d.precipitation_probability_max[i])}% rain</span></div>`).join('')}</div><div class="sunrise-row"><span>↑ ${d.sunrise[0].slice(11, 16)} sunrise</span><span>↓ ${d.sunset[0].slice(11, 16)} sunset</span></div><a class="wiki-link" href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">OPEN-METEO / ${esc(w.time.replace('T', ' '))} LOCAL ↗</a>`;
      }).catch(() => { if (request === this.request) this.root.querySelector('#city-weather').innerHTML = '<p>Weather model unavailable. Select the destination again to retry.</p>'; }),
      air.then(data => {
        if (request !== this.request) return;
        const a = data.current;
        const aqi = a.us_aqi, band = aqi == null ? 'Unavailable' : aqi <= 50 ? 'Good' : aqi <= 100 ? 'Moderate' : aqi <= 150 ? 'Unhealthy for sensitive groups' : aqi <= 200 ? 'Unhealthy' : aqi <= 300 ? 'Very unhealthy' : 'Hazardous';
        const airObservation = aqi > 150 ? 'Chewable air. Local politicians blaming the wind, the neighbours, or a foreign plot.' : aqi > 100 ? 'Smoggy enough to taste, clean enough to keep driving alone in a two-tonne SUV.' : aqi > 50 ? 'Standard urban lung tax.' : 'Clean air today — mostly because the wind blew the exhaust onto a poorer postcode.';
        this.root.querySelector('#city-air').innerHTML = `<div class="eyebrow">ATMOSPHERE / MODEL ESTIMATE</div><div class="aqi-reading"><strong>${formatNumber(aqi)}</strong><span>US AQI<br>${band}</span></div><div class="condition-grid"><div><b>${formatNumber(a.pm2_5, 1)}</b><span>PM₂.₅ / µg/m³</span></div><div><b>${formatNumber(a.pm10, 1)}</b><span>PM₁₀ / µg/m³</span></div><div><b>${formatNumber(a.nitrogen_dioxide, 1)}</b><span>NO₂ / µg/m³</span></div><div><b>${formatNumber(a.ozone, 1)}</b><span>O₃ / µg/m³</span></div></div><p class="source-note">${airObservation}</p><a class="wiki-link" href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noopener noreferrer">CAMS / OPEN-METEO · METHOD & SOURCE ↗</a>`;
      }).catch(() => { if (request === this.request) this.root.querySelector('#city-air').innerHTML = '<p>Air-quality model unavailable for this location.</p>'; })
    ]);
  }

  async nearby(place, request) {
    const box = this.root.querySelector('#city-nearby');
    box.textContent = 'Locating nearby history…';
    const nearbyRequest = this.nearbyRequest = (this.nearbyRequest || 0) + 1;
    try {
      const data = await fetchJSON(`https://en.wikipedia.org/w/api.php?action=query&list=geosearch&gscoord=${place.lat}|${place.lon}&gsradius=10000&gslimit=20&format=json&origin=*`, this.abort.signal);
      if (request !== this.request || nearbyRequest !== this.nearbyRequest) return;
      this.markers.forEach(m => m.remove()); this.markers = []; box.replaceChildren();
      const places = data.query?.geosearch || [];
      if (!places.length) box.textContent = 'No geolocated English Wikipedia articles within 10 km. Pan toward a settlement and scan again.';
      places.forEach((p, i) => {
        const b = document.createElement('button');
        b.className = 'nearby-place';
        b.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span><strong>${esc(p.title)}</strong><small>${p.dist < 1000 ? Math.round(p.dist) + ' m' : (p.dist / 1000).toFixed(1) + ' km'} ↗</small>`;
        const go = () => { this.map.flyTo({ center: [p.lon, p.lat], zoom: 17, pitch: 64, duration: 1500 }); this.summary({ name: p.title }, this.request); this.tab('brief'); };
        b.onclick = go; box.append(b);
        const el = document.createElement('button');
        el.className = 'city-poi-marker'; el.textContent = String(i + 1).padStart(2, '0');
        el.style.display = this.intelTab === 'nearby' ? 'block' : 'none';
        el.title = p.title; el.setAttribute('aria-label', p.title); el.onclick = go;
        this.markers.push(new maplibre.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(this.map));
      });
      const source = document.createElement('a');
      source.className = 'wiki-link'; source.href = 'https://www.mediawiki.org/wiki/API:Geosearch';
      source.target = '_blank'; source.rel = 'noopener noreferrer';
      source.textContent = 'WIKIPEDIA GEOSEARCH / LOCATION INDEX ↗'; box.append(source);
    } catch { if (request === this.request && nearbyRequest === this.nearbyRequest) box.textContent = 'Nearby article service unavailable. Pan and use Scan current map centre to retry.'; }
  }

  verdict(name = '') {
    const line = {
      Manhattan: 'Progressive yard signs on $12 million brownstones, investment bankers explaining why they are the real victims, and 1.6 million people paying $4,500 a month to boast about how tough they are.',
      London: 'Three centuries of imperial looting neatly stored in free museums, surrounded by glass towers built to launder money for the exact regimes the newspapers denounce every Sunday.',
      Tokyo: 'Proof that society can be spotless, punctual, and polite — provided nobody asks about the 70-hour weeks, the fax machines, the cratering birth rate, or the history textbooks.',
      Dubai: 'A tax-free desert showroom where crypto influencers preach "self-reliance" inside air-conditioned malls maintained by migrant workers who aren’t allowed to keep their own passports.',
      Singapore: 'The West’s least favourite experiment: spotless streets, world-class transit, zero gum, and a quiet reminder that plenty of humans will happily trade messy democracy for nice shopping.',
      Paris: 'Haussmann built these boulevards so artillery could clear protesters. Now riot police use tear gas along the same avenues while luxury conglomerates sell €4,000 handbags to visiting oligarchs.',
      'Hong Kong': 'Invented the "coffin cubicle" under British laissez-faire capitalism and kept it under Beijing’s security law. Turns out authoritarianism and property speculation get on like a house on fire.',
      'San Francisco': 'World headquarters of "building a better future for all humanity," where building an apartment block is functionally illegal and stepping over human misery is framed as a compassion deficit in someone else.',
      'Rio de Janeiro': 'Some of the most dramatic granite coastline on Earth — divided cleanly into luxury oceanfront penthouses and cliffside favelas watching each other through binoculars.',
      Matterhorn: '4,478 metres of alpine granite that has zero opinion on your culture war, charges no entry fee, and will calmly kill anyone who treats it like a selfie backdrop.',
      'Grand Canyon': 'Six million years of river erosion exposing two billion years of rock. Makes every human border dispute look like an argument over a sandcastle at high tide.'
    };
    return line[name] || 'Every skyline is the same deal: grand ideals carved on the courthouse, and quiet compromises made behind the zoning board.';
  }

  update(delta) { if (this.active && this.map && this.orbit && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.map.setBearing(this.map.getBearing() + delta * 4); }
  resize() { if (this.map) { this.map.resize(); this.map.setPadding(this.padding()); } }
  close() { this.active = false; this.orbit = false; this.abort?.abort(); this.searchAbort?.abort(); clearTimeout(this.tileTimeout); this.map?.stop(); }
}
