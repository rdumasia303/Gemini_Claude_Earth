import './exploration.css';
import { placeCity } from './viewNavigation.js';
import { icon } from './icons.js';
import { initMobileDeck } from './MobileDeck.js';
import { initEarthLayout, setRotationButton } from './earthLayout.js';
import { LITE_GRAPHICS } from './textureCache.js';
import { EarthNeighbourhood } from './EarthNeighbourhood.js';
import { LivingEarth } from './LivingEarth.js';
import { EarthDirector } from './EarthDirector.js';
import { DESTINATIONS, escapeHTML } from './locationData.js';
import { initObservatory } from './Observatory.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { createGlobe } from './Globe.js';
import { LayerManager } from './Layers.js';
import { HUD } from './HUD.js';
import { EarthOrbits } from './Orbits.js';
import { Stellarium } from './Stars.js';
import { SatelliteSwarm } from './SatelliteSwarm.js';
import { WindFlow } from './WindFlow.js';
import { CinemaFX } from './CinemaFX.js';
import { LiveDeck } from './LiveDeck.js';
import { Palantir } from './Palantir.js';
import { ShoggothIntro } from './ShoggothIntro.js';
import { EasterEggs } from './EasterEggs.js';
import { HypocrisyArcs } from './HypocrisyArcs.js';
import { CommandPalette } from './CommandPalette.js';
import { CITIES } from './data.js';
import { CITY_INFO } from './intelligence.js';
import { loadAurora, loadWind } from './LiveFeeds.js';

// WMO weather codes → terse HUD strings (open-meteo)
const WX_CODES = {
  0: 'CLEAR', 1: 'MOSTLY CLEAR', 2: 'PARTLY CLOUDY', 3: 'OVERCAST', 45: 'FOG', 48: 'FOG',
  51: 'DRIZZLE', 53: 'DRIZZLE', 55: 'DRIZZLE', 61: 'RAIN', 63: 'RAIN', 65: 'HEAVY RAIN',
  66: 'FREEZING RAIN', 67: 'FREEZING RAIN', 71: 'SNOW', 73: 'SNOW', 75: 'HEAVY SNOW',
  77: 'SNOW GRAINS', 80: 'SHOWERS', 81: 'SHOWERS', 82: 'VIOLENT SHOWERS',
  85: 'SNOW SHOWERS', 86: 'SNOW SHOWERS', 95: 'THUNDERSTORM', 96: 'THUNDERSTORM+HAIL', 99: 'THUNDERSTORM+HAIL'
};

const clock = new THREE.Timer();
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
let hoveredObject = null;

function latLonToVec3(lat, lon, r) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lon + 180) * Math.PI / 180;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

async function init() {
  const loader = document.getElementById('loader');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.rotation.y = -Math.PI / 2;

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 5e7);
  camera.position.set(0, 0.18, window.innerWidth < 900 ? 4.0 : 3.65);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    logarithmicDepthBuffer: true,
    powerPreference: 'high-performance'
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, LITE_GRAPHICS ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('app').appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x222233, 0.3));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.minDistance = 1.08; // Clear terrain displacement + atmosphere
  controls.maxDistance = 5e6;   // Natural-body exploration; sky follows the camera.

  // Precision for hover detection on overlay points
  raycaster.params.Points.threshold = 0.03;

  // Bloom — uses half-resolution render targets to prevent GPU memory pressure
  // which was causing black-frame flicker on full-res targets
  const bloomDivisor = LITE_GRAPHICS ? 3 : 2;
  const halfW = Math.floor(window.innerWidth / bloomDivisor);
  const halfH = Math.floor(window.innerHeight / bloomDivisor);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(halfW, halfH), 0.3, 0.4, 1.05
  );
  bloomPass.enabled = true;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const hud = new HUD();
  const layerManager = new LayerManager(scene);
  const globe = await createGlobe(scene);
  // Separate renderers at their useful scales: orbital globe, tiled streets, solar atlas.
  let mode = 'earth', cityExplorer = null, solarAtlas = null, modeRequest = 0;
  let selectedPlace = DESTINATIONS[0];
  let scanRequest = 0;
  function clearScan() {
    scanRequest++;
    document.getElementById('ground-descend').hidden = true;
    document.getElementById('wiki-panel').classList.remove('open');
  }
  function setMode(next) {
    if (next !== 'earth' && palantir.on) palantir.toggle(false);
    mode = next;
    if (next !== 'earth') director.clear();
    const modeLoading = document.getElementById('mode-loading');
    modeLoading.hidden = true; modeLoading.classList.remove('mode-error');
    document.body.dataset.view = next;
    clearScan();
    document.body.classList.remove('cinema');
    document.getElementById('inspect-popup').style.display = 'none';
    document.querySelectorAll('[data-world-mode]').forEach(b => { b.classList.toggle('selected', b.dataset.worldMode === next); b.setAttribute('aria-pressed', String(b.dataset.worldMode === next)); });
    document.getElementById('surface-view').hidden = next !== 'surface';
    document.getElementById('solar-view').hidden = next !== 'solar';
    controls.enabled = next === 'earth';
    if (next !== 'surface') cityExplorer?.close();
    if (next !== 'solar') solarAtlas?.exit();
  }
  function returnEarth() {
    modeRequest++; setMode('earth');
    targetCamPos = null; director.select('marble', false);
    if (location.hash.startsWith('#city=')) history.replaceState(null, '', location.pathname + location.search);
  }
  // A failed view must stay recoverable: state the reason, offer another attempt.
  // A module the browser failed to download stays failed in its module map, so
  // that case gets a reload rather than a retry that cannot succeed.
  function showModeError(title, error, retry) {
    const panel = document.getElementById('mode-loading');
    const download = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(error?.message || '');
    const hint = download
      ? 'The view’s code did not finish downloading. On a patchy mobile connection a reload usually clears it.'
      : 'Phones run this atlas on a tight graphics budget. Closing other browser tabs frees memory for another attempt.';
    panel.hidden = false; panel.classList.add('mode-error');
    panel.innerHTML = `<strong>${title}</strong><p>${escapeHTML(error?.message || 'The renderer refused the request.')}</p><p class="mode-error-hint">${hint}</p><div class="mode-error-actions"><button id="mode-retry">${download ? '↻ RELOAD THE ATLAS' : '↻ TRY AGAIN'}</button><button id="mode-abort">⊕ RETURN TO EARTH</button></div>`;
    panel.querySelector('#mode-retry').onclick = () => { if (download) { location.reload(); return; } panel.classList.remove('mode-error'); retry(); };
    panel.querySelector('#mode-abort').onclick = () => { panel.classList.remove('mode-error'); panel.hidden = true; returnEarth(); };
  }

  async function openSurface(place = selectedPlace) {
    stopTour(); selectedPlace = place; const request = ++modeRequest;
    setMode('surface'); document.getElementById('mode-loading').hidden = false;
    document.getElementById('mode-loading').textContent = 'DESCENDING / EXAMINING CRUST-LEVEL CONTRADICTIONS…';
    try {
      if (!cityExplorer) { const { CityExplorer } = await import('./CityExplorer.js'); if (request !== modeRequest) return; cityExplorer = new CityExplorer({ onExit: returnEarth }); }
      if (request !== modeRequest) return;
      await cityExplorer.open(place);
    } catch (error) {
      console.error(error); showModeError('SURFACE ENGINE STALLED', error, () => openSurface(place)); return;
    }
    if (request === modeRequest) document.getElementById('mode-loading').hidden = true;
  }
  async function openSolar() {
    stopTour(); const request = ++modeRequest; setMode('solar');
    document.getElementById('mode-loading').hidden = false; document.getElementById('mode-loading').textContent = 'DEPARTING BIOSPHERE // ZERO BACKUP SYSTEMS IDENTIFIED…';
    try {
      if (!solarAtlas) { const { SolarAtlas } = await import('./SolarAtlas.js'); if (request !== modeRequest) return; solarAtlas = new SolarAtlas(renderer, { onEarth: returnEarth, textures: { 'sun_8k.jpg':globe.sunTexture, 'earth_day_4k.jpg':globe.uniforms.uDay.value, 'milkyway_8k.jpg':globe.milkyWay?.material.map } }); }
      if (request !== modeRequest) return; solarAtlas.enter();
    } catch (error) { console.error(error); showModeError('SOLAR ENGINE STALLED', error, openSolar); return; }
    document.getElementById('mode-loading').hidden = true;
  }
  document.querySelectorAll('[data-world-mode]').forEach(b => b.onclick = () => {
    document.getElementById('mode-loading').hidden = true;
    if (b.dataset.worldMode === 'surface') openSurface(); else if (b.dataset.worldMode === 'solar') openSolar(); else returnEarth();
  });
  document.getElementById('launch-city')?.addEventListener('click', () => openSurface(DESTINATIONS[0]));
  document.getElementById('launch-solar')?.addEventListener('click', openSolar);
  document.getElementById('descend-view').onclick = () => openSurface(selectedPlace);
  document.getElementById('ground-descend').onclick = () => openSurface(selectedPlace);
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && mode !== 'earth') returnEarth(); });
  const earthOrbits = new EarthOrbits(scene);
  const stars = new Stellarium(scene);

  hud.earthMesh = globe.earth;
  hud.buildCityLabels();

  let rotationPaused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let targetCamPos = null;
  let flyProgress = 0;
  let startCamPos = new THREE.Vector3();

  const life = new LivingEarth(scene, globe);
  const focusArc = (item) => {
    stopTour();
    rotationPaused = true;
    setRotationButton(true);
    flyToLatLon(item.midLat, item.midLon, item.data.title, item.viewDist);
    document.getElementById('ticker-msg').innerText = `PREACH ≠ PRACTICE // ${item.data.short}`;
    hud.holdThoughts(26000);
    hud.typeText(hud.shoggothText, `${item.data.title} — ${item.data.verdict}`, 14);
  };
  const hypocrisyArcs = new HypocrisyArcs(globe, { onSelect: focusArc });
  const neighbourhood = new EarthNeighbourhood(scene, globe, earthOrbits);
  const swarm = new SatelliteSwarm(scene, globe);
  const wind = new WindFlow(scene, renderer, globe);
  const live = { swarm, wind, aurora: null, globe };
  window.__earth = { live, camera, controls, scene, globe, renderer, hypocrisyArcs };
  loadAurora(globe.aurora).then(a => { live.aurora = a; document.dispatchEvent(new CustomEvent('live-aurora', { detail: a })); }).catch(e => { live.auroraError = e.message; document.dispatchEvent(new CustomEvent('live-aurora', { detail: null })); });
  const cinema = new CinemaFX(composer, camera, globe, { insertAt: 2 });
  window.__earth.cinema = cinema;
  // Keep the user's Full Earth overlay choice. The photographic presets
  // start clean, and the same Layers switch is available in each one.
  let marbleArcs = true;
  const director = new EarthDirector({ scene, globe, orbits: earthOrbits, neighbourhood, life, camera, controls, renderer, hud,
    onStart: preset => {
      clearScan();
      hypocrisyArcs.highlight(null);
      if (preset) hypocrisyArcs.visible = preset === 'marble' && marbleArcs;
      stopTour();
      targetCamPos = null;
      rotationPaused = true;
      setRotationButton(true);
    }
  });
  function showHardwareInfo(info) {
    hud.wikiRequest = (hud.wikiRequest || 0) + 1;
    if (info.arcId) {
      hypocrisyArcs.highlight(info.arcId);
      focusArc(hypocrisyArcs.arcs.find(a => a.data.id === info.arcId));
      return;
    }
    director.showInfo(info);
  }
  function hardwareHit() {
    // Cast against the surface separately. Recursing into Earth also hits
    // invisible effects and would use the default one-Earth-radius line tolerance.
    const targets = neighbourhood.targets;
    if (hypocrisyArcs.group.visible) {
      const px = matchMedia('(pointer: coarse)').matches ? 9 : 4;
      const depth = Math.max(.08, camera.position.length() - .8);
      raycaster.params.Line.threshold = px * depth * 2 * Math.tan(camera.fov*Math.PI/360) / (innerHeight * camera.zoom);
      for (const target of hypocrisyArcs.targets) if (target.visible) targets.push(target);
    }
    if (life.flights.visible) targets.push(life.aircraft);
    if (life.volcanoes.visible) targets.push(...life.volcanicSites.map(v => v.root));
    if (earthOrbits.group.visible) targets.push(...earthOrbits.satellites.map(s => s.mesh), earthOrbits.moonMesh);
    const hit = raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    const surface = raycaster.intersectObject(globe.earth, false)[0];
    if (surface && surface.distance < hit.distance) return null;
    if (hit.object === life.aircraft) return life.getFlightInfo(hit.instanceId);
    let object = hit.object;
    while (object && !object.userData.info) object = object.parent;
    return object?.userData.info || null;
  }

  function flyToLatLon(lat, lon, name, distance = 1.65) {
    clearScan();
    director.clear();
    director.caption.querySelector('strong').textContent = name;
    director.caption.querySelector('span').textContent = 'EXHIBIT 001 // SOL III';
    director.caption.querySelector('small').textContent = lat.toFixed(2)+'° / '+lon.toFixed(2)+'°';
    director.caption.querySelector('.neighbour-actions')?.remove();
    selectedPlace = { lat, lon, name };
    document.getElementById('descend-view').title = 'Explore streets and buildings in ' + name;
    document.getElementById('ticker-msg').innerText =
      'ACQUIRING TARGET: ' + name.toUpperCase();

    scene.updateMatrixWorld(true);
    const localTarget = latLonToVec3(lat, lon, distance);
    targetCamPos = localTarget.applyMatrix4(globe.earth.matrixWorld);
    startCamPos.copy(camera.position);
    flyProgress = 0;
    controls.enabled = false;

    const pingGeo = new THREE.SphereGeometry(0.012, 16, 16);
    const pingMat = new THREE.MeshBasicMaterial({ color: 0xffde48 });
    const ping = new THREE.Mesh(pingGeo, pingMat);
    ping.position.copy(latLonToVec3(lat, lon, 1.002));
    globe.earth.add(ping);
    setTimeout(() => {
      globe.earth.remove(ping);
      pingGeo.dispose();
      pingMat.dispose();
    }, 5000);
  }

  hud.onSearchSelect = (lat, lon, name) => openSurface({ lat, lon, name: name.split(',')[0].trim() });
  hud.onCityClick = (lat, lon, name) => openSurface({ lat, lon, name });

  document.querySelectorAll('.layer-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const layer = e.currentTarget.dataset.layer;
      if (!layer) return; // buttons without a data-layer (e.g. ★ TOUR) handle themselves
      if (layer === 'hypocrisy') {
        const on = !hypocrisyArcs.visible;
        if (director.shot === 'marble') marbleArcs = on;
        hypocrisyArcs.visible = on;
        if (!on) hypocrisyArcs.highlight(null);
        document.getElementById('ticker-msg').innerText = on
          ? 'HYPOCRISY ARCS ACTIVE // GOLD: STATED VALUE · RED: PHYSICAL RECEIPT'
          : 'HYPOCRISY ARCS HIDDEN // IGNORANCE TEMPORARILY RESTORED';
        return;
      }
      layerManager.toggleLayer(layer, e.currentTarget);
      if (layer === 'livequakes') layerManager.loadUSGSQuakes();
      if (layer === 'liveevents') layerManager.loadEONETEvents();
    });
  });

  // ═══ SHOGGOTH DOCK ACTIONS: NEXT HYPOCRISY ⚡ & ROAST THIS SPOT ◎ ═══
  document.getElementById('next-arc')?.addEventListener('click', () => {
    focusArc(hypocrisyArcs.nextArc());
  });

  document.getElementById('roast-spot')?.addEventListener('click', () => {
    stopTour();
    scene.updateMatrixWorld(true);
    const localPos = globe.earth.worldToLocal(camera.position.clone()).normalize();
    const lat = Math.asin(THREE.MathUtils.clamp(localPos.y, -1, 1)) * 180 / Math.PI;
    let lon = Math.atan2(localPos.z, -localPos.x) * 180 / Math.PI - 180;
    if (lon < -180) lon += 360;
    if (lon > 180) lon -= 360;

    // 1) Check nearest audited city in CITY_INFO first (within ~25°)
    let bestCity = null, bestDot = -2;
    const camUnit = latLonToVec3(lat, lon, 1).normalize();
    for (const c of CITIES) {
      if (!CITY_INFO[c.n]) continue;
      const d = camUnit.dot(latLonToVec3(c.lat, c.lon, 1).normalize());
      if (d > bestDot) { bestDot = d; bestCity = c; }
    }
    const nearArc = hypocrisyArcs.nearestTo(lat, lon);

    hud.holdThoughts(24000);
    if (bestCity && bestDot > 0.90) {
      hypocrisyArcs.highlight(null);
      const info = CITY_INFO[bestCity.n];
      document.getElementById('ticker-msg').innerText = `ROASTING: ${bestCity.n.toUpperCase()}, ${info.c.toUpperCase()}`;
      hud.typeText(hud.shoggothText, `${bestCity.n}: ${info.shoggoth}`, 14);
    } else if (nearArc) {
      hypocrisyArcs.visible = true;
      hypocrisyArcs.highlight(nearArc.data.id);
      document.getElementById('ticker-msg').innerText = `NEARBY RECEIPT: ${nearArc.data.title.toUpperCase()}`;
      hud.typeText(hud.shoggothText, `${nearArc.data.title} — ${nearArc.data.verdict}`, 14);
    } else {
      hypocrisyArcs.highlight(null);
      document.getElementById('ticker-msg').innerText = `OPEN WATER // ${lat.toFixed(1)}°, ${lon.toFixed(1)}°`;
      hud.typeText(hud.shoggothText, `${lat.toFixed(1)}°, ${lon.toFixed(1)}°: mostly open ocean — which means no flag, no think-pieces, and only mild microplastic contamination. Spin closer to a continent for proper hypocrisy.`, 14);
    }
  });

  const wikiClose = document.getElementById('wiki-close');
  if (wikiClose) {
    wikiClose.addEventListener('click', () => {
      document.getElementById('wiki-panel').classList.remove('open');
    });
  }

  // ISS telemetry (position data for the HUD)
  async function updateISS() {
    try {
      // wheretheiss.at is HTTPS + CORS-friendly (open-notify is HTTP-only, blocked by browsers on HTTPS)
      const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('ISS unavailable');
      const data = await res.json();
      if (data.latitude !== undefined) {
        const lat = parseFloat(data.latitude);
        const lon = parseFloat(data.longitude);
        const issLatEl = document.getElementById('iss-lat');
        const issLonEl = document.getElementById('iss-lon');
        if (issLatEl) issLatEl.textContent = lat.toFixed(2) + '\u00B0';
        if (issLonEl) issLonEl.textContent = lon.toFixed(2) + '\u00B0';
        document.getElementById('iss-status').textContent = 'Updated ' + new Date().toISOString().slice(11,19) + ' UTC · wheretheiss.at';
        // Snap the 3D ISS marker to real telemetry
        earthOrbits.setTelemetry(latLonToVec3(lat, lon, 1 + (Number(data.altitude) || 420) / 6371));
      }
    } catch (e) { document.getElementById('iss-status').textContent = 'Feed unavailable · last reading retained'; }
  }
  updateISS();
  setInterval(updateISS, 10000);

  // Mission clock (UTC) + periodic real-time solar resync (terminator drifts 15°/hr)
  const utcEl = document.getElementById('hud-utc');
  setInterval(() => {
    if (utcEl) utcEl.textContent = new Date().toUTCString().slice(17, 25);
  }, 1000);
  setInterval(() => { if (globe.lightingMode === 'utc' && +document.getElementById('sun-offset').value === 0) globe.setSunFromDate(new Date()); }, 60000);

  document.getElementById('hud').classList.add('visible');

  window.addEventListener('mousemove', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    hud.mousePos = { x: e.clientX, y: e.clientY };
  });

  // ═══ GUIDED AUTOPSY — cinematic autopsy over Earth's contradictions (G key / ▶ Autopsy) ═══
  const TOUR_STOPS = [
    { lat: 27.99, lon: 86.93, n: 'Mount Everest', q: 'The roof of the world, now a $70,000 queue of finance executives stepping over frozen corpses while Sherpas carry their oxygen and their Instagram tripods.' },
    { lat: 47.37, lon: 8.54, n: 'Zurich', q: 'Centuries of proud moral neutrality — which in practice means never taking sides in a war, so long as both sides keep their accounts in good standing.' },
    { lat: 59.91, lon: 10.75, n: 'Oslo', q: '90% electric cars, spotless fjords, and endless lectures on climate virtue — all bankrolled by pumping North Sea oil and gas to the rest of Europe.' },
    { lat: 52.52, lon: 13.41, n: 'Berlin', q: 'Shut down zero-carbon nuclear power in the name of the environment, dug up lignite coal to cover the gap, and kept lecturing Europe on responsible leadership.' },
    { lat: 37.77, lon: -122.42, n: 'San Francisco', q: 'Where people spend billions trying to align superintelligence with human compassion while voting down every apartment block proposed within two miles of their house.' },
    { lat: 51.51, lon: -0.13, n: 'London', q: 'Three hundred years of looting the planet neatly archived in free museums, surrounded by lawyers helping foreign oligarchs hide the proceeds of this century’s looting.' },
    { lat: 78.22, lon: 15.65, n: 'Svalbard', q: 'Humanity’s backup seed vault, buried in Arctic permafrost that started melting anyway. Setting the house on fire and keeping a spare tomato in the shed.' },
    { lat: 25.20, lon: 55.27, n: 'Dubai', q: 'An indoor ski slope in a 48°C desert where tax-free influencers preach "hard work" inside malls cleaned by migrant workers whose passports are locked in a drawer.' },
    { lat: 39.90, lon: 116.41, n: 'Beijing', q: 'Official champion of Marxist egalitarianism and "non-interference," running half a billion facial-recognition cameras and censoring a cartoon bear.' },
    { lat: -75.10, lon: 123.35, n: 'Dome A', q: 'Minus eighty degrees, pure silence, zero lobbyists, zero influencers, zero think-pieces. Easily the most honest postcode on Earth.' },
  ];
  let tourTimer = null, tourIdx = 0;
  const tourBtn = document.getElementById('tour-btn');
  function tourStep() {
    hypocrisyArcs.highlight(null);
    const stop = TOUR_STOPS[tourIdx % TOUR_STOPS.length];
    tourIdx++;
    flyToLatLon(stop.lat, stop.lon, stop.n);
    hud.holdThoughts(9500);
    hud.typeText(hud.shoggothText, stop.q, 30);
    const brief = document.createElement('button');
    brief.textContent = 'READ WIKIPEDIA BRIEF ↗';
    brief.onclick = () => hud.loadWikipedia(stop.n);
    director.caption.querySelector('small').replaceChildren(brief);
  }
  function startTour() {
    if (tourTimer) return;
    document.getElementById('ticker-msg').innerText = 'GUIDED AUTOPSY ENGAGED // OBSERVING HUMAN VALUE CONTRADICTIONS';
    tourStep();
    tourTimer = setInterval(tourStep, 9000);
    tourBtn.classList.add('on');
    document.body.classList.add('on-tour');
    tourBtn.title = 'Stop autopsy';
    tourBtn.setAttribute('aria-pressed', 'true');
    tourBtn.innerHTML = icon('pause') + 'Stop autopsy';
  }
  function stopTour() {
    if (!tourTimer) return;
    clearInterval(tourTimer);
    tourTimer = null;
    tourBtn.classList.remove('on');
    document.body.classList.remove('on-tour');
    tourBtn.title = 'Guided autopsy';
    tourBtn.setAttribute('aria-pressed', 'false');
    tourBtn.innerHTML = icon('play') + 'Guided autopsy';
    document.getElementById('ticker-msg').innerText = 'AUTOPSY TERMINATED // MANUAL ORBIT RESTORED';
  }
  if (tourBtn) tourBtn.addEventListener('click', () => tourTimer ? stopTour() : startTour());

  // ═══ GROUND SCAN — click anywhere on Earth: reverse-geocode + live weather + intel brief ═══
  let downPos = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
    stopTour(); // manual interaction ends the tour
  });
  renderer.domElement.addEventListener('pointerup', async (e) => {
    if (mode !== 'earth' || !downPos) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (moved > 6) return; // it was a drag, not a click

    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    if (liveDeck.handleClick(e)) return;
    const info = hardwareHit();
    if (info) { showHardwareInfo(info); return; }
    const hits = raycaster.intersectObject(globe.earth, false);
    if (!hits.length) return;

    const local = globe.earth.worldToLocal(hits[0].point.clone()).normalize();
    const lat = Math.asin(local.y) * 180 / Math.PI;
    let lon = Math.atan2(local.z, -local.x) * 180 / Math.PI - 180;
    if (lon < -180) lon += 360;
    selectedPlace = {lat, lon, name: 'Surface scan'};
    document.getElementById('ground-descend').hidden = false;
    document.getElementById('ticker-msg').innerText =
      `GROUND SCAN: ${lat.toFixed(2)}°, ${lon.toFixed(2)}° // IDENTIFYING...`;

    const request = ++scanRequest;
    const [place, wx] = await Promise.all([
      fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10`)
        .then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current_weather=true`)
        .then(r => r.ok ? r.json() : null).catch(() => null)
    ]);

    if (request !== scanRequest) return;
    const a = place && place.address;
    const name = a ? (a.city || a.town || a.village || a.state || a.country || 'OPEN OCEAN') : (place ? 'OPEN OCEAN' : 'LOCATION UNAVAILABLE');
    let wxStr = '';
    if (wx && wx.current_weather) {
      const w = wx.current_weather;
      wxStr = ` // ${w.temperature}°C, WIND ${w.windspeed} km/h, ${WX_CODES[w.weathercode] || 'CONDITIONS UNKNOWN'}`;
    }
    document.getElementById('ticker-msg').innerText = `TARGET: ${name.toUpperCase()}${wxStr}`;
    selectedPlace = {lat, lon, name, country: a?.country};
    hud.loadLocationBrief(selectedPlace, wx, () => openSurface(selectedPlace));
  });

  // ═══ METEORS — occasional shooting stars in the far field ═══
  const meteors = [];
  function spawnMeteor() {
    const dir = new THREE.Vector3().randomDirection();
    const start = dir.clone().multiplyScalar(55 + Math.random() * 15);
    const vel = new THREE.Vector3().randomDirection().cross(dir).normalize()
      .multiplyScalar(18 + Math.random() * 14);
    const geo = new THREE.BufferGeometry().setFromPoints([start, start.clone().addScaledVector(vel, -0.09)]);
    const mat = new THREE.LineBasicMaterial({
      color: 0xcfe8ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending
    });
    const line = new THREE.Line(geo, mat);
    scene.add(line);
    meteors.push({ line, vel, life: 1 });
    setTimeout(spawnMeteor, 2500 + Math.random() * 5000);
  }
  setTimeout(spawnMeteor, 3000);
  function updateMeteors(delta) {
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.life -= delta * 0.7;
      const p = m.line.geometry.attributes.position.array;
      for (let j = 0; j < 6; j += 3) {
        p[j] += m.vel.x * delta; p[j + 1] += m.vel.y * delta; p[j + 2] += m.vel.z * delta;
      }
      m.line.geometry.attributes.position.needsUpdate = true;
      m.line.material.opacity = Math.max(0, m.life);
      if (m.life <= 0) {
        scene.remove(m.line);
        m.line.geometry.dispose();
        m.line.material.dispose();
        meteors.splice(i, 1);
      }
    }
  }

  const _camDir = new THREE.Vector3();
  const _tempVec = new THREE.Vector3();

  // ═══ DIAGNOSTIC TOGGLES — press keys to toggle scene components ═══
  const diag = {
    bloom: true,       // B — toggle HDR bloom
    aurora: true,      // A — toggle aurora
    atmosphere: true,  // T — toggle atmosphere
    orbits: true,      // O — toggle moon/ISS/satellites
    solar: true,       // S — toggle solar system (planets/rings)
    labels: true,      // L — toggle city labels
    stars: true,       // R — toggle star labels
    raycaster: true,   // X — toggle raycaster (hover detection)
  };

  // Overlay showing toggle states
  const diagOverlay = document.createElement('div');
  diagOverlay.id = 'diag-overlay';
  diagOverlay.style.cssText = `
    position:fixed; top:50%; left:20px; transform:translateY(-50%); z-index:9999;
    background:rgba(0,0,0,0.85); color:#40c0ff; font:10px/1.6 'JetBrains Mono',monospace;
    padding:8px 12px; border:1px solid rgba(64,192,255,0.3); border-radius:4px;
    pointer-events:none;
  `;
  document.body.appendChild(diagOverlay);
  diagOverlay.style.display = 'none'; // Hidden by default — press H to show systems panel
  updateDiagOverlay();

  function updateDiagOverlay() {
    const labels = { bloom: 'B', aurora: 'A', atmosphere: 'T', orbits: 'O', solar: 'S', labels: 'L', stars: 'R', raycaster: 'X' };
    diagOverlay.innerHTML = Object.entries(diag)
      .map(([k, v]) => `<span style="color:${v ? '#30ffb0' : '#ff4040'}">[${labels[k]}] ${k}: ${v ? 'ON' : 'OFF'}</span>`)
      .join('<br>');
  }

  window.addEventListener('keydown', (e) => {
    if (mode !== 'earth' || document.body.classList.contains('intro')) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase();
    let changed = false;

    if (key === 'escape') {
      if(tourTimer) stopTour();
      if(hypocrisyArcs.selectedId) hypocrisyArcs.highlight(null);
    }
    if (key === 'g') { tourTimer ? stopTour() : startTour(); return; }
    if (key === 'h') {
      diagOverlay.style.display = diagOverlay.style.display === 'none' ? 'block' : 'none';
      return;
    }

    if (key === 'b') { document.getElementById('earth-bloom')?.click(); changed = true; }
    if (key === 'a') { liveDeck.toggle('aurora'); diag.aurora=globe.aurora.visible; changed = true; }
    if (key === 't') { diag.atmosphere = !diag.atmosphere; globe.atmosphere.visible = diag.atmosphere; changed = true; }
    if (key === 'o') { earthOrbits.group.visible = !earthOrbits.group.visible; diag.orbits=earthOrbits.group.visible; changed = true; }
    if (key === 's') { openSolar(); }
    if (key === 'l') { diag.labels = !diag.labels; changed = true; }
    if (key === 'r') { diag.stars = !diag.stars; changed = true; }
    if (key === 'x') { diag.raycaster = !diag.raycaster; changed = true; }

    if (changed) {
      updateDiagOverlay();
      console.log('[DIAG]', JSON.stringify(diag));
    }
  });

  document.getElementById('earth-bloom').onclick = e => {
    diag.bloom = !diag.bloom; bloomPass.enabled = diag.bloom;
    e.currentTarget.classList.toggle('selected', diag.bloom);
    e.currentTarget.setAttribute('aria-pressed', String(diag.bloom)); updateDiagOverlay();
  };

  // Adaptive resolution: integrated GPUs drop pixel ratio until frames fit,
  // and climb back when there is headroom.
  const maxRatio = Math.min(window.devicePixelRatio, LITE_GRAPHICS ? 1.5 : 2);
  let pixelRatio = maxRatio, frameAvg = 16, frameCount = 0;
  function adaptResolution(delta) {
    if (document.hidden || delta > .25) return;
    frameAvg += (delta * 1000 - frameAvg) * .05; if (++frameCount < 90) return; frameCount = 0;
    const next = frameAvg > 24 ? Math.max(.6, pixelRatio - .25) : frameAvg < 13 ? Math.min(maxRatio, pixelRatio + .25) : pixelRatio;
    if (next !== pixelRatio) { pixelRatio = next; renderer.setPixelRatio(pixelRatio); composer.setPixelRatio(pixelRatio); composer.setSize(window.innerWidth, window.innerHeight); }
  }
  function animate() {
    requestAnimationFrame(animate);
    clock.update();
    const delta = clock.getDelta();
    if (mode === 'earth') adaptResolution(delta);
    const elapsed = clock.getElapsed();
    if (mode === 'surface') { cityExplorer?.update(delta); return; }
    if (mode === 'solar') { solarAtlas?.update(delta, elapsed); return; }
    const dist = camera.position.length();
    if (dist < 1.24 && !targetCamPos && !director.controlling && !director.sunrise) {
      scene.updateMatrixWorld(true);
      const p = globe.earth.worldToLocal(camera.position.clone()).normalize();
      const lat = Math.asin(p.y) * 180 / Math.PI;
      const lon = ((Math.atan2(p.z, -p.x) * 180 / Math.PI - 180 + 540) % 360) - 180;
      openSurface({lat, lon, name: 'Surface scan'}); return;
    }

    director.tickSunrise(delta);
    globe.update(delta, elapsed);
    life.update(delta, elapsed);

    earthOrbits.update(elapsed, delta);
    swarm.update(delta);
    wind.render(delta);
    neighbourhood.update(delta);
    updateMeteors(delta);

    // Dynamic bloom: gentle when enabled
    if (diag.bloom) {
      const bloomStrength = THREE.MathUtils.lerp(0.22, 0.32, THREE.MathUtils.smoothstep(dist, 1.5, 4.0));
      bloomPass.strength = bloomStrength;
    }

    if (director.controlling) {
      director.updateCamera(delta);
    } else if (!targetCamPos) {
      controls.enabled = true;
      controls.update();
      if (!rotationPaused) scene.rotation.y += delta * 0.012;
    } else {
      flyProgress += delta * 1.2;
      if (flyProgress >= 1.0) {
        camera.position.copy(targetCamPos);
        targetCamPos = null;
        controls.enabled = true;
        controls.update();
      } else {
        const ease = 1 - Math.pow(1 - flyProgress, 3);
        const startDir = startCamPos.clone().normalize();
        const turn = new THREE.Quaternion().setFromUnitVectors(startDir, targetCamPos.clone().normalize());
        const partial = new THREE.Quaternion().slerp(turn, ease);
        camera.position.copy(startDir.applyQuaternion(partial)).multiplyScalar(THREE.MathUtils.lerp(startCamPos.length(), targetCamPos.length(), ease));
        camera.lookAt(0, 0, 0);
      }
    }

    const labelBounds = frameView();
    // --- CRITICAL: freshen ALL matrices before projection/raycasting ---
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    // Sync Earth's custom shader lighting direction with the rotatin Sun's world position
    if (globe.sunMesh && globe.uniforms.uSunDir) {
      globe.sunMesh.getWorldPosition(_tempVec).normalize();
      globe.uniforms.uSunDir.value.copy(_tempVec);
    }

    // Keep the ecliptic plane (orbit rings + planets) aligned with the tilted real sun


    // Skybox follows the camera — you can never zoom outside the milky way
    if (globe.milkyWay) {
      globe.milkyWay.position.copy(camera.position);
      scene.worldToLocal(globe.milkyWay.position);
    }

    stars.update(camera);
    hypocrisyArcs.update(delta, camera);
    director.updateLabels();
    liveDeck.update(camera);
    palantir.update(delta, elapsed);
    eggs.update();
    hud.updateTelemetry(camera);
    if (diag.stars) stars.updateLabels(camera);
    document.getElementById('star-labels').hidden = !diag.stars;

    // Raycaster — skip if disabled for performance testing
    if (diag.raycaster) {
      raycaster.setFromCamera(mouse, camera);
      const hardware = hardwareHit();
      if (hardware) {
        document.body.style.cursor = 'pointer';
        if (hoveredObject !== hardware.title) { hud.showPointInfo(hardware); hoveredObject = hardware.title; }
      } else {
      const targets = [globe.earth];
      scene.children.forEach(obj => {
        if (obj.isPoints) targets.push(obj);
      });
      const intersects = raycaster.intersectObjects(targets, false);

      if (intersects.length > 0) {
        const hit = intersects[0];
        if (hit.object !== globe.earth &&
          hit.object !== globe.atmosphere &&
          hit.object !== globe.aurora) {
          document.body.style.cursor = 'crosshair';
          if (hit.index !== undefined &&
            hit.object.userData &&
            hit.object.userData.dataArray) {
            const dataItem = hit.object.userData.dataArray[hit.index];
            if (hoveredObject !== dataItem) {
              hud.showPointInfo(dataItem);
              hoveredObject = dataItem;
            }
          }
        } else if (!hud.labelHovered) {
          document.body.style.cursor = 'default';
          hud.hideInspect();
          hoveredObject = null;
        }
      } else if (!hud.labelHovered) {
        document.body.style.cursor = 'default';
        hud.hideInspect();
        hoveredObject = null;
      }
      }
    }

    // City Labels — dynamic tier visibility based on zoom
    if (diag.labels && labelBounds && !hypocrisyArcs.selectedId && !director.controlling) {
      const occupied = [];
      const widthHalf = window.innerWidth / 2;
      const heightHalf = window.innerHeight / 2;
      _camDir.copy(camera.position).normalize();

      let limit = 4;
      if (dist > 3.02) limit = 0;
      else if (dist > 2.5) limit = 1;
      else if (dist > 2.0) limit = 2;
      else if (dist > 1.5) limit = 3;

      hud.cityData.forEach(c => {
        if (director.follow || c.data.t > limit) {
          c.el.style.display = 'none';
          return;
        }

        c.pos.copy(globe.surface(c.data.lat, c.data.lon, .003));
        _tempVec.copy(c.pos);
        _tempVec.applyMatrix4(globe.earth.matrixWorld);

        const dot = _tempVec.clone().normalize().dot(_camDir);
        if (dot < 1/camera.position.length()) {
          c.el.style.display = 'none';
          return;
        }

        _tempVec.project(camera);

        const sx = (_tempVec.x * widthHalf) + widthHalf;
        const sy = -(_tempVec.y * heightHalf) + heightHalf;
        const visible = _tempVec.z<1 && placeCity(sx-6,sy-11,c.data.n,occupied,labelBounds);
        c.el.style.display = visible ? 'flex' : 'none';
        if (visible) c.el.style.transform = `translate(${Math.round(sx)-6}px,${Math.round(sy)-11}px)`;
      });
    } else {
      // Hide all labels when diagnostics disabled
      hud.cityData.forEach(c => c.el.style.display = 'none');
    }

    cinema.update(elapsed, globe.uniforms.uPalantir.value);
    composer.render();
  }

  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    const panel = document.getElementById('mode-loading');
    panel.hidden = false; panel.classList.add('mode-error');
    panel.innerHTML = '<strong>GRAPHICS CONTEXT LOST</strong><p>The browser reclaimed the GPU, usually because the device ran out of memory.</p><div class="mode-error-actions"><button id="mode-reload">↻ RELOAD THE ATLAS</button></div>';
    panel.querySelector('#mode-reload').onclick = () => location.reload();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    cityExplorer?.resize(); solarAtlas?.resize(); neighbourhood.resize();
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  const liveDeck = new LiveDeck({ live, hud, director, camera, controls, scene, renderer });
  window.__earth.liveDeck = liveDeck;
  director.liveDeck = liveDeck;
  const palantir = new Palantir({ scene, globe, camera, hud, liveDeck, flyTo: flyToLatLon, director });
  liveDeck.onPalantir = on => palantir.toggle(on);
  window.__earth.palantir = palantir; window.__earth.director = director;
  const eggs = new EasterEggs({ scene, camera, globe, hud, flyTo: flyToLatLon, palantir, liveDeck });
  window.__earth.eggs = eggs;
  function showEarth() {
    if (mode !== 'earth') returnEarth();
    if (palantir.on) palantir.toggle(false);
    document.body.classList.remove('cinema');
  }
  const commands = new CommandPalette({
    activate: target => {
      showEarth();
      const button = typeof target === 'string' ? document.querySelector(target) : target;
      if (button.getAttribute('aria-expanded') !== 'true') button.click();
    },
    cinema: () => {
      const wasOpen = document.body.classList.contains('cinema');
      showEarth();
      if (!wasOpen) document.getElementById('cinema-view').click();
    },
    palantir: () => {
      if (mode !== 'earth') returnEarth();
      document.body.classList.remove('cinema');
      palantir.toggle();
    },
    toggleLive: k => { showEarth(); liveDeck.toggle(k); },
    tour: () => { showEarth(); tourBtn.click(); },
    openSolar, openSurface,
    home: () => { showEarth(); director.select('marble'); },
    selectArc: id => {
      showEarth();
      const item = hypocrisyArcs.arcs.find(a => a.data.id === id);
      if (item) { hypocrisyArcs.visible = true; hypocrisyArcs.highlight(id); focusArc(item); }
    },
    focusBody: id => { showEarth(); director.focusNeighbour(id); },
    focusCraft: id => { showEarth(); director.focusCraft(id); },
    focusVolcano: i => { showEarth(); director.focusVolcano(i); },
  });
  initObservatory({ hud, globe, flyToLatLon, resetView: () => {
    hypocrisyArcs.highlight(null);
    director.select('marble');
  }, toggleRotation: () => (rotationPaused = !rotationPaused) });
  earthOrbits.update(0, 0); life.update(0, 0); director.select('marble', false);
  const intro = new ShoggothIntro({ camera, controls, director, globe });
  const frameView = initEarthLayout({ camera, controls, director, selectArc:commands.actions.selectArc, intro, palantir });
  initMobileDeck();
  const shared = location.hash.match(/^#city=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)$/);
  if (shared && Math.abs(+shared[1]) <= 85 && Math.abs(+shared[2]) <= 180) openSurface({ lat:+shared[1], lon:+shared[2], zoom:Math.max(2,Math.min(20,+shared[3])), name:'Shared location' });
  else if (new URLSearchParams(location.search).has('intro')) intro.play();
  animate();
  loader.classList.add('hidden');
}

init().catch(err => {
  console.error(err);
  document.getElementById('load-status').innerText =
    'FATAL SYSTEM ERROR: ' + err.message;
});
