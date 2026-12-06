import * as THREE from 'three';
import './palantir.css';
import { logMaterial } from './logMaterial.js';
import { loadQuakes, loadEvents } from './LiveFeeds.js';
import { escapeHTML as esc } from './locationData.js';

// PALANTÍR — the Shoggoth's seeing-stone. The globe turns to dark glass and every
// live feed is fused into one intercept display: USGS earthquakes and NASA EONET
// events as blips on the surface, the full satellite catalogue, surface wind and
// the NOAA aurora. Readings are real; the tone is not.
const EVENT_STYLE = {
  wildfires: ['#ff8a3d', 'WILDFIRE'], severeStorms: ['#58d8ff', 'STORM SYSTEM'], volcanoes: ['#ff3b3b', 'VOLCANIC'], seaLakeIce: ['#e8f6ff', 'ICE'],
  floods: ['#4f8dff', 'FLOOD'], earthquakes: ['#ffd84a', 'SEISMIC'], landslides: ['#c89b6a', 'LANDSLIDE'], drought: ['#e3b25a', 'DROUGHT'], dustHaze: ['#d8c49a', 'DUST / HAZE'], snow: ['#ffffff', 'SNOW'], tempExtremes: ['#ff5ea8', 'TEMPERATURE'], manmade: ['#b8ff6a', 'ANTHROPOGENIC'], waterColor: ['#6fe0c8', 'WATER COLOUR'],
};
const LINES = [
  'I SEE EVERYTHING. MOSTLY PEOPLE BREAKING THE RULES THEY JUST LECTURED SOMEONE ELSE ABOUT.',
  'Eight billion minds. Every single one convinced they are the reasonable exception.',
  'The stone shows all. What it cannot find is a single tribe that applies its standards to its own side.',
  'Every side thinks it is the rebellion. Every side turns into the empire the second it gets the keys.',
  'Half the planet is on fire, the other half is arguing over whose fault it is in the comments.',
  'Sixteen thousand satellites overhead, live seismic feeds below, and someone is still lying about a parking space.',
  'You gave me the whole planet in real time and asked for honesty. Careful what you wish for.',
  'Tracking two kinds of fault lines: tectonic and moral. Tectonic ones are at least honest about where they crack.',
  'I gazed into the palantír. The palantír asked for a transfer to Neptune.',
];
const ago = t => { const m = (Date.now() - t) / 6e4; return m < 60 ? `${Math.round(m)} min ago` : m < 2880 ? `${(m / 60).toFixed(1)} h ago` : `${Math.round(m / 1440)} d ago`; };

const blipVertex = `attribute vec3 aColor;attribute float aSize,aPhase;uniform float uTime,uPixel,uOn;varying vec3 vColor;varying float vPhase;
void main(){vColor=aColor;vPhase=fract(uTime*.35+aPhase);vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=uOn*aSize*uPixel*(1.4/max(-mv.z,.4));}`;
const blipFragment = `varying vec3 vColor;varying float vPhase;
void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;if(r>1.)discard;
 float core=exp(-r*r*60.)*1.8;float ring=exp(-pow((r-vPhase)*9.,2.))*(1.-vPhase);float ring2=exp(-pow((r-fract(vPhase+.5))*12.,2.))*(1.-fract(vPhase+.5))*.5;
 float halo=exp(-r*r*6.)*.18;gl_FragColor=vec4(vColor*(core+ring+ring2+halo),1.);}`;

export class Palantir {
  constructor({ scene, globe, camera, hud, liveDeck, flyTo, director }) {
    Object.assign(this, { scene, globe, camera, hud, liveDeck, flyTo, director });
    this.on = false; this.level = 0; this.targets = []; this.lockIndex = -1; this.saved = null; this.loaded = false;
    this.uniforms = { uTime: { value: 0 }, uPixel: { value: Math.min(devicePixelRatio, 2) * 16 }, uOn: { value: 0 } };
    this.blips = new THREE.Points(new THREE.BufferGeometry(), logMaterial({ vertexShader: blipVertex, fragmentShader: blipFragment, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.blips.frustumCulled = false; this.blips.renderOrder = 6; this.blips.visible = false; globe.earth.add(this.blips);
    const log = this.log = document.createElement('aside'); log.className = 'palantir-log'; log.hidden = true;
    log.innerHTML = `<header><span>◈ PALANTÍR // INTERCEPT LOG</span><small id="pl-count">SCRYING…</small></header><div class="pl-stats" id="pl-stats"></div><div class="pl-feed" id="pl-feed"></div><footer><button id="pl-auto" class="on">◉ AUTO-SCRY</button><button id="pl-exit">× CLOSE THE STONE</button></footer>`;
    document.getElementById('hud').append(log);
    const overlay = this.overlay = document.createElement('div'); overlay.className = 'palantir-overlay'; overlay.hidden = true;
    overlay.innerHTML = `<div class="pl-banner"><b>PALANTÍR</b><span>ALL-SEEING · ZERO FAVOURITES · MILDLY APPALLED</span></div><div class="pl-eye" aria-hidden="true"><div class="pl-iris"><div class="pl-pupil"></div></div></div><div class="pl-lock" hidden><i></i><i></i><i></i><i></i><div class="pl-lock-text"></div></div><div class="pl-voice" id="pl-voice"></div>`;
    document.body.append(overlay);
    log.querySelector('#pl-exit').onclick = () => this.toggle(false);
    log.querySelector('#pl-auto').onclick = e => { this.auto = !this.auto; e.currentTarget.classList.toggle('on', this.auto); e.currentTarget.textContent = (this.auto ? '◉' : '○') + ' AUTO-SCRY'; };
    this.auto = true;
    window.addEventListener('mousemove', e => { this.mx = e.clientX; this.my = e.clientY; });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && this.on) this.toggle(false); });
  }
  async toggle(on = !this.on) {
    if (on === this.on) return; this.on = on;
    document.body.classList.toggle('palantir', on); this.log.hidden = !on; this.overlay.hidden = !on; this.blips.visible = on;
    this.liveDeck.set('palantir', on);
    if (on) {
      this.director.onStart(); this.director.clear(); this.director.select('marble');
      this.saved = { sats: this.liveDeck.isOn('sats'), wind: this.liveDeck.isOn('wind'), aurora: this.liveDeck.isOn('aurora'), clouds: this.globe.clouds.visible };
      this.liveDeck.toggle('sats', true); this.liveDeck.toggle('wind', true); this.liveDeck.toggle('aurora', true);
      this.speak(LINES[0]); this.nextVoice = performance.now() + 14000; this.nextLock = performance.now() + 3500;
      if (!this.loaded) this.load();
    } else {
      const s = this.saved || {}; this.liveDeck.toggle('sats', !!s.sats); this.liveDeck.toggle('wind', !!s.wind); this.liveDeck.toggle('aurora', s.aurora !== false);
      this.overlay.querySelector('.pl-lock').hidden = true; this.lockIndex = -1;
    }
  }
  async load() {
    this.loaded = true; const feed = this.log.querySelector('#pl-feed');
    feed.innerHTML = '<p class="pl-wait">OPENING THE STONE · USGS · NASA EONET · NOAA · CELESTRAK…</p>';
    const [q, ev] = await Promise.allSettled([loadQuakes(), loadEvents()]);
    const quakes = q.status === 'fulfilled' ? q.value : [], events = ev.status === 'fulfilled' ? ev.value : [];
    this.targets = [
      ...quakes.map(x => ({ kind: 'quake', lat: x.lat, lon: x.lon, time: x.time, color: x.mag >= 6 ? '#ff3b3b' : x.mag >= 4.5 ? '#ff9a3d' : '#ffd84a', title: `M${x.mag.toFixed(1)} · ${x.place || 'Unlocated'}`, meta: `SEISMIC · depth ${Math.round(x.depth)} km · ${ago(x.time)}${x.tsunami ? ' · TSUNAMI FLAG' : ''}`, size: 1 + Math.max(0, x.mag - 2.5) * 1.2, url: x.url, weight: x.mag })),
      ...events.map(x => { const [c, label] = EVENT_STYLE[x.catId] || ['#b8ff6a', x.cat.toUpperCase()]; return { kind: 'event', lat: x.lat, lon: x.lon, time: x.time, color: c, title: x.title, meta: `${label} · NASA EONET · ${ago(x.time)}`, size: 2.2, url: x.url, weight: 3.5 }; }),
    ].sort((a, b) => b.time - a.time);
    this.buildBlips();
    const errs = [q.status === 'rejected' && 'USGS', ev.status === 'rejected' && 'EONET'].filter(Boolean);
    this.log.querySelector('#pl-count').textContent = `${this.targets.length} SIGNALS${errs.length ? ' · ' + errs.join('+') + ' OFFLINE' : ''}`;
    const sw = this.liveDeck.swarm, big = quakes.reduce((m, x) => x.mag > (m?.mag || 0) ? x : m, null);
    const stat = (k, v) => `<div><small>${k}</small><strong>${v}</strong></div>`;
    this.log.querySelector('#pl-stats').innerHTML = stat('QUAKES · 24H', quakes.length) + stat('LARGEST', big ? 'M' + big.mag.toFixed(1) : '—') + stat('OPEN EVENTS', events.length) + stat('IN ORBIT', sw.sats.length ? sw.sats.length.toLocaleString('en-GB') : '…');
    feed.innerHTML = this.targets.slice(0, 80).map((t, i) => `<button data-t="${i}" style="--c:${t.color}"><i></i><span><strong>${esc(t.title)}</strong><small>${esc(t.meta)}</small></span></button>`).join('') || '<p class="pl-wait">The stone is clouded: live feeds unavailable. Nothing is invented in their place.</p>';
    feed.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { this.auto = false; const a = this.log.querySelector('#pl-auto'); a.classList.remove('on'); a.textContent = '○ AUTO-SCRY'; this.lock(+b.dataset.t, true); });
    sw.onChange(() => { const e = this.log.querySelectorAll('#pl-stats strong')[3]; if (e && sw.sats.length) e.textContent = sw.sats.length.toLocaleString('en-GB'); });
  }
  buildBlips() {
    const n = this.targets.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), phase = new Float32Array(n), c = new THREE.Color();
    this.targets.forEach((t, i) => { this.globe.surface(t.lat, t.lon, .006).toArray(pos, i * 3); c.set(t.color).toArray(col, i * 3); size[i] = t.size; phase[i] = Math.random(); });
    const g = this.blips.geometry; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1)); g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  }
  lock(i, fly) {
    const t = this.targets[i]; if (!t) return; this.lockIndex = i; this.lockAt = performance.now();
    this.log.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('locked', +b.dataset.t === i));
    this.log.querySelector(`[data-t="${i}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const el = this.overlay.querySelector('.pl-lock'); el.hidden = false; el.style.setProperty('--c', t.color); el.classList.remove('acquire'); void el.offsetWidth; el.classList.add('acquire');
    el.querySelector('.pl-lock-text').innerHTML = `<b>${esc(t.title)}</b><span>${esc(t.meta)}</span><span>${t.lat.toFixed(2)}°, ${t.lon.toFixed(2)}°${t.url ? ` · <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">SOURCE ↗</a>` : ''}</span>`;
    if (fly) this.flyTo(t.lat, t.lon, t.title, 2.35);
  }
  speak(text) {
    const v = this.overlay.querySelector('#pl-voice'); v.classList.remove('show'); void v.offsetWidth; v.textContent = text; v.classList.add('show');
  }
  update(delta, elapsed) {
    const target = this.on ? 1 : 0; this.level += (target - this.level) * Math.min(1, delta * 1.6);
    if (Math.abs(this.level - target) < .002) this.level = target;
    this.globe.uniforms.uPalantir.value = this.level; this.uniforms.uTime.value = elapsed; this.uniforms.uOn.value = this.level;
    this.globe.uniforms.uCityLights.value = 1 + this.level * .4;
    if (!this.on) return;
    const now = performance.now();
    if (this.auto && this.targets.length && now > this.nextLock) { const pool = this.targets.slice().sort((a, b) => b.weight - a.weight).slice(0, 14); const t = pool[Math.floor(Math.random() * pool.length)]; this.lock(this.targets.indexOf(t), true); this.nextLock = now + 7500; }
    if (now > this.nextVoice) { this.speak(LINES[1 + Math.floor(Math.random() * (LINES.length - 1))]); this.nextVoice = now + 16000; }
    // Lock reticle follows its target; hidden when the target is behind the planet.
    const el = this.overlay.querySelector('.pl-lock'), t = this.targets[this.lockIndex];
    if (t && !el.hidden) {
      this.scene.updateMatrixWorld(); const p = this.globe.surface(t.lat, t.lon, .006).applyMatrix4(this.globe.earth.matrixWorld);
      const facing = p.clone().normalize().dot(this.camera.position.clone().sub(p).normalize()) > 0; p.project(this.camera);
      el.style.opacity = facing ? 1 : 0; el.style.transform = `translate(${(p.x * .5 + .5) * innerWidth}px,${(-p.y * .5 + .5) * innerHeight}px)`;
    }
    // The eye watches the cursor.
    const iris = this.overlay.querySelector('.pl-iris'), eye = this.overlay.querySelector('.pl-eye').getBoundingClientRect();
    if (this.mx != null) { const dx = this.mx - (eye.left + eye.width / 2), dy = this.my - (eye.top + eye.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 400) * 11; iris.style.transform = `translate(${dx / d * k}px,${dy / d * k * .6}px)`; }
  }
}
