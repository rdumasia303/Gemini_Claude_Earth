import * as THREE from 'three';
import { HYPOCRISY_ARCS } from './data.js';
import { geoVector } from './Globe.js';

// 3D Hypocrisy Arcs: glowing gradient curves linking Stated Value origins (acid-lime)
// to Physical Receipt destinations (crimson-amber), with animated traveling pulses
// and clickable/hoverable beacons at both ends.
const STATED_COL = new THREE.Color(0xc7f786);
const RECEIPT_COL = new THREE.Color(0xff5a3c);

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
  constructor(globe) {
    this.globe = globe;
    this.group = new THREE.Group();
    this.group.name = 'hypocrisy-arcs';
    this.beacons = [];
    this.arcs = [];
    this.selectedId = null;
    this.cycleIndex = -1;
    this.elapsed = 0;

    const beaconGeo = new THREE.SphereGeometry(0.0115, 12, 10);
    const haloGeo = new THREE.RingGeometry(0.015, 0.023, 20);

    // Build curved gradient lines + endpoint beacons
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
        const isStated = role === 'STATED';
        const col = isStated ? 0xc7f786 : 0xff5a3c;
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
          cat: `HYPOCRISY ARC // ${role === 'STATED' ? 'STATED VALUE' : 'PHYSICAL RECEIPT'}`,
          title: arc.title,
          detail: `STATED (${arc.from.n}): ${arc.stated} — RECEIPT (${arc.to.n}): ${arc.receipt}`,
          stats: `${arc.from.n.toUpperCase()} (${arc.from.lat.toFixed(1)}°, ${arc.from.lon.toFixed(1)}°)  ≠  ${arc.to.n.toUpperCase()} (${arc.to.lat.toFixed(1)}°, ${arc.to.lon.toFixed(1)}°)`,
          shoggoth: arc.verdict,
          arcId: arc.id,
        };
        this.group.add(mesh);
        this.beacons.push(mesh);
        return { mesh, halo };
      };

      const startBeacon = makeBeacon(arc.from, 'STATED');
      const endBeacon = makeBeacon(arc.to, 'RECEIPT');

      // Midpoint lat/lon for camera framing
      const midVec = geoVector(arc.from.lat, arc.from.lon, 1)
        .add(geoVector(arc.to.lat, arc.to.lon, 1))
        .normalize();
      const midLat = Math.asin(THREE.MathUtils.clamp(midVec.y, -1, 1)) * 180 / Math.PI;
      let midLon = Math.atan2(midVec.z, -midVec.x) * 180 / Math.PI - 180;
      if (midLon < -180) midLon += 360;
      const angularSpan = geoVector(arc.from.lat, arc.from.lon, 1).angleTo(geoVector(arc.to.lat, arc.to.lon, 1));
      const viewDist = THREE.MathUtils.clamp(1.65 + angularSpan * 1.15, 1.85, 3.25);

      this.arcs.push({
        data: arc,
        pts,
        line,
        mat,
        startBeacon,
        endBeacon,
        phase: idx / HYPOCRISY_ARCS.length,
        speed: 0.22 + (idx % 4) * 0.035,
        midLat,
        midLon,
        viewDist,
      });
    });

    // Traveling pulse sparks (2 per arc = 24 sparks in a single Points draw call)
    const count = this.arcs.length * 2;
    this.pulsePos = new Float32Array(count * 3);
    this.pulseCol = new Float32Array(count * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute('position', new THREE.BufferAttribute(this.pulsePos, 3));
    pulseGeo.setAttribute('color', new THREE.BufferAttribute(this.pulseCol, 3));
    const pulseMat = new THREE.PointsMaterial({
      size: 0.036,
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
  set visible(v) { this.group.visible = !!v; }

  highlight(arcId) {
    this.selectedId = arcId;
    this.arcs.forEach(a => {
      const hit = !arcId || a.data.id === arcId;
      a.mat.opacity = arcId ? (hit ? 0.95 : 0.16) : 0.62;
      a.startBeacon.mesh.scale.setScalar(arcId && hit ? 1.45 : 1);
      a.endBeacon.mesh.scale.setScalar(arcId && hit ? 1.45 : 1);
    });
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
    return bestDot > 0.86 ? best : null; // ~30° angular radius
  }

  update(delta) {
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
  }
}
