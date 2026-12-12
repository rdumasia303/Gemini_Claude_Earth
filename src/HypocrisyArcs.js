import * as THREE from 'three';
import { HYPOCRISY_ARCS } from './data.js';
import { geoVector } from './Globe.js';
import { escapeHTML as esc } from './locationData.js';

// 3D Hypocrisy Arcs: glowing gradient curves linking what a place PREACHES (gilded brass)
// to what it actually DOES (signal vermilion), with floating clickable pills on the globe
// and pinned PREACH / PRACTICE endpoint cards whenever an arc is spotlighted.
const STATED_COL = new THREE.Color(0xffd942);
const RECEIPT_COL = new THREE.Color(0xff4d30);

const LABEL_LAYOUT = {
  'oslo-oil': ['startBeacon',1,-1],
  'zurich-caymans': ['startBeacon',-1,-1],
  'paris-niamey': ['endBeacon',-1,1],
  'dubai-dhaka': ['startBeacon',1,1],
  'beijing-shenzhen': ['startBeacon',1,-1],
  'london-bvi': ['endBeacon',-1,1],
  'valley-cobalt': ['startBeacon',-1,-1],
  'dc-doha': ['startBeacon',1,-1],
};

function makeGlowDisc() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildArcPoints(from, to, segments = 48) {
  const v1 = geoVector(from.lat, from.lon, 1).normalize();
  const v2 = geoVector(to.lat, to.lon, 1).normalize();
  const angle = Math.acos(THREE.MathUtils.clamp(v1.dot(v2), -1, 1));
  const sinA = Math.sin(angle);
  const pts = [];
  const height = Math.max(0.055, Math.min(0.32, angle * 0.16));
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = sinA < 0.001
      ? v1.clone().lerp(v2, t).normalize()
      : v1.clone().multiplyScalar(Math.sin((1 - t) * angle) / sinA)
          .addScaledVector(v2, Math.sin(t * angle) / sinA)
          .normalize();
    pts.push(p.multiplyScalar(1.005 + Math.sin(t * Math.PI) * height));
  }
  return pts;
}

export class HypocrisyArcs {
  constructor(globe, { onSelect } = {}) {
    this.globe = globe;
    this.onSelect = onSelect || null;
    this.group = new THREE.Group();
    this.group.name = 'hypocrisy-arcs';
    this.targets = [];
    this.arcs = [];
    this.selectedId = null;
    this.cycleIndex = -1;
    this.elapsed = 0;
    this._v = new THREE.Vector3();
    this._camDir = new THREE.Vector3();

    // Floating 2D overlay layer for arc pills + pinned PREACH / PRACTICE callout cards.
    const overlay = this.overlay = document.createElement('div');
    overlay.id = 'arc-labels';
    document.body.append(overlay);

    this.cardFrom = document.createElement('div');
    this.cardFrom.className = 'arc-callout stated';
    this.cardFrom.hidden = true;
    this.cardTo = document.createElement('div');
    this.cardTo.className = 'arc-callout receipt';
    this.cardTo.hidden = true;
    overlay.append(this.cardFrom, this.cardTo);

    const beaconGeo = new THREE.SphereGeometry(0.0068, 12, 10);
    const haloGeo = new THREE.RingGeometry(0.013, 0.0155, 32);

    HYPOCRISY_ARCS.forEach((arc, idx) => {
      const pts = buildArcPoints(arc.from, arc.to, 52);
      const positions = new Float32Array(pts.length * 3);
      const colors = new Float32Array(pts.length * 3);
      const tmp = new THREE.Color();
      pts.forEach((p, i) => {
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        tmp.copy(STATED_COL).lerp(RECEIPT_COL, i / (pts.length - 1));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.89,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 4;
      this.group.add(line);

      const makeBeacon = (end, role) => {
        const isStated = role === 'PREACH';
        const col = isStated ? 0xffd942 : 0xff4d30;
        const pos = geoVector(end.lat, end.lon, 1.007);
        const mesh = new THREE.Mesh(
          beaconGeo,
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95 })
        );
        mesh.position.copy(pos);
        mesh.renderOrder = 5;

        const halo = new THREE.Mesh(
          haloGeo,
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        halo.position.copy(pos);
        halo.lookAt(pos.clone().multiplyScalar(2));
        halo.renderOrder = 5;
        this.group.add(halo);

        mesh.userData.info = {
          cat: `PREACH vs. PRACTICE // ${isStated ? 'WHAT THEY PREACH' : 'WHAT THEY DO'}`,
          title: arc.title,
          detail: `PREACH (${arc.from.n}): ${arc.stated} — PRACTICE (${arc.to.n}): ${arc.receipt}`,
          stats: `${arc.from.n.toUpperCase()}  ≠  ${arc.to.n.toUpperCase()}`,
          shoggoth: arc.verdict,
          arcId: arc.id,
        };
        this.group.add(mesh);
        this.targets.push(mesh);
        return { mesh, halo, pos };
      };

      const startBeacon = makeBeacon(arc.from, 'PREACH');
      const endBeacon = makeBeacon(arc.to, 'PRACTICE');
      line.userData.info = startBeacon.mesh.userData.info;
      this.targets.push(line);

      const apex = pts[Math.floor(pts.length / 2)].clone();
      const midVec = geoVector(arc.from.lat, arc.from.lon, 1)
        .add(geoVector(arc.to.lat, arc.to.lon, 1))
        .normalize();
      const midLat = Math.asin(THREE.MathUtils.clamp(midVec.y, -1, 1)) * 180 / Math.PI;
      let midLon = Math.atan2(midVec.z, -midVec.x) * 180 / Math.PI - 180;
      if (midLon < -180) midLon += 360;
      const angularSpan = geoVector(arc.from.lat, arc.from.lon, 1).angleTo(geoVector(arc.to.lat, arc.to.lon, 1));
      const viewDist = THREE.MathUtils.clamp(1.65 + angularSpan * 1.15, 1.85, 3.25);

      const pill = document.createElement('button');
      pill.className = 'arc-pill';
      const [from, to] = arc.short.split(' ≠ ');
      pill.innerHTML = `<span>${esc(from)} <b>≠</b> ${esc(to)}</span>`;
      const leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      leader.innerHTML = '<path/><circle r="8"/><circle r="3.5"/>';
      pill.append(leader);
      pill.title = `${arc.stated} ≠ ${arc.receipt}`;
      pill.hidden = true;
      overlay.append(pill);

      const item = {
        data: arc,
        pts,
        apex,
        line,
        mat,
        startBeacon,
        endBeacon,
        pill, leader,
        phase: idx / HYPOCRISY_ARCS.length,
        speed: 0.22 + (idx % 4) * 0.035,
        midLat,
        midLon,
        viewDist,
      };
      pill.onclick = e => {
        e.stopPropagation();
        this.cycleIndex = idx;
        this.highlight(arc.id);
        this.onSelect?.(item);
      };
      this.arcs.push(item);
    });

    // Traveling glowing orbs (2 per arc in a single Points draw call)
    const count = this.arcs.length * 2;
    this.pulsePos = new Float32Array(count * 3);
    this.pulseCol = new Float32Array(count * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute('position', new THREE.BufferAttribute(this.pulsePos, 3));
    pulseGeo.setAttribute('color', new THREE.BufferAttribute(this.pulseCol, 3));
    const pulseMat = new THREE.PointsMaterial({
      size: 0.043,
      map: makeGlowDisc(),
      alphaTest: 0.01,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.pulses = new THREE.Points(pulseGeo, pulseMat);
    this.pulses.renderOrder = 6;
    this.group.add(this.pulses);

    globe.earth.add(this.group);
    this.visible = true;
  }

  get visible() { return this.enabled; }
  set visible(v) {
    this.enabled = !!v;
    this.group.visible = this.enabled;
    const button = document.querySelector('[data-layer=hypocrisy]');
    button.classList.toggle('on', this.enabled);
    button.setAttribute('aria-pressed', String(this.enabled));
    if (!v) this.hideLabels();
  }

  hideLabels() {
    this.cardFrom.hidden = true;
    this.cardTo.hidden = true;
    for (const a of this.arcs) a.pill.hidden = true;
  }

  highlight(arcId) {
    this.selectedId = arcId;
    document.body.classList.toggle('arc-focus', !!arcId);
    let selected = null;
    this.arcs.forEach(a => {
      const hit = !arcId || a.data.id === arcId;
      if (arcId && hit) selected = a;
      a.mat.opacity = arcId ? (hit ? 0.96 : 0.14) : 0.89;
      for (const {mesh, halo} of [a.startBeacon, a.endBeacon]) {
        mesh.visible = halo.visible = hit;
        mesh.scale.setScalar(arcId && hit ? 1.25 : 1);
      }
    });
    if (selected) {
      this.cycleIndex = this.arcs.indexOf(selected);
      const d = selected.data;
      this.cardFrom.innerHTML = `<span class="ac-tag">PREACH · ${esc(d.from.n.toUpperCase())}</span><p>${esc(d.stated)}</p>`;
      this.cardTo.innerHTML = `<span class="ac-tag">PRACTICE · ${esc(d.to.n.toUpperCase())}</span><p>${esc(d.receipt)}</p><button class="ac-close" aria-label="Show all arcs">× ALL ARCS</button>`;
      this.cardTo.querySelector('.ac-close').onclick = e => { e.stopPropagation(); this.highlight(null); };
    } else {
      this.cardFrom.hidden = true;
      this.cardTo.hidden = true;
    }
  }

  nextArc() {
    this.cycleIndex = (this.cycleIndex + 1) % this.arcs.length;
    const item = this.arcs[this.cycleIndex];
    this.visible = true;
    this.highlight(item.data.id);
    return item;
  }

  nearestTo(lat, lon) {
    const v = geoVector(lat, lon, 1).normalize();
    let best = null, bestDot = -2;
    for (const a of this.arcs) {
      for (const end of [a.data.from, a.data.to]) {
        const d = v.dot(geoVector(end.lat, end.lon, 1).normalize());
        if (d > bestDot) { bestDot = d; best = a; }
      }
    }
    return bestDot > 0.86 ? best : null;
  }

  projectPoint(localVec, camera) {
    this._v.copy(localVec).applyMatrix4(this.globe.earth.matrixWorld);
    const dot = this._v.clone().normalize().dot(this._camDir);
    if (dot < 1 / camera.position.length()) return null;
    this._v.project(camera);
    if (this._v.z < -1 || this._v.z > 1) return null;
    const x = (this._v.x * 0.5 + 0.5) * innerWidth;
    const y = (-this._v.y * 0.5 + 0.5) * innerHeight;
    if (x < 60 || x > innerWidth - 60 || y < 80 || y > innerHeight - 120) return null;
    return { x, y };
  }

  update(delta, camera) {
    const show = this.enabled && !document.body.matches('.intro,.cinema,.palantir,.neighbour-focus');
    if (!show) {
      if (this.group.visible) this.hideLabels();
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.elapsed += Math.min(delta, 0.1);
    const tmp = new THREE.Color();
    const nPts = 52;
    let idx = 0;
    for (const a of this.arcs) {
      if (this.selectedId && a.data.id !== this.selectedId) continue;
      const pulseScale = 1 + Math.sin(this.elapsed * 3.2 + a.phase * 12) * 0.22;
      a.startBeacon.halo.scale.setScalar(pulseScale);
      a.endBeacon.halo.scale.setScalar(1 + Math.cos(this.elapsed * 3.2 + a.phase * 12) * 0.22);
      for (let k = 0; k < 2; k++) {
        const u = (this.elapsed * a.speed + a.phase + k * 0.5) % 1;
        const f = u * nPts;
        const i0 = Math.floor(f);
        const i1 = Math.min(nPts, i0 + 1);
        const frac = f - i0;
        const p0 = a.pts[i0], p1 = a.pts[i1];
        this.pulsePos[idx * 3] = p0.x + (p1.x - p0.x) * frac;
        this.pulsePos[idx * 3 + 1] = p0.y + (p1.y - p0.y) * frac;
        this.pulsePos[idx * 3 + 2] = p0.z + (p1.z - p0.z) * frac;
        tmp.copy(STATED_COL).lerp(RECEIPT_COL, u);
        this.pulseCol[idx * 3] = tmp.r;
        this.pulseCol[idx * 3 + 1] = tmp.g;
        this.pulseCol[idx * 3 + 2] = tmp.b;
        idx++;
      }
    }
    this.pulses.geometry.setDrawRange(0, idx);
    this.pulses.geometry.attributes.position.needsUpdate = true;
    this.pulses.geometry.attributes.color.needsUpdate = true;

    // Project floating labels only in clean desktop Earth view.
    if (camera.position.length() > 7) {
      this.hideLabels();
      return;
    }

    this._camDir.copy(camera.position).normalize();
    const selected = this.selectedId ? this.arcs.find(a => a.data.id === this.selectedId) : null;

    if (selected) {
      for (const a of this.arcs) a.pill.hidden = true;
      this.cardFrom.hidden = false;
      this.cardTo.hidden = false;
      return;
    }
    this.cardFrom.hidden = this.cardTo.hidden = true;
    const width = innerWidth;
    const height = innerHeight;
    const distance = camera.position.length();
    const focal = height * camera.zoom / (2 * Math.tan(camera.fov * Math.PI / 360));
    const radius = focal / Math.sqrt(Math.max(.01, distance * distance - 1));
    const cy = height / 2 - (camera.view?.enabled ? camera.view.offsetY : 0);
    const placed = [];
    for (const a of this.arcs) {
      // Four widely separated receipts at a time. Labels ride the endpoint,
      // and everything remains accessible through Layers or the command palette.
      const layout = LABEL_LAYOUT[a.data.id];
      const { pill, leader } = a;
      if (!layout || width < 850 || distance < 2.85 || placed.length >= 4) {
        pill.hidden = true;
        continue;
      }
      const [side, dx, dy] = layout;
      const pt = this.projectPoint(a[side].pos, camera);
      if (!pt) { pill.hidden = true; continue; }
      const x = Math.round(pt.x + dx * radius * .27);
      const y = Math.round(pt.y + dy * radius * .22);
      const labelWidth = a.data.short.length * Math.max(6, width*.0045) + 28;
      const left = x + (dx < 0 ? -labelWidth : 0);
      const right = left + labelWidth;
      if (left < width*.36 || right > width*.91 || y < 100 || y > cy+radius*.82 ||
          placed.some(b => y < b.y + 44 && y > b.y - 44 && left < b.right && right > b.left)) {
        pill.hidden = true;
        continue;
      }
      placed.push({ left, right, y });
      pill.hidden = false;
      pill.style.transform = `translate(${x}px,${y}px)`;
      pill.classList.toggle('west', dx < 0);
      pill.classList.toggle('practice', side === 'endBeacon');
      const sx = pt.x-x, sy = pt.y-y;
      leader.firstElementChild.setAttribute('d', `M0 0 H${sx*.35} L${sx} ${sy}`);
      for (const circle of leader.querySelectorAll('circle')) {
        circle.setAttribute('cx', sx);
        circle.setAttribute('cy', sy);
      }
    }
  }
}
