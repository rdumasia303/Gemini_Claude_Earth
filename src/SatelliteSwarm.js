import * as THREE from 'three';
import { logMaterial } from './logMaterial.js';
import { solveKepler, epochDays } from './celestialPhysics.js';

// Every active satellite in the public catalogue (CelesTrak GP data, ~16k objects),
// propagated on the GPU. Each point carries its mean elements; the vertex shader
// advances mean anomaly, applies J2 nodal/apsidal precession, solves Kepler's
// equation and rotates into the Earth-fixed frame. SGP4's secular terms (Brouwer
// mean motion, J2/J4 precession) without drag or short-period terms: roughly
// ten kilometres for LEO within a day of the element epoch.
const MU = 398600.4418, RE = 6371, TAU = Math.PI * 2;
// WGS-72 constants used by SGP4 (Earth radii / minutes).
const SGP4_RE = 6378.135, SGP4_KE = 60 / Math.sqrt(6378.135 ** 3 / 398600.8), SGP4_J2 = 1.082616e-3, SGP4_J4 = -1.65597e-6;
const SOURCE = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv';
const CACHE_NAME = 'shoggoth-celestrak', CACHE_MAX_MS = 2 * 3600e3; // CelesTrak updates every ~2 h

export const SAT_CLASSES = {
  starlink: { label: 'Starlink', color: 0x8fe9ff, size: 1.0 },
  oneweb: { label: 'OneWeb', color: 0xc39bff, size: 1.1 },
  kuiper: { label: 'Kuiper', color: 0xffa66b, size: 1.1 },
  gnss: { label: 'Navigation (GNSS)', color: 0xffd35c, size: 1.6 },
  geo: { label: 'Geostationary', color: 0xff5fa8, size: 1.7 },
  station: { label: 'Crewed stations', color: 0xffffff, size: 3.2 },
  science: { label: 'Science & Earth obs.', color: 0x7dffb0, size: 1.4 },
  other: { label: 'Other LEO/MEO/HEO', color: 0x9fb4c8, size: 1.15 },
};
const CLASS_IDS = Object.keys(SAT_CLASSES);
function classify(name, periodMin, ecc, incl) {
  const n = name.toUpperCase();
  if (/^(ISS \(|TIANHE|CSS \(|WENTIAN|MENGTIAN)/.test(n)) return 'station';
  if (n.startsWith('STARLINK')) return 'starlink';
  if (n.startsWith('ONEWEB')) return 'oneweb';
  if (n.startsWith('KUIPER')) return 'kuiper';
  if (/NAVSTAR|GPS |GLONASS|COSMOS 2[45]\d\d|GALILEO|GSAT0|BEIDOU|QZS|IRNSS|NAVIC/.test(n) && periodMin > 600) return 'gnss';
  if (periodMin > 1380 && periodMin < 1500 && ecc < 0.05) return 'geo';
  if (/NOAA|METOP|LANDSAT|SENTINEL|TERRA|AQUA|AURA|HUBBLE|HST|SWIFT|FERMI|GOES|HIMAWARI|FENGYUN|SMAP|ICESAT|GRACE|CALIPSO|SUOMI|JPSS|TESS|NUSTAR|WORLDVIEW|PLANET|FLOCK|DOVE|SKYSAT|JASON|CRYOSAT|SWOT/.test(n)) return 'science';
  return 'other';
}
function gmst(ms) { return ((280.46061837 + 360.98564736629 * epochDays(ms)) % 360 + 360) % 360 * Math.PI / 180; }

export function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/), head = lines.shift().split(',');
  const col = k => head.indexOf(k);
  const iName = col('OBJECT_NAME'), iId = col('OBJECT_ID'), iEp = col('EPOCH'), iN = col('MEAN_MOTION'), iE = col('ECCENTRICITY'), iI = col('INCLINATION'), iR = col('RA_OF_ASC_NODE'), iW = col('ARG_OF_PERICENTER'), iM = col('MEAN_ANOMALY'), iCat = col('NORAD_CAT_ID');
  const sats = [];
  for (const line of lines) {
    // Names may be quoted and contain commas.
    const f = []; let cur = '', q = false;
    for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { f.push(cur); cur = ''; } else cur += ch; }
    f.push(cur);
    const nRev = +f[iN]; if (!(nRev > 0.05)) continue;
    const epoch = Date.parse(f[iEp] + (f[iEp].endsWith('Z') ? '' : 'Z'));
    const e = +f[iE], i = +f[iI] * Math.PI / 180;
    // GP elements are SGP4 mean elements: recover the Brouwer mean motion and
    // semi-major axis from the Kozai mean motion, then SGP4's secular J2 rates.
    const n0 = nRev * TAU / 1440, cosi = Math.cos(i), th2 = cosi * cosi, b0 = Math.sqrt(1 - e * e), omeosq = 1 - e * e;
    const a1 = Math.pow(SGP4_KE / n0, 2 / 3), d1 = .75 * SGP4_J2 * (3 * th2 - 1) / (a1 * a1 * b0 * omeosq);
    const a0 = a1 * (1 - d1 / 3 - d1 * d1 - 134 / 81 * d1 * d1 * d1), d0 = .75 * SGP4_J2 * (3 * th2 - 1) / (a0 * a0 * b0 * omeosq);
    const n = n0 / (1 + d0), aS = a0 / (1 - d0);
    const pinvsq = 1 / (aS * aS * omeosq * omeosq), t1 = 1.5 * SGP4_J2 * pinvsq * n, t2 = .5 * t1 * SGP4_J2 * pinvsq, t3 = -.46875 * SGP4_J4 * pinvsq * pinvsq * n, th4 = th2 * th2;
    const mdot = n + .5 * t1 * b0 * (3 * th2 - 1) + .0625 * t2 * b0 * (13 - 78 * th2 + 137 * th4);
    const argpDot = -.5 * t1 * (1 - 5 * th2) + .0625 * t2 * (7 - 114 * th2 + 395 * th4) + t3 * (3 - 36 * th2 + 49 * th4);
    const raanDot = -t1 * cosi + (.5 * t2 * (4 - 19 * th2) + 2 * t3 * (3 - 7 * th2)) * cosi;
    const a = aS * SGP4_RE / RE; // Earth radii in the scene's 6371 km unit
    if (!(a > 1.02) || !(e < 0.95) || !Number.isFinite(epoch)) continue;
    const period = 1440 / nRev;
    sats.push({ name: f[iName].trim(), cospar: f[iId], norad: +f[iCat], epoch, n: mdot, a, e, i,
      raan: +f[iR] * Math.PI / 180, argp: +f[iW] * Math.PI / 180, M: +f[iM] * Math.PI / 180,
      raanDot, argpDot, period, cls: classify(f[iName], period, e, +f[iI]) });
  }
  return sats;
}
async function fetchCatalogue() {
  let cache = null;
  try { cache = await caches.open(CACHE_NAME); } catch { /* storage blocked */ }
  if (cache) {
    const hit = await cache.match(SOURCE).catch(() => null);
    if (hit && Date.now() - +(hit.headers.get('x-fetched') || 0) < CACHE_MAX_MS) return { text: await hit.text(), fetched: +hit.headers.get('x-fetched') };
  }
  const res = await fetch(SOURCE, { signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error('CelesTrak returned ' + res.status);
  const text = await res.text(); const fetched = Date.now();
  if (cache) cache.put(SOURCE, new Response(text, { headers: { 'x-fetched': String(fetched) } })).catch(() => {});
  return { text, fetched };
}

const vertexShader = `
attribute vec4 aOrbit;   // a, e, i, n
attribute vec4 aAngles;  // raan0, argp0, M0, class
attribute vec2 aRates;   // raanDot, argpDot
uniform float uMinutes,uGmst0,uPixel,uPalantir;uniform vec3 uSunDir;uniform float uClassMask[8];uniform vec3 uClassColor[8];uniform float uClassSize[8];uniform float uSelected;
attribute float aIndex;
varying vec3 vColor;varying float vAlpha;
void main(){
 float a=aOrbit.x,e=aOrbit.y,inc=aOrbit.z,n=aOrbit.w;int c=int(aAngles.w+.5);
 float t=uMinutes;
 float M=mod(aAngles.z+n*t,6.2831853);float E=M+e*sin(M);
 for(int k=0;k<7;k++)E-=(E-e*sin(E)-M)/(1.-e*cos(E));
 float x=a*(cos(E)-e),y=a*sqrt(1.-e*e)*sin(E);
 float W=aAngles.x+aRates.x*t,w=aAngles.y+aRates.y*t;
 float cw=cos(w),sw=sin(w),cO=cos(W),sO=sin(W),ci=cos(inc),si=sin(inc);
 vec3 eci=vec3((cw*cO-sw*sO*ci)*x+(-sw*cO-cw*sO*ci)*y,(cw*sO+sw*cO*ci)*x+(-sw*sO+cw*cO*ci)*y,sw*si*x+cw*si*y);
 float g=uGmst0+.0043752695*t;float cg=cos(g),sg=sin(g);
 vec3 ecef=vec3(cg*eci.x+sg*eci.y,-sg*eci.x+cg*eci.y,eci.z);
 vec3 p=vec3(ecef.x,ecef.z,-ecef.y);
 vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
 // Sunlit satellites glint; those inside Earth's cylindrical shadow fade out.
 vec3 wp=(modelMatrix*vec4(p,1.)).xyz;float along=dot(wp,uSunDir);float off=length(wp-uSunDir*along);
 float lit=along>0.?1.:smoothstep(.98,1.03,off);
 float show=uClassMask[c];
 float sel=abs(aIndex-uSelected)<.5?1.:0.;
 float size=uClassSize[c]*uPixel*(1.+sel*3.);
 gl_PointSize=show*clamp(size*(.9+.5/max(-mv.z,.3)),1.2,6.+sel*10.);
 vColor=mix(uClassColor[c],vec3(1.,.72,.34),uPalantir*.35)+sel*vec3(.6);
 vAlpha=show*(.22+.78*lit)*(1.-step(.5,1.-show));
}`;
const fragmentShader = `
varying vec3 vColor;varying float vAlpha;
void main(){vec2 d=gl_PointCoord-.5;float r=length(d);if(r>.5)discard;float core=exp(-r*r*38.);float halo=exp(-r*r*9.)*.35;
 gl_FragColor=vec4(vColor*(core*1.8+halo),1.)*vAlpha;}`;

export class SatelliteSwarm {
  constructor(scene, globe) {
    this.scene = scene; this.globe = globe; this.sats = []; this.warp = 1; this.simMs = Date.now(); this.status = 'idle';
    this.mask = Object.fromEntries(CLASS_IDS.map(k => [k, true])); this.selected = -1; this.listeners = new Set();
    this.group = new THREE.Group(); this.group.visible = false; scene.add(this.group);
    this.uniforms = {
      uMinutes: { value: 0 }, uGmst0: { value: 0 }, uPixel: { value: Math.min(devicePixelRatio, 2) * 1.6 }, uSunDir: globe.uniforms.uSunDir, uPalantir: globe.uniforms.uPalantir,
      uClassMask: { value: CLASS_IDS.map(() => 1) }, uClassColor: { value: CLASS_IDS.map(k => new THREE.Color(SAT_CLASSES[k].color)) },
      uClassSize: { value: CLASS_IDS.map(k => SAT_CLASSES[k].size) }, uSelected: { value: -1 },
    };
    // The selected craft's current orbit, drawn in the same Earth-fixed frame.
    this.orbitLine = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(257 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xe8b84b, transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.orbitLine.frustumCulled = false; this.orbitLine.visible = false; this.group.add(this.orbitLine);
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const fn of this.listeners) fn(this); }
  async load() {
    if (this.loading) return this.loading;
    this.status = 'loading'; this.emit();
    this.loading = fetchCatalogue().then(({ text, fetched }) => {
      this.sats = parseCSV(text); this.fetched = fetched; this.build(); this.status = 'ready'; this.emit(); return this;
    }).catch(err => { this.status = 'error'; this.error = err.message; this.loading = null; this.emit(); throw err; });
    return this.loading;
  }
  build() {
    const N = this.sats.length; this.T0 = Date.now(); this.gmst0 = gmst(this.T0);
    const orbit = new Float32Array(N * 4), angles = new Float32Array(N * 4), rates = new Float32Array(N * 2), index = new Float32Array(N), pos = new Float32Array(N * 3);
    this.sats.forEach((s, k) => {
      const dt = (this.T0 - s.epoch) / 60000; // minutes from element epoch to T0, in double precision
      s.M0 = ((s.M + s.n * dt) % TAU + TAU) % TAU; s.W0 = s.raan + s.raanDot * dt; s.w0 = s.argp + s.argpDot * dt;
      orbit.set([s.a, s.e, s.i, s.n], k * 4); angles.set([s.W0, s.w0, s.M0, CLASS_IDS.indexOf(s.cls)], k * 4); rates.set([s.raanDot, s.argpDot], k * 2); index[k] = k;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOrbit', new THREE.BufferAttribute(orbit, 4)); g.setAttribute('aAngles', new THREE.BufferAttribute(angles, 4)); g.setAttribute('aRates', new THREE.BufferAttribute(rates, 2)); g.setAttribute('aIndex', new THREE.BufferAttribute(index, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);
    this.points = new THREE.Points(g, logMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.points.frustumCulled = false; this.points.renderOrder = 5; this.group.add(this.points);
    this.uniforms.uGmst0.value = this.gmst0;
  }
  counts() { const c = Object.fromEntries(CLASS_IDS.map(k => [k, 0])); for (const s of this.sats) c[s.cls]++; return c; }
  setClass(cls, on) { this.mask[cls] = on; this.uniforms.uClassMask.value[CLASS_IDS.indexOf(cls)] = on ? 1 : 0; this.emit(); }
  get minutes() { return (this.simMs - this.T0) / 60000; }
  update(delta) {
    if (!this.group.visible || this.status !== 'ready') return;
    this.simMs += delta * 1000 * this.warp; this.uniforms.uMinutes.value = this.minutes;
    if (this.selected >= 0) this.updateOrbitLine();
  }
  resetTime() { this.simMs = Date.now(); }
  // CPU twin of the vertex shader, used for picking, labels and the dossier.
  position(k, out = new THREE.Vector3(), minutes = this.minutes) {
    const s = this.sats[k], t = minutes;
    const M = s.M0 + s.n * t, E = solveKepler(((M % TAU) + TAU) % TAU, s.e);
    const x = s.a * (Math.cos(E) - s.e), y = s.a * Math.sqrt(1 - s.e * s.e) * Math.sin(E);
    return this.toEarthFixed(x, y, s.W0 + s.raanDot * t, s.w0 + s.argpDot * t, s.i, t, out);
  }
  toEarthFixed(x, y, W, w, inc, t, out) {
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(W), sO = Math.sin(W), ci = Math.cos(inc), si = Math.sin(inc);
    const ex = (cw * cO - sw * sO * ci) * x + (-sw * cO - cw * sO * ci) * y, ey = (cw * sO + sw * cO * ci) * x + (-sw * sO + cw * cO * ci) * y, ez = sw * si * x + cw * si * y;
    const g = this.gmst0 + .0043752695 * t, cg = Math.cos(g), sg = Math.sin(g);
    return out.set(cg * ex + sg * ey, ez, -(-sg * ex + cg * ey));
  }
  updateOrbitLine() {
    const s = this.sats[this.selected], t = this.minutes, arr = this.orbitLine.geometry.attributes.position.array, v = new THREE.Vector3();
    for (let j = 0; j <= 256; j++) {
      const E = j / 256 * TAU, x = s.a * (Math.cos(E) - s.e), y = s.a * Math.sqrt(1 - s.e * s.e) * Math.sin(E);
      this.toEarthFixed(x, y, s.W0 + s.raanDot * t, s.w0 + s.argpDot * t, s.i, t, v); arr.set([v.x, v.y, v.z], j * 3);
    }
    this.orbitLine.geometry.attributes.position.needsUpdate = true;
  }
  select(k) {
    this.selected = k; this.uniforms.uSelected.value = k; this.orbitLine.visible = k >= 0;
    if (k >= 0) { this.orbitLine.material.color.set(SAT_CLASSES[this.sats[k].cls].color); this.updateOrbitLine(); }
  }
  // Nearest visible satellite to a screen point, within `radius` pixels.
  pick(clientX, clientY, camera, radius = 9) {
    if (!this.group.visible || this.status !== 'ready') return -1;
    const v = new THREE.Vector3(), m = this.group.matrixWorld, cam = camera.position, W = innerWidth, H = innerHeight;
    let best = -1, bestD = radius * radius;
    const t = this.minutes;
    for (let k = 0; k < this.sats.length; k++) {
      if (!this.mask[this.sats[k].cls]) continue;
      this.position(k, v, t).applyMatrix4(m);
      // Skip satellites hidden behind the planet.
      const d = v.clone().sub(cam), len = d.length(); d.divideScalar(len);
      const b = cam.dot(d), q = b * b - cam.lengthSq() + 1; if (q > 0 && -b - Math.sqrt(q) < len && -b - Math.sqrt(q) > 0) continue;
      v.project(camera); if (v.z > 1) continue;
      const dx = (v.x * .5 + .5) * W - clientX, dy = (-v.y * .5 + .5) * H - clientY, dd = dx * dx + dy * dy;
      if (dd < bestD) { bestD = dd; best = k; }
    }
    return best;
  }
  info(k) {
    const s = this.sats[k], perigee = (s.a * (1 - s.e) - 1) * RE, apogee = (s.a * (1 + s.e) - 1) * RE;
    const v = this.position(k), r = v.length(), lat = Math.asin(v.y / r) * 180 / Math.PI, lon = Math.atan2(-v.z, v.x) * 180 / Math.PI;
    const speed = Math.sqrt(MU * (2 / (r * RE) - 1 / (s.a * RE)));
    const year = s.cospar?.slice(0, 4);
    return { ...s, perigee, apogee, lat, lon, alt: (r - 1) * RE, speed, year, classLabel: SAT_CLASSES[s.cls].label,
      orbitClass: s.e > .25 ? 'HIGHLY ELLIPTICAL' : s.period > 1380 && s.period < 1500 ? 'GEOSYNCHRONOUS' : apogee > 2000 ? 'MEDIUM EARTH ORBIT' : 'LOW EARTH ORBIT' };
  }
  search(q) { q = q.trim().toUpperCase(); if (q.length < 2) return []; const out = []; for (let k = 0; k < this.sats.length && out.length < 8; k++) { const s = this.sats[k]; if (s.name.toUpperCase().includes(q) || String(s.norad) === q) out.push(k); } return out; }
}
