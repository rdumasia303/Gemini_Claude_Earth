import * as THREE from 'three';
import { HYPOCRISY_ARCS } from './data.js';
import { geoVector } from './Globe.js';
import { escapeHTML as esc } from './locationData.js';

// 3D Hypocrisy Arcs: glowing gradient curves linking what a place PREACHES (gilded brass)
// to what it actually DOES (signal vermilion), with floating clickable pills on the globe
// and pinned PREACH / PRACTICE endpoint cards whenever an arc is spotlighted.
const STATED_COL = new THREE.Color(0xf0c35a);
const RECEIPT_COL = new THREE.Color(0xff4229);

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
    this.beacons = [];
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

    const beaconGeo = new THREE.SphereGeometry(0.0115, 12, 10);
    const haloGeo = new THREE.RingGeometry(0.015, 0.023, 20);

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
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 4;
      this.group.add(line);

      const makeBeacon = (end, role) => {
        const isStated = role === 'PREACH';
        const col = isStated ? 0xf0c35a : 0xff4229;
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
        this.beacons.push(mesh);
        return { mesh, halo, pos };
      };

      const startBeacon = makeBeacon(arc.from, 'PREACH');
      const endBeacon = makeBeacon(arc.to, 'PRACTICE');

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
      pill.innerHTML = `<i></i>${esc(arc.short || arc.title)}`;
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
        pill,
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
      size: 0.055,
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
    this.group.visible = true;
  }

  get visible() { return this.group.visible; }
  set visible(v) {
    this.group.visible = !!v;
    if (!v) this.hideLabels();
  }

  hideLabels() {
    this.cardFrom.hidden = true;
    this.cardTo.hidden = true;
    for (const a of this.arcs) a.pill.hidden = true;
  }

  highlight(arcId) {
    this.selectedId = arcId;
    let selected = null;
    this.arcs.forEach(a => {
      const hit = !arcId || a.data.id === arcId;
      if (arcId && hit) selected = a;
      a.mat.opacity = arcId ? (hit ? 0.96 : 0.14) : 0.62;
      a.startBeacon.mesh.scale.setScalar(arcId && hit ? 1.5 : 1);
      a.endBeacon.mesh.scale.setScalar(arcId && hit ? 1.5 : 1);
    });
    if (selected) {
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
    if (dot < 0.14) return null;
    this._v.project(camera);
    if (this._v.z < -1 || this._v.z > 1) return null;
    const x = (this._v.x * 0.5 + 0.5) * innerWidth;
    const y = (-this._v.y * 0.5 + 0.5) * innerHeight;
    if (x < 60 || x > innerWidth - 60 || y < 80 || y > innerHeight - 120) return null;
    return { x, y };
  }

  update(delta, camera) {
    if (!this.group.visible) return;
    this.elapsed += Math.min(delta, 0.1);
    const tmp = new THREE.Color();
    const nPts = 52;
    let idx = 0;
    for (const a of this.arcs) {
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
    this.pulses.geometry.attributes.position.needsUpdate = true;
    this.pulses.geometry.attributes.color.needsUpdate = true;

    // Project floating labels only in clean desktop Earth view.
    if (!camera || innerWidth <= 900 || document.body.dataset.view !== 'earth' ||
        document.body.classList.contains('intro') || document.body.classList.contains('cinema') ||
        document.body.classList.contains('palantir') || document.body.classList.contains('neighbour-focus') ||
        camera.position.length() > 7) {
      this.hideLabels();
      return;
    }

    this._camDir.copy(camera.position).normalize();
    const selected = this.selectedId ? this.arcs.find(a => a.data.id === this.selectedId) : null;

    if (selected) {
      for (const a of this.arcs) a.pill.hidden = true;
      const p1 = this.projectPoint(selected.startBeacon.pos, camera);
      const p2 = this.projectPoint(selected.endBeacon.pos, camera);
      if (p1) {
        this.cardFrom.hidden = false;
        // Push cards apart vertically if endpoints are close (e.g. Berlin ↔ Lusatia, Oslo ↔ North Sea)
        const close = p2 && Math.hypot(p1.x - p2.x, p1.y - p2.y) < 190;
        const yOff = close ? -52 : -18;
        const xOff = close ? -105 : 16;
        this.cardFrom.style.transform = `translate(${Math.round(p1.x + xOff)}px,${Math.round(p1.y + yOff)}px)`;
      } else {
        this.cardFrom.hidden = true;
      }
      if (p2) {
        this.cardTo.hidden = false;
        const close = p1 && Math.hypot(p1.x - p2.x, p1.y - p2.y) < 190;
        const yOff = close ? 22 : 12;
        const xOff = close ? 24 : 16;
        this.cardTo.style.transform = `translate(${Math.round(p2.x + xOff)}px,${Math.round(p2.y + yOff)}px)`;
      } else {
        this.cardTo.hidden = true;
      }
    } else {
      this.cardFrom.hidden = true;
      this.cardTo.hidden = true;
      // Show non-overlapping clickable midpoint pills for front-facing arcs (stay clear of rails).
      const placed = [];
      for (const a of this.arcs) {
        const pt = this.projectPoint(a.apex, camera);
        if (!pt || pt.x < 320 || pt.x > innerWidth - 330 || pt.y < 140 || pt.y > innerHeight - 230) {
          a.pill.hidden = true;
          continue;
        }
        const overlaps = placed.some(b => Math.abs(b.x - pt.x) < 145 && Math.abs(b.y - pt.y) < 28);
        if (overlaps) {
          a.pill.hidden = true;
          continue;
        }
        placed.push(pt);
        a.pill.hidden = false;
        a.pill.style.transform = `translate(${Math.round(pt.x)}px,${Math.round(pt.y)}px) translate(-50%,-50%)`;
      }
    }
  }
}
