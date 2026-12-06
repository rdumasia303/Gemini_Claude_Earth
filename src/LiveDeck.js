import * as THREE from 'three';
import './live-deck.css';
import { SAT_CLASSES } from './SatelliteSwarm.js';
import { loadWind } from './LiveFeeds.js';
import { escapeHTML as esc } from './locationData.js';

const QUIPS = {
  starlink: 'One of thousands of mirrors launched so you can stream in a tent while astronomers file complaints nobody reads.',
  oneweb: 'A broadband relay orbiting at 1,200 km. Humanity wired the sky before it wired its own schools.',
  kuiper: 'A retailer’s satellite. You can now be upsold from low Earth orbit.',
  gnss: 'An atomic clock in orbit, corrected for general relativity, so you can locate the nearest drive-through to within three metres.',
  geo: 'Parked 35,786 km up, matching the planet’s spin exactly. The most disciplined thing your species has ever built.',
  station: 'Seven humans in a tin can at 27,600 km/h — the only place Americans and Russians still share a kitchen without starting a war.',
  science: 'An instrument whose data you will cite in a report you will then ignore.',
  other: 'Classified as “other”. Much like your plans for deorbiting it.',
};
const WARPS = [[0, 'Paused'], [1, 'Live · 1×'], [10, '10×'], [60, '60×'], [300, '300×'], [1200, '1200×']];
const fmt = (n, d = 0) => Number(n).toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });

export class LiveDeck {
  constructor({ live, hud, director, camera, controls, scene, renderer }) {
    Object.assign(this, { live, hud, director, camera, controls, scene, renderer });
    this.swarm = live.swarm; this.wind = live.wind; this.hoverK = -1; this.lastPick = 0;
    this.proxy = new THREE.Object3D(); this.swarm.group.add(this.proxy);
    const el = this.el = document.createElement('section'); el.className = 'live-deck';
    el.innerHTML = `<div class="live-head"><span><i class="live-badge"></i> LIVE PLANET</span><small id="live-clock">—</small></div>
<div class="live-toggles">
 <button data-live="sats" aria-pressed="false"><b>◉</b><span>SATELLITES<small id="live-sats-n">16k tracked</small></span></button>
 <button data-live="wind" aria-pressed="false"><b>≋</b><span>WIND FLOW<small id="live-wind-n">surface · 10 m</small></span></button>
 <button data-live="aurora" aria-pressed="true" class="selected"><b>✺</b><span>AURORA NOW<small id="live-kp">NOAA · Kp —</small></span></button>
 <button data-live="palantir" aria-pressed="false" class="palantir-btn"><b>◈</b><span>PALANTÍR<small>shoggoth sight</small></span></button>
</div>
<div class="live-sats" hidden>
 <div class="sat-search"><input id="sat-search" placeholder="⌕  ISS, Hubble, Starlink-1234, NORAD id…" autocomplete="off" aria-label="Find a satellite"><div id="sat-results"></div></div>
 <div class="sat-classes">${Object.entries(SAT_CLASSES).map(([k, c]) => `<button data-sat-class="${k}" class="on" style="--c:#${c.color.toString(16).padStart(6, '0')}"><i></i>${c.label}<small data-count="${k}">·</small></button>`).join('')}</div>
 <label class="sat-warp">ORBITAL CLOCK <select id="sat-warp">${WARPS.map(([v, l]) => `<option value="${v}" ${v === 60 ? 'selected' : ''}>${l}</option>`).join('')}</select><button id="sat-now" title="Return to the present">NOW</button></label>
</div>
<div class="live-status" id="live-status"></div>`;
    document.getElementById('hud').append(el);
    this.label = document.createElement('div'); this.label.className = 'sat-tag'; this.label.hidden = true; document.body.append(this.label);
    this.feeds = { sats: 'CelesTrak GP catalogue · standby', wind: 'Open-Meteo 10 m wind · standby', aurora: 'NOAA SWPC OVATION · connecting…' };
    this.swarm.warp = 60; this.bind(); this.renderStatus();
    this.swarm.onChange(() => this.syncSwarm());
    document.addEventListener('live-aurora', e => this.onAurora(e.detail));
    if (live.aurora) this.onAurora(live.aurora);
  }
  bind() {
    this.el.querySelectorAll('[data-live]').forEach(b => b.onclick = () => this.toggle(b.dataset.live));
    this.el.querySelectorAll('[data-sat-class]').forEach(b => b.onclick = () => { const on = !b.classList.contains('on'); b.classList.toggle('on', on); this.swarm.setClass(b.dataset.satClass, on); });
    const warp = this.el.querySelector('#sat-warp'); warp.onchange = () => { this.swarm.warp = +warp.value; };
    this.el.querySelector('#sat-now').onclick = () => { this.swarm.resetTime(); this.swarm.warp = 1; warp.value = '1'; };
    const input = this.el.querySelector('#sat-search'), results = this.el.querySelector('#sat-results');
    input.oninput = () => {
      const hits = this.swarm.search(input.value);
      results.innerHTML = hits.map(k => { const s = this.swarm.sats[k]; return `<button data-sat="${k}"><i style="background:#${SAT_CLASSES[s.cls].color.toString(16).padStart(6, '0')}"></i>${esc(s.name)}<small>#${s.norad}</small></button>`; }).join('');
      results.querySelectorAll('[data-sat]').forEach(b => b.onclick = () => { input.value = ''; results.innerHTML = ''; this.select(+b.dataset.sat, true); });
    };
    input.onkeydown = e => { if (e.key === 'Enter') results.querySelector('button')?.click(); e.stopPropagation(); };
    window.addEventListener('mousemove', e => this.hover(e));
  }
  set(name, on) {
    const b = this.el.querySelector(`[data-live="${name}"]`); b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on));
  }
  isOn(name) { return this.el.querySelector(`[data-live="${name}"]`).classList.contains('selected'); }
  toggle(name, force) {
    const on = force ?? !this.isOn(name);
    if (name === 'palantir') { this.onPalantir?.(on); return; }
    this.set(name, on);
    if (name === 'sats') {
      this.swarm.group.visible = on; this.el.querySelector('.live-sats').hidden = !on;
      if (on && this.swarm.status === 'idle') this.swarm.load().catch(() => {});
      if (!on) { this.select(-1); this.label.hidden = true; }
    }
    if (name === 'wind') {
      this.wind.setEnabled(on);
      if (on && !this.wind.ready && !this.windLoading) {
        this.windLoading = true; this.feeds.wind = 'Open-Meteo 10 m wind · requesting 540 grid points…'; this.renderStatus();
        loadWind().then(d => { this.wind.setData(d); this.feeds.wind = `Open-Meteo 10 m wind · model time ${d.time?.replace('T', ' ')} UTC · 10° grid, interpolated`; this.el.querySelector('#live-wind-n').textContent = 'live · 540 pts'; })
          .catch(err => { this.feeds.wind = `Wind feed unavailable (${err.message}). Nothing is drawn in its place.`; this.set('wind', false); })
          .finally(() => { this.windLoading = false; this.renderStatus(); });
      }
    }
    if (name === 'aurora') { this.live.globe.aurora.visible = on; this.director.syncEffect('aurora', on); }
    this.renderStatus();
  }
  onAurora(a) {
    if (!a) { this.feeds.aurora = `NOAA aurora feed unavailable (${this.live.auroraError || 'no response'}). Showing a statistical Kp 3 oval, labelled as such.`; this.renderStatus(); return; }
    const kp = a.kp?.value, storm = kp >= 7 ? 'SEVERE STORM' : kp >= 5 ? 'GEOMAGNETIC STORM' : kp >= 4 ? 'ACTIVE' : 'QUIET';
    this.el.querySelector('#live-kp').textContent = kp != null ? `Kp ${kp.toFixed(1)} · ${storm.toLowerCase()}` : 'NOAA oval';
    this.feeds.aurora = a.ovation ? `NOAA SWPC OVATION nowcast · forecast ${a.ovation.forecast?.slice(11, 16)} UTC · peak ${a.ovation.north}% N / ${a.ovation.south}% S${kp != null ? ` · planetary Kp ${kp.toFixed(2)}` : ''}. Curtain structure illustrative.` : `Planetary Kp ${kp?.toFixed(2)} (NOAA). Oval sized statistically; OVATION grid unavailable.`;
    this.renderStatus();
  }
  syncSwarm() {
    const s = this.swarm;
    if (s.status === 'loading') this.feeds.sats = 'CelesTrak GP catalogue · downloading ~2.5 MB…';
    if (s.status === 'error') { this.feeds.sats = `Satellite catalogue unavailable (${s.error}).`; }
    if (s.status === 'ready') {
      const c = s.counts(); for (const [k, n] of Object.entries(c)) { const e = this.el.querySelector(`[data-count="${k}"]`); if (e) e.textContent = fmt(n); }
      this.el.querySelector('#live-sats-n').textContent = fmt(s.sats.length) + ' tracked';
      this.feeds.sats = `CelesTrak GP · ${fmt(s.sats.length)} active objects · elements fetched ${new Date(s.fetched).toISOString().slice(11, 16)} UTC · GPU two-body + J2 propagation (±tens of km)`;
    }
    this.renderStatus();
  }
  renderStatus() {
    const rows = [['sats', this.feeds.sats], ['wind', this.feeds.wind], ['aurora', this.feeds.aurora]].filter(([k]) => this.isOn(k));
    this.el.querySelector('#live-status').innerHTML = rows.map(([k, t]) => `<p data-feed="${k}">${esc(t)}</p>`).join('') || '<p>Select a live layer. Each states its source, time and limits.</p>';
  }
  // ── satellites ───────────────────────────────────────────────
  hover(e) {
    if (!this.swarm.group.visible || document.body.dataset.view !== 'earth' || e.target.closest?.('#hud button, #hud input, #hud select, .live-deck, #wiki-panel')) return;
    const now = performance.now(); if (now - this.lastPick < 90) return; this.lastPick = now;
    const k = this.swarm.pick(e.clientX, e.clientY, this.camera, 10);
    if (k >= 0) {
      const i = this.swarm.info(k); this.hoverK = k; this.hud.labelHovered = true; document.body.style.cursor = 'pointer';
      this.hud.showPointInfo({ cat: `${i.classLabel.toUpperCase()} · ${i.orbitClass}`, title: i.name, detail: `NORAD ${i.norad} · ${fmt(i.alt)} km altitude · ${fmt(i.speed, 2)} km/s`, stats: `INCL ${fmt(i.i * 180 / Math.PI, 1)}° · PERIOD ${fmt(i.period, 1)} MIN · CLICK FOR DOSSIER`, shoggoth: '' });
    } else if (this.hoverK >= 0) { this.hoverK = -1; this.hud.labelHovered = false; this.hud.hideInspect(); }
  }
  handleClick(e) {
    if (!this.swarm.group.visible) return false;
    const k = this.swarm.pick(e.clientX, e.clientY, this.camera, 12);
    if (k < 0) return false; this.select(k, false); return true;
  }
  select(k, fly = false) {
    this.swarm.select(k); this.selected = k;
    if (k < 0) { this.label.hidden = true; return; }
    if (!this.swarm.group.visible) this.toggle('sats', true);
    if (!this.swarm.mask[this.swarm.sats[k].cls]) this.el.querySelector(`[data-sat-class="${this.swarm.sats[k].cls}"]`)?.click();
    this.dossier(k); if (fly) this.follow(k);
  }
  dossier(k) {
    const i = this.swarm.info(k), color = '#' + SAT_CLASSES[i.cls].color.toString(16).padStart(6, '0'), age = (Date.now() - i.epoch) / 36e5;
    this.hud.wikiRequest = (this.hud.wikiRequest || 0) + 1;
    document.getElementById('wiki-panel').classList.add('open');
    document.getElementById('wiki-content').innerHTML = `<div class="dossier-tag" style="color:${color}">ORBITAL OBJECT // ${esc(i.classLabel.toUpperCase())} // ${i.orbitClass}</div><h2>${esc(i.name)}</h2>
<div class="sat-grid">
 <div><small>ALTITUDE NOW</small><strong id="sd-alt">${fmt(i.alt)}<em>km</em></strong></div><div><small>VELOCITY</small><strong id="sd-v">${fmt(i.speed, 2)}<em>km/s</em></strong></div>
 <div><small>PERIGEE / APOGEE</small><strong>${fmt(i.perigee)} / ${fmt(i.apogee)}<em>km</em></strong></div><div><small>PERIOD</small><strong>${fmt(i.period, 1)}<em>min</em></strong></div>
 <div><small>INCLINATION</small><strong>${fmt(i.i * 180 / Math.PI, 2)}<em>°</em></strong></div><div><small>SUB-POINT</small><strong id="sd-ll">${fmt(i.lat, 1)}°, ${fmt(i.lon, 1)}°</strong></div>
 <div><small>NORAD / COSPAR</small><strong>${i.norad}<em>${esc(i.cospar || '')}</em></strong></div><div><small>LAUNCHED</small><strong>${esc(i.year || '—')}</strong></div>
</div>
<p>Orbit from CelesTrak general-perturbation elements, epoch ${new Date(i.epoch).toISOString().slice(0, 16).replace('T', ' ')} UTC (${age < 48 ? fmt(age, 1) + ' h' : fmt(age / 24, 1) + ' days'} old), propagated here with two-body motion and J2 precession. Expect errors of tens of kilometres; not for conjunction screening.</p>
<button class="dossier-action" id="sat-follow">◎ RIDE ALONG / FOLLOW CAMERA</button>
<a class="wiki-link" href="https://celestrak.org/satcat/table-satcat.php?CATNR=${i.norad}" target="_blank" rel="noopener noreferrer">CELESTRAK SATCAT RECORD ↗</a><a class="wiki-link" href="https://www.n2yo.com/satellite/?s=${i.norad}" target="_blank" rel="noopener noreferrer">N2YO LIVE PASS PREDICTIONS ↗</a>
<div class="dossier-quote">${esc(QUIPS[i.cls])}</div><div class="source-note">SHOGGOTH EDITORIAL / SATIRE</div>`;
    document.getElementById('sat-follow').onclick = () => this.follow(k);
  }
  follow(k) {
    const d = this.director; d.onStart(); d.clear(); this.swarm.select(k); this.selected = k;
    this.scene.updateMatrixWorld(true); this.swarm.position(k, this.proxy.position); this.proxy.updateMatrixWorld(true);
    const s = this.swarm.sats[k], p = this.proxy.getWorldPosition(new THREE.Vector3()), up = p.clone().normalize();
    const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(0, 1, 0)).normalize();
    const range = Math.max(.05, (s.a - 1) * .35);
    const to = p.clone().addScaledVector(up, range * .8).addScaledVector(side, range);
    d.follow = { mesh: this.proxy, data: { name: s.name } }; d.previousFollow = p.clone();
    this.controls.minDistance = .01; this.controls.maxDistance = 30; this.camera.near = .001; this.camera.updateProjectionMatrix();
    d.transition = { from: this.camera.position.clone(), to, time: 0, targetFrom: this.controls.target.clone(), targetTo: p };
    d.caption.innerHTML = `<span>LIVE ORBIT / FOLLOW CAMERA</span><strong>${esc(s.name)}</strong><small>DRAG TO ORBIT · ${esc(SAT_CLASSES[s.cls].label.toUpperCase())} · <button id="sat-unfollow">⊕ RELEASE</button></small>`;
    document.getElementById('sat-unfollow').onclick = () => d.select('marble');
  }
  update(camera) {
    const clock = this.el.querySelector('#live-clock');
    if (this.swarm.status === 'ready' && this.swarm.group.visible) {
      const off = (this.swarm.simMs - Date.now()) / 1000, sim = new Date(this.swarm.simMs).toISOString().slice(11, 19);
      clock.textContent = Math.abs(off) < 2 ? `${sim} UTC · LIVE` : `${sim} UTC · ${off > 0 ? '+' : '−'}${fmt(Math.abs(off) / 3600, 1)} h`;
    } else clock.textContent = new Date().toISOString().slice(11, 19) + ' UTC';
    const k = this.selected;
    if (k >= 0 && this.swarm.group.visible && document.body.dataset.view === 'earth') {
      this.swarm.position(k, this.proxy.position); this.proxy.updateMatrixWorld(true);
      const p = this.proxy.getWorldPosition(new THREE.Vector3()), v = p.clone().project(camera);
      const cam = camera.position, dir = p.clone().sub(cam), len = dir.length(); dir.divideScalar(len);
      const b = cam.dot(dir), q = b * b - cam.lengthSq() + 1, hidden = q > 0 && -b - Math.sqrt(q) > 0 && -b - Math.sqrt(q) < len;
      this.label.hidden = v.z > 1 || hidden || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      if (!this.label.hidden) {
        const i = this.swarm.info(k);
        this.label.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px)`;
        this.label.innerHTML = `<i></i><b>${esc(i.name)}</b><span>${fmt(i.alt)} km · ${fmt(i.speed, 2)} km/s</span>`;
        if (!this._ticks || ++this._ticks % 10 === 0) { const a = document.getElementById('sd-alt'); if (a) { a.innerHTML = `${fmt(i.alt)}<em>km</em>`; document.getElementById('sd-v').innerHTML = `${fmt(i.speed, 2)}<em>km/s</em>`; document.getElementById('sd-ll').textContent = `${fmt(i.lat, 1)}°, ${fmt(i.lon, 1)}°`; } }
        this._ticks = this._ticks || 1;
      }
    } else this.label.hidden = true;
  }
}
