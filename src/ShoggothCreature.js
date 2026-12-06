// A full-screen procedural Shoggoth for the intro and assorted incidents: a heaving
// protoplasmic mass, tapering tentacles, a crowd of eyes that open in sequence and
// follow the cursor, and a mouth that works while it talks. Canvas 2D, DPR aware.
const rand = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(9127);
export class ShoggothCreature {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.rise = 0; this.eyesOpen = 0; this.talk = 0; this.mask = 0; this.rage = 0; this.pointer = { x: .5, y: .4 };
    this.blobs = Array.from({ length: 20 }, (_, i) => ({ a: rand() * Math.PI * 2, r: .2 + rand() * .75, s: .45 + rand() * .7, sp: .2 + rand() * .6, ph: rand() * 9 }));
    this.tentacles = Array.from({ length: 16 }, (_, i) => ({ base: (i + .5) / 16, len: .28 + rand() * .32, w: .018 + rand() * .02, ph: rand() * 7, sp: .5 + rand() * .8, dir: i < 8 ? -1 : 1 }));
    this.eyes = Array.from({ length: 46 }, (_, i) => {
      const a = i * 2.39996, r = Math.sqrt((i + .6) / 46);
      return { x: Math.cos(a) * r * .46, y: -.08 + Math.sin(a) * r * .3, size: .007 + rand() * rand() * .03 * (1.2 - r * .5), open: .2 + i * .045, blink: rand() * 10, iris: ['#c7f786', '#ffb13d', '#9d7bff', '#5dffb0', '#ff5f5f'][Math.floor(rand() * 5)], slit: rand() > .45 };
    });
    this.resize(); addEventListener('resize', () => this.resize());
    addEventListener('pointermove', e => { this.pointer = { x: e.clientX / innerWidth, y: e.clientY / innerHeight }; });
  }
  resize() { const d = Math.min(devicePixelRatio, 1.25); this.canvas.width = innerWidth * d; this.canvas.height = innerHeight * d; this.dpr = d; }
  draw(t) {
    const { ctx } = this, W = this.canvas.width, H = this.canvas.height, S = Math.min(W, H * 1.5);
    ctx.clearRect(0, 0, W, H);
    if (this.rise <= .001) return;
    const cx = W / 2, cy = H * (1.32 - this.rise * .62), heave = Math.sin(t * .9) * .012 * S;
    // Rim-lit protoplasm: overlapping gradient lobes, iridescent at the edges.
    ctx.save(); ctx.globalCompositeOperation = 'source-over';
    for (const tn of this.tentacles) this.tentacle(ctx, t, tn, cx, cy, S);
    for (const b of this.blobs) {
      const x = cx + Math.cos(b.a + Math.sin(t * b.sp + b.ph) * .25) * b.r * S * .42, y = cy + heave + Math.sin(b.a) * b.r * S * .2 - b.r * S * .08;
      const r = b.s * S * (.17 + .02 * Math.sin(t * 1.3 + b.ph));
      const g = ctx.createRadialGradient(x - r * .3, y - r * .35, r * .05, x, y, r);
      g.addColorStop(0, `rgb(${34 + this.rage * 110},${46 - this.rage * 20},36)`); g.addColorStop(.5, '#111d15'); g.addColorStop(.9, '#060c08'); g.addColorStop(1, 'rgba(6,12,8,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      // Wet specular glints on each lobe.
      ctx.fillStyle = 'rgba(190,255,215,.07)'; ctx.beginPath(); ctx.ellipse(x - r * .35, y - r * .45, r * .32, r * .12, -.5, 0, Math.PI * 2); ctx.fill();
    }
    // Oily sheen.
    const sheen = ctx.createLinearGradient(cx - S * .4, cy - S * .3, cx + S * .4, cy);
    sheen.addColorStop(0, 'rgba(157,123,255,.10)'); sheen.addColorStop(.5, 'rgba(93,255,176,.06)'); sheen.addColorStop(1, 'rgba(255,177,61,.08)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = sheen; ctx.beginPath(); ctx.ellipse(cx, cy + heave, S * .5, S * .3, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    for (const e of this.eyes) this.eye(ctx, t, e, cx, cy + heave, S);
    this.mouth(ctx, t, cx, cy + heave + S * .07, S);
    if (this.mask > 0) this.smiley(ctx, t, cx, cy + heave - S * .02, S);
    ctx.restore();
  }
  tentacle(ctx, t, tn, cx, cy, S) {
    let x = cx + (tn.base - .5) * S * 1.1, y = cy + S * .05, ang = -Math.PI / 2 + tn.dir * .5 + (tn.base - .5) * .6;
    const n = 26, step = tn.len * S / n;
    for (let i = 0; i < n; i++) {
      const k = i / n; ang += Math.sin(t * tn.sp + tn.ph + k * 4) * .12 * (1 + k) - tn.dir * .02;
      x += Math.cos(ang) * step; y += Math.sin(ang) * step;
      const r = tn.w * S * (1 - k * .9);
      ctx.fillStyle = i % 5 === 0 ? '#2c4430' : '#1a2b1f'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      if (i % 4 === 2 && k < .8) { ctx.fillStyle = 'rgba(199,247,134,.25)'; ctx.beginPath(); ctx.arc(x - r * .3, y - r * .3, r * .28, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  eye(ctx, t, e, cx, cy, S) {
    const open = Math.max(0, Math.min(1, (this.eyesOpen - e.open) * 4));
    if (open <= 0) return;
    const blinkPhase = (t + e.blink) % 6.5, blink = blinkPhase < .14 ? Math.abs(blinkPhase - .07) / .07 : 1;
    const x = cx + e.x * S, y = cy + e.y * S, r = e.size * S, h = open * blink;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, Math.max(.04, h));
    ctx.fillStyle = '#020403'; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.62, r * 1.3, 0, 0, Math.PI * 2); ctx.fill();
    const sc = ctx.createRadialGradient(0, -r * .2, r * .1, 0, 0, r * 1.35); sc.addColorStop(0, this.rage ? '#ffcfbf' : '#cfd9ae'); sc.addColorStop(.7, this.rage ? '#a4412c' : '#7c8a5e'); sc.addColorStop(1, '#2b3322');
    ctx.shadowColor = this.rage ? '#ff3b1f' : '#9fdc6a'; ctx.shadowBlur = r * .45;
    ctx.fillStyle = sc; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.35, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.ellipse(0, 0, r * 1.35, r, 0, 0, Math.PI * 2); ctx.clip();
    const lx = (this.pointer.x * innerWidth * this.dpr - x) / S, ly = (this.pointer.y * innerHeight * this.dpr - y) / S, d = Math.hypot(lx, ly) || 1;
    const px = lx / d * Math.min(1, d * 3) * r * .45, py = ly / d * Math.min(1, d * 3) * r * .35;
    const g = ctx.createRadialGradient(px, py, 0, px, py, r * .72); g.addColorStop(0, '#fff6c8'); g.addColorStop(.25, this.rage ? '#ff3b1f' : e.iris); g.addColorStop(1, '#0d1208');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r * .72, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#030503'; ctx.beginPath();
    if (e.slit) ctx.ellipse(px, py, r * .12, r * .6, 0, 0, Math.PI * 2); else ctx.arc(px, py, r * .3 * (1 + this.rage * .4), 0, Math.PI * 2);
    ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(px - r * .22, py - r * .25, r * .12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  mouth(ctx, t, x, y, S) {
    const o = this.talk * (.35 + .65 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3))), w = S * .16, h = S * .006 + o * S * .05;
    ctx.save(); ctx.fillStyle = '#050805'; ctx.strokeStyle = 'rgba(199,247,134,.35)'; ctx.lineWidth = S * .002;
    ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (o > .05) { ctx.fillStyle = '#d8dcc0'; for (let i = -7; i <= 7; i++) { const tx = x + i * w / 8, th = h * .45 * (1 - Math.abs(i) / 9); ctx.beginPath(); ctx.moveTo(tx - w * .04, y - h * .95); ctx.lineTo(tx + w * .04, y - h * .95); ctx.lineTo(tx, y - h * .95 + th); ctx.fill(); ctx.beginPath(); ctx.moveTo(tx - w * .04, y + h * .95); ctx.lineTo(tx + w * .04, y + h * .95); ctx.lineTo(tx, y + h * .95 - th); ctx.fill(); } }
    ctx.restore();
  }
  // The meme: a tiny yellow smiley mask held over the incomprehensible mass.
  smiley(ctx, t, x, y, S) {
    const r = S * .085 * this.mask, slip = Math.max(0, this.maskSlip || 0);
    ctx.save(); ctx.translate(x + slip * S * .05, y + slip * S * .09); ctx.rotate(slip * .5 + Math.sin(t * 2) * .03);
    ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = r * .4; ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#231a05'; ctx.beginPath(); ctx.ellipse(-r * .33, -r * .22, r * .09, r * .15, 0, 0, Math.PI * 2); ctx.ellipse(r * .33, -r * .22, r * .09, r * .15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#231a05'; ctx.lineWidth = r * .09; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, r * .05, r * .52, .2 * Math.PI, .8 * Math.PI); ctx.stroke();
    ctx.strokeStyle = '#8a6a12'; ctx.lineWidth = r * .03; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(-r * 1.6, -r * .2); ctx.moveTo(r, 0); ctx.lineTo(r * 1.6, -r * .2); ctx.stroke();
    ctx.restore();
  }
}
