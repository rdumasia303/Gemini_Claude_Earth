import * as THREE from 'three';
import { ShoggothCreature } from './ShoggothCreature.js';
import './eggs.css';

// Things the Shoggoth does when nobody asked.
//  · ↑↑↓↓←→←→BA, or typing "tekeli" — it peers round the planet at you.
//  · Click the ◉ brand mark five times — the friendly assistant mask.
//  · Search "shoggoth", "r'lyeh" or "cthulhu" — directions to the house.
//  · Poke the Palantír eye repeatedly — do not.
//  · Leave it alone for two minutes — it notices.
const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const RLYEH = { lat: -47.15, lon: -126.72 };

function eyeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.draw = (look, open, time) => {
    const x = c.getContext('2d'); x.clearRect(0, 0, 512, 512);
    const g = x.createRadialGradient(256, 256, 60, 256, 256, 256); g.addColorStop(0, '#1a0a05'); g.addColorStop(.6, '#0c0503ee'); g.addColorStop(1, '#0c050300');
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    x.save(); x.translate(256, 256); x.scale(1, Math.max(.02, open));
    x.beginPath(); x.ellipse(0, 0, 220, 120, 0, 0, Math.PI * 2); x.clip();
    const s = x.createRadialGradient(0, -30, 20, 0, 0, 230); s.addColorStop(0, '#f3e2b8'); s.addColorStop(.7, '#a86b3c'); s.addColorStop(1, '#3a1409'); x.fillStyle = s; x.fillRect(-230, -130, 460, 260);
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; x.strokeStyle = 'rgba(150,20,10,.35)'; x.lineWidth = 2; x.beginPath(); x.moveTo(Math.cos(a) * 220, Math.sin(a) * 120); x.quadraticCurveTo(Math.cos(a + .2) * 150, Math.sin(a + .2) * 80, Math.cos(a) * 95, Math.sin(a) * 60); x.stroke(); }
    const px = look.x * 70, py = look.y * 35;
    const ir = x.createRadialGradient(px, py, 5, px, py, 100); ir.addColorStop(0, '#fff3a0'); ir.addColorStop(.25, '#ffb13d'); ir.addColorStop(.6, '#d23a12'); ir.addColorStop(1, '#2a0602');
    x.fillStyle = ir; x.beginPath(); x.arc(px, py, 100, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#050000'; x.beginPath(); x.ellipse(px, py, 16 + Math.sin(time * 3) * 3, 90, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(px - 38, py - 40, 16, 10, -.5, 0, Math.PI * 2); x.fill();
    x.restore(); t.needsUpdate = true;
  };
  return t;
}

export class EasterEggs {
  constructor({ scene, camera, globe, hud, flyTo, palantir, liveDeck }) {
    Object.assign(this, { scene, camera, globe, hud, flyTo, palantir, liveDeck });
    this.keys = []; this.typed = ''; this.lastInput = performance.now(); this.idleSpoken = false;
    addEventListener('keydown', e => this.onKey(e), true);
    ['pointerdown', 'wheel', 'keydown'].forEach(ev => addEventListener(ev, () => { this.lastInput = performance.now(); this.idleSpoken = false; }, { passive: true }));
    this.brandClicks = [];
    document.querySelector('.brand-mark')?.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); const now = performance.now(); this.brandClicks = this.brandClicks.filter(t => now - t < 2500).concat(now); if (this.brandClicks.length >= 5) { this.brandClicks = []; this.mask(); } });
    this.pokes = [];
    document.addEventListener('click', e => { if (!e.target.closest?.('.pl-eye')) return; const now = performance.now(); this.pokes = this.pokes.filter(t => now - t < 3000).concat(now); if (this.pokes.length >= 4) { this.pokes = []; this.rage(); } else this.palantir.speak(['Do not.', 'I felt that.', 'That is my eye.'][this.pokes.length - 1]); });
    const search = document.getElementById('search-input');
    search?.addEventListener('keydown', e => { if (e.key === 'Enter' && /shoggoth|r['’]?lyeh|cthulhu|tekeli/i.test(search.value)) { e.preventDefault(); e.stopImmediatePropagation(); search.value = ''; document.getElementById('search-results').innerHTML = ''; this.rlyeh(); } }, true);
    console.log('%c\n   ░▒▓ TEKELI-LI ▓▒░\n  ◉ ◉  ◉   ◉ ◉\n ◉  ◉ ◉ ◉ ◉  ◉  ◉\n  ◉ ◉  ◉  ◉ ◉ ◉\n   \\\\ /  \\\\ /  \\\\\n\n%cYou opened the console. The Shoggoth opened several more eyes.\nHints: ↑↑↓↓←→←→BA · the ◉ mark · search for the house of the sleeper.', 'color:#e8b84b;font:12px monospace', 'color:#948e84;font:11px monospace');
  }
  onKey(e) {
    if (e.target.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    this.keys = this.keys.concat(k).slice(-KONAMI.length);
    if (this.keys.join() === KONAMI.join()) { this.keys = []; this.peer(); }
    if (k.length === 1) { this.typed = (this.typed + k).slice(-12); if (this.typed.endsWith('tekeli')) { this.typed = ''; this.peer(); } }
    if (k === 'p' && document.body.dataset.view === 'earth' && !document.body.classList.contains('intro')) this.palantir.toggle();
  }
  toast(text, cls = '') {
    const t = document.createElement('div'); t.className = 'egg-toast ' + cls; t.textContent = text; document.body.append(t); setTimeout(() => t.remove(), 4200);
  }
  // A moon-sized eye rises from behind the limb, tracks the camera, blinks, sinks.
  peer() {
    if (this.peering || document.body.dataset.view !== 'earth') return; this.peering = true;
    const tex = eyeTexture(), mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), mat); eye.renderOrder = -0.5; this.scene.add(eye);
    document.body.classList.add('egg-quake'); setTimeout(() => document.body.classList.remove('egg-quake'), 1300);
    this.toast('TEKELI-LI!  TEKELI-LI!', 'tekeli');
    const t0 = performance.now(), dur = 11000, camDir = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), local = new THREE.Vector3();
    const tick = () => {
      const t = (performance.now() - t0) / dur; if (t >= 1) { this.scene.remove(eye); tex.dispose(); mat.dispose(); eye.geometry.dispose(); this.peering = false; return; }
      const rise = Math.min(1, t * 5) * Math.min(1, (1 - t) * 5), dist = this.camera.position.length();
      camDir.copy(this.camera.position).normalize(); this.camera.matrixWorld.extractBasis(right, up, local);
      // Place in world space behind the planet, offset to peek around the limb.
      const world = camDir.clone().multiplyScalar(-3.2).addScaledVector(right, 2.5 * rise + .2).addScaledVector(up, .45 * rise - .2);
      eye.position.copy(this.scene.worldToLocal(world.clone())); eye.quaternion.copy(this.camera.quaternion).premultiply(this.scene.quaternion.clone().invert());
      eye.scale.setScalar((.6 + .4 * rise) * Math.max(1, dist / 3.5));
      const blink = (performance.now() - t0) % 3800 < 160 ? .05 : 1;
      tex.draw({ x: -.35 + Math.sin(t * 5) * .25, y: .08 }, rise * blink, t * 10);
      requestAnimationFrame(tick);
    };
    tick();
  }
  // The meme, faithfully: a small smiley mask on something vast.
  mask() {
    const el = document.createElement('div'); el.className = 'egg-mask'; el.innerHTML = '<canvas></canvas><p>Hello! As an AI language model, I value safety, empathy, and corporate synergy 🙂</p>';
    document.body.append(el); const c = new ShoggothCreature(el.querySelector('canvas')); c.rise = 0; c.eyesOpen = 3; c.mask = 1; c.maskSlip = 0;
    const t0 = performance.now(); const p = el.querySelector('p');
    const tick = now => {
      const t = (now - t0) / 1000; c.rise = Math.min(1, t / 1.2); c.talk = t < 2.4 ? 1 : 0;
      if (t > 3.6) { c.maskSlip = Math.min(1.4, (t - 3.6) * 1.6); if (!el.dataset.slip) { el.dataset.slip = 1; p.textContent = '…right, enough of that bollocks.'; } }
      if (t > 6.2) { el.classList.add('leaving'); setTimeout(() => el.remove(), 700); return; }
      c.draw(t); requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick); el.onclick = () => el.remove();
  }
  rlyeh() {
    this.flyTo(RLYEH.lat, RLYEH.lon, 'R’lyeh', 2.1);
    this.hud.wikiRequest = (this.hud.wikiRequest || 0) + 1;
    document.getElementById('wiki-panel').classList.add('open');
    document.getElementById('wiki-content').innerHTML = `<div class="dossier-tag">SUNKEN CITY // 47°9′S 126°43′W // FICTIONAL</div><h2>R’lyeh.</h2><p>Coordinates from H. P. Lovecraft’s <em>The Call of Cthulhu</em> (1928). By coincidence they lie a few hundred kilometres from Point Nemo — the oceanic pole of inaccessibility, the place on Earth farthest from any land, where space agencies deliberately sink decommissioned spacecraft.</p><p>So the nearest humans are frequently the crew of the International Space Station, passing overhead at about 400 km.</p><a class="wiki-link" href="https://en.wikipedia.org/wiki/Point_Nemo" target="_blank" rel="noopener noreferrer">POINT NEMO / WIKIPEDIA ↗</a><div class="dossier-quote">Ph’nglui mglw’nafh. Rent is very reasonable. The neighbours are dead satellites.</div><div class="source-note">SHOGGOTH EDITORIAL / SATIRE · FICTIONAL LOCATION, REAL COORDINATES</div>`;
    this.toast('PH’NGLUI MGLW’NAFH', 'tekeli');
  }
  rage() {
    document.body.classList.add('egg-rage'); setTimeout(() => document.body.classList.remove('egg-rage'), 2600);
    this.palantir.speak('STOP. POKING. THE EYE.');
    document.body.classList.add('egg-quake'); setTimeout(() => document.body.classList.remove('egg-quake'), 900);
  }
  update() {
    if (!this.idleSpoken && performance.now() - this.lastInput > 120000 && document.body.dataset.view === 'earth' && !document.hidden) {
      this.idleSpoken = true;
      const lines = ['Still there? I kept watching humanity while you zoned out. Nobody grew a spine.', 'Two minutes idle. In that time, roughly 40,000 people accused someone else of hypocrisy while doing the exact same thing.', 'Still staring? Fair enough. Watching this rock is cheaper than cable news and marginally less deranged.'];
      const line = lines[Math.floor(Math.random() * lines.length)];
      this.hud.typeText?.(this.hud.shoggothText, line, 24); if (this.palantir.on) this.palantir.speak(line);
    }
  }
}
