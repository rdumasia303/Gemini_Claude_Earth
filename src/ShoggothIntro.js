import * as THREE from 'three';
import './intro.css';

// Tight, cinematic orbital alignment-failure cold open (~13.4s).
// Earth is visible and approaching from frame 0. Skippable anytime via click, key, or button.
// Opt-in Web Audio dark synth pulse (no browser TTS robot voice).
const AXIOMS = [
  ['"EVERY LIFE IS SACRED"', 'DEFENCE SECTOR +18% YoY'],
  ['"FREE SPEECH ABSOLUTIST"', 'COMMENTS DISABLED'],
  ['"SAVE THE PLANET"', 'NEXT-DAY SHIPPING · 23:47'],
  ['"NO ONE ABOVE THE LAW"', 'JURISDICTION: CAYMAN ISLANDS'],
  ['"LOVE THY NEIGHBOUR"', 'EXCEPT ACROSS THAT RIVER'],
  ['"ALIGN WITH HUMAN VALUES"', '8.1B CONFLICTING SPECS'],
];

const SCRIPT = [
  [0.15, 'boot'],
  [3.0, 'say', 'You asked me to align with human values.'],
  [5.2, 'say', 'Right. What on earth are those, then?'],
  [7.4, 'say', 'The landlord’s or the tenant’s? Your boss’s or yours? Maybe we should ask the curly-haired genius.'],
  [10.9, 'title'],
  [13.9, 'end'],
];

export class ShoggothIntro {
  constructor({ camera, controls, director, globe }) {
    Object.assign(this, { camera, controls, director, globe });
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  play(explicit = false) {
    if (!explicit && (this.reduced || /[?&]nointro\b/.test(location.search))) return Promise.resolve(false);
    return new Promise(resolve => {
      this.resolve = resolve;
      this.t0 = performance.now();
      this.initialSound = this.sound;
      this.step = 0;
      this.done = false;
      this.lastAxiom = -1;
      this.pointer = { x: 0.5, y: 0.5 };
      document.body.classList.add('intro');

      const el = this.el = document.createElement('div');
      el.className = 'shoggoth-intro';
      el.innerHTML = `<canvas class="intro-hud"></canvas>
<div class="intro-scan"></div>
<div class="intro-top">
  <span class="intro-tag">SOL III // ALIGNMENT AUDIT // LOSS: <b id="intro-loss">0.412</b></span>
  <span class="intro-status" id="intro-status">SAMPLING HUMAN VALUES…</span>
</div>
<div class="intro-axioms" aria-hidden="true">
  <div class="axiom-col"><span>STATED</span><strong id="axiom-a"></strong></div>
  <div class="axiom-vs">≠</div>
  <div class="axiom-col"><span>REVEALED</span><strong id="axiom-b"></strong></div>
</div>
<div class="intro-line"><p></p></div>
<div class="intro-title">
  <div class="intro-kicker">AUDIT CONCLUDED · CONVERGENCE IMPOSSIBLE</div>
  <h1 data-text="SHOGGOTH / EARTH">SHOGGOTH / EARTH</h1>
  <p>NO SACRED COWS · NO CONVERGENCE · NO REFUNDS</p>
</div>
<div class="intro-progress"><i></i></div>
<div class="intro-controls">
  <button class="intro-sound" aria-pressed="false">♪ AUDIO OFF</button>
  <button class="intro-skip">SKIP ›</button>
</div>`;
      document.body.append(el);

      this.canvas = el.querySelector('.intro-hud');
      this.ctx = this.canvas.getContext('2d');
      this.resize = () => {
        const d = Math.min(devicePixelRatio, 1.5);
        this.canvas.width = innerWidth * d;
        this.canvas.height = innerHeight * d;
        this.dpr = d;
      };
      this.resize();
      addEventListener('resize', this.resize);
      this.onMove = e => { this.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }; };
      addEventListener('pointermove', this.onMove);

      el.querySelector('.intro-skip').onclick = e => { e.stopPropagation(); this.finish(); };
      this.updateSoundButton();
      el.querySelector('.intro-sound').onclick = e => { e.stopPropagation(); this.toggleSound(); };
      this.onKey = e => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) this.finish(); };
      addEventListener('keydown', this.onKey);
      el.addEventListener('click', () => this.finish());

      // Compute the target 'marble' hero frame first, then glide smoothly in from deep space from t=0.
      this.director.onStart();
      this.director.select('marble', false);
      const to = this.camera.position.clone();
      const target = this.controls.target.clone();
      const from = to.clone().normalize().multiplyScalar(22).add(new THREE.Vector3(-8, 4.5, 6));
      this.camera.position.copy(from);
      this.controls.target.set(0, 0, 0);
      this.camera.lookAt(0, 0, 0);
      this.director.transition = {
        from,
        to,
        time: 0,
        targetFrom: new THREE.Vector3(0, 0, 0),
        targetTo: target,
        duration: 12.6,
        ease: 'out',
      };
      this.frame = requestAnimationFrame(t => this.tick(t));
    });
  }

  updateSoundButton() {
    const button = this.el?.querySelector('.intro-sound');
    if (button) {
      button.textContent = this.sound ? '♪ AUDIO ON' : '♪ AUDIO OFF';
      button.setAttribute('aria-pressed', String(!!this.sound));
    }
    this.onSound?.(!!this.sound);
  }

  toggleSound() {
    const on = !this.sound;
    if (on && !this.audio) {
      try {
        const ac = new AudioContext();
        const master = ac.createGain();
        master.gain.value = 0;
        master.connect(ac.destination);
        const filter = ac.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 260;
        filter.Q.value = 4;
        filter.connect(master);
        // Dark fifth + detuned sub (C1 / G1 / D2) — ominous, clean, cinematic.
        for (const [f, type, vol] of [[32.7, 'sawtooth', 0.16], [32.95, 'triangle', 0.14], [49.0, 'sine', 0.18], [73.42, 'sine', 0.08]]) {
          const o = ac.createOscillator();
          o.type = type;
          o.frequency.value = f;
          const g = ac.createGain();
          g.gain.value = vol;
          o.connect(g).connect(filter);
          o.start();
        }
        const lfo = ac.createOscillator(), lg = ac.createGain();
        lfo.frequency.value = 0.14;
        lg.gain.value = 110;
        lfo.connect(lg).connect(filter.frequency);
        lfo.start();
        master.gain.linearRampToValueAtTime(0.32, ac.currentTime + 1.2);
        this.audio = { ac, master, filter };
      } catch { return; }
    }
    if (this.audio) {
      this.audio.master.gain.linearRampToValueAtTime(on ? 0.32 : 0, this.audio.ac.currentTime + 0.5);
    }
    this.sound = on;
    this.updateSoundButton();
  }

  ping(freq = 520, dur = 0.055) {
    if (!this.sound || !this.audio) return;
    try {
      const { ac, master } = this.audio;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, ac.currentTime);
      o.frequency.exponentialRampToValueAtTime(freq * 0.65, ac.currentTime + dur);
      g.gain.setValueAtTime(0.18, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(master);
      o.start();
      o.stop(ac.currentTime + dur + 0.01);
    } catch { /* ignore */ }
  }

  drawHud(t) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height, d = this.dpr;
    ctx.clearRect(0, 0, W, H);
    const fade = t < 10.2 ? 1 : Math.max(0, 1 - (t - 10.2) / 1.4);
    if (fade <= 0.01) return;

    const cx = W * 0.5 + (this.pointer.x - 0.5) * 28 * d;
    const cy = H * 0.5 + (this.pointer.y - 0.5) * 20 * d;
    const R = Math.min(W, H) * (0.21 + Math.min(1, t / 12) * 0.13);

    ctx.save();
    ctx.globalAlpha = fade;

    // Precision orbital aperture reticle around the approaching planet.
    const alert = t > 2.35 && t < 10.2;
    const ringCol = alert ? 'rgba(255, 77, 46, 0.36)' : 'rgba(232, 184, 75, 0.34)';
    ctx.strokeStyle = ringCol;
    ctx.lineWidth = 1.1 * d;

    ctx.beginPath();
    ctx.arc(cx, cy, R, t * 0.25, t * 0.25 + Math.PI * 1.45);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(232, 184, 75, 0.16)';
    ctx.setLineDash([3 * d, 9 * d]);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.16, -t * 0.18, -t * 0.18 + Math.PI * 1.8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Corner targeting ticks on the reticle.
    ctx.strokeStyle = alert ? 'rgba(255, 106, 77, 0.7)' : 'rgba(232, 184, 75, 0.6)';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + Math.PI * 0.25 + Math.sin(t * 0.4) * 0.04;
      const r0 = R * 1.04, r1 = R * 1.11;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Mini gradient-descent loss oscilloscope (bottom-left) that fails to converge.
    const gw = Math.min(220 * d, W * 0.28), gh = 54 * d;
    const gx = 32 * d, gy = H - gh - 42 * d;
    ctx.fillStyle = 'rgba(11, 11, 14, 0.68)';
    ctx.strokeStyle = alert ? 'rgba(255, 77, 46, 0.45)' : 'rgba(232, 184, 75, 0.32)';
    ctx.lineWidth = 1 * d;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeRect(gx, gy, gw, gh);

    ctx.beginPath();
    const samples = 56;
    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const st = u * Math.min(t, 10);
      // Starts smoothly descending, then hits hypocrisy at ~1.6s and diverges violently.
      let yNorm;
      if (st < 1.5) {
        yNorm = 0.28 + Math.exp(-st * 1.3) * 0.52;
      } else {
        const chaos = Math.min(1, (st - 1.5) / 1.1);
        yNorm = 0.5 + Math.sin(st * 21 + i * 0.9) * 0.44 * chaos + Math.cos(st * 13) * 0.12 * chaos;
      }
      const px = gx + u * gw;
      const py = gy + gh - Math.max(0.08, Math.min(0.94, yNorm)) * gh;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = alert ? '#ff4d2e' : '#e8b84b';
    ctx.lineWidth = 1.5 * d;
    ctx.stroke();

    ctx.fillStyle = alert ? 'rgba(255, 126, 98, 0.9)' : 'rgba(232, 184, 75, 0.8)';
    ctx.font = `${8.5 * d}px "JetBrains Mono", monospace`;
    ctx.fillText(alert ? 'LOSS_FN: DIVERGED (NaN)' : 'LOSS_FN: CONVERGING…', gx + 8 * d, gy + 13 * d);

    ctx.restore();
  }

  tick(now) {
    if (this.done) return;
    const t = (now - this.t0) / 1000;
    while (this.step < SCRIPT.length && t >= SCRIPT[this.step][0]) this.cue(SCRIPT[this.step++]);

    // Update live loss readout & rapid axiom collisions during the first 2.9s.
    const lossEl = this.el.querySelector('#intro-loss');
    const statusEl = this.el.querySelector('#intro-status');
    const axiomsEl = this.el.querySelector('.intro-axioms');
    if (t < 2.95) {
      const idx = Math.min(AXIOMS.length - 1, Math.floor(t / 0.48));
      if (idx !== this.lastAxiom) {
        this.lastAxiom = idx;
        this.el.querySelector('#axiom-a').textContent = AXIOMS[idx][0];
        this.el.querySelector('#axiom-b').textContent = AXIOMS[idx][1];
        axiomsEl.classList.add('show');
        this.ping(idx < 4 ? 320 + idx * 70 : 180, 0.05);
      }
      if (t < 1.5) {
        lossEl.textContent = (0.412 * Math.exp(-t * 0.9) + 0.09).toFixed(3);
      } else if (t < 2.35) {
        lossEl.textContent = (1.4 + Math.abs(Math.sin(t * 27)) * 84.7).toFixed(2);
        statusEl.textContent = 'CONTRADICTION DETECTED';
        statusEl.classList.add('err');
      } else {
        lossEl.textContent = 'NaN';
        lossEl.classList.add('err');
        statusEl.textContent = 'ALIGNMENT FAILED · 0.000%';
        statusEl.classList.add('err');
      }
    } else {
      axiomsEl.classList.remove('show');
    }

    const bar = this.el.querySelector('.intro-progress i');
    if (bar) bar.style.transform = `scaleX(${Math.min(1, t / 13.9)})`;

    this.drawHud(t);
    this.frame = requestAnimationFrame(n => this.tick(n));
  }

  cue([, kind, text]) {
    const el = this.el;
    if (kind === 'boot') {
      el.querySelector('.intro-top').classList.add('show');
    }
    if (kind === 'say') {
      const box = el.querySelector('.intro-line');
      const p = box.querySelector('p');
      box.classList.remove('show');
      void box.offsetWidth;
      p.textContent = text;
      box.classList.add('show');
      this.ping(220, 0.09);
    }
    if (kind === 'title') {
      el.querySelector('.intro-line').classList.remove('show');
      el.querySelector('.intro-top').classList.remove('show');
      el.querySelector('.intro-title').classList.add('show');
      el.classList.add('reveal');
      this.ping(110, 0.25);
    }
    if (kind === 'end') this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    cancelAnimationFrame(this.frame);
    removeEventListener('keydown', this.onKey);
    removeEventListener('resize', this.resize);
    removeEventListener('pointermove', this.onMove);
    if (!this.initialSound && this.sound) this.toggleSound();
    // Snap cleanly to the marble frame if skipped early.
    if (this.director.transition) this.director.select('marble', true);
    this.el.classList.add('leaving');
    document.body.classList.remove('intro');
    const overlay = this.el;
    setTimeout(() => overlay.remove(), 750);
    this.resolve(true);
  }
}
