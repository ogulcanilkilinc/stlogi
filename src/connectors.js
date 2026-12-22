// Geçmeli kesim: kesik yüzde pim / yuva için güvenli noktalar bulur ve parçalara işler.
import * as THREE from 'three';
import { csgApply } from './cut.js';

const AXIS = { x: 0, y: 1, z: 2 };
// Kenar ve köşeye denk gelmesin diye eksene hizalı olmayan bir ışın
const DIR = new THREE.Vector3(0.5773, 0.5774, 0.5773).normalize();

function inside(bvh, p) {
  const ray = new THREE.Ray(p, DIR);
  const hits = bvh.raycast(ray, THREE.DoubleSide).map((h) => h.distance).sort((a, b) => a - b);
  let n = 0, prev = -1;
  for (const d of hits) { if (d - prev > 1e-5) n++; prev = d; } // ortak kenara iki kez çarpma tek sayılır
  return n % 2 === 1;
}

/**
 * worldGeom (BVH'li) içinde, kesme düzleminin iki yanında `depth` kadar ve çevresinde `radius` kadar
 * dolu olan noktaları arar; birbirinden en uzak `count` tanesini döner (THREE.Vector3[]).
 */
export function findConnectorPoints(worldGeom, axis, pos, { radius, depth, count = 2 }) {
  if (!worldGeom.boundsTree) worldGeom.computeBoundsTree();
  worldGeom.computeBoundingBox();
  const bvh = worldGeom.boundsTree, bb = worldGeom.boundingBox;
  const k = AXIS[axis], u = (k + 1) % 3, v = (k + 2) % 3;
  const min = bb.min.toArray(), max = bb.max.toArray();
  const su = max[u] - min[u], sv = max[v] - min[v];
  const step = Math.max(radius / 2, Math.max(su, sv) / 40);
  const probe = new THREE.Vector3();
  const solid = (a, b, c) => { const q = [0, 0, 0]; q[k] = c; q[u] = a; q[v] = b; return inside(bvh, probe.fromArray(q)); };
  const ring = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])];
  const found = [];
  for (let a = min[u] + radius; a <= max[u] - radius; a += step) {
    for (let b = min[v] + radius; b <= max[v] - radius; b += step) {
      if (!solid(a, b, pos - 0.05) || !solid(a, b, pos + 0.05)) continue;
      const ok = ring.every(([cx, cy]) => [-depth, -0.05, 0.05, depth].every((h) => solid(a + cx * radius, b + cy * radius, pos + h)));
      if (ok) { const q = [0, 0, 0]; q[k] = pos; q[u] = a; q[v] = b; found.push(new THREE.Vector3().fromArray(q)); }
    }
  }
  if (!found.length) return [];
  const mid = found.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(found.length);
  const pick = [found.reduce((a, b) => (b.distanceTo(mid) > a.distanceTo(mid) ? b : a))];
  while (pick.length < count) {
    let best = null, bd = radius * 3; // pimler birbirine en az bu kadar uzak olsun
    for (const p of found) {
      const d = Math.min(...pick.map((q) => q.distanceTo(p)));
      if (d > bd) { bd = d; best = p; }
    }
    if (!best) break;
    pick.push(best);
  }
  return pick;
}

/** Ekseni `axis` olan, düzlem üzerindeki `point`ten from..to arasında uzanan silindir. */
function rod(point, axis, r, from, to) {
  const g = new THREE.CylinderGeometry(r, r, to - from, 32).toNonIndexed();
  g.deleteAttribute('uv');
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  else if (axis === 'z') g.rotateX(Math.PI / 2);
  const c = point.clone();
  c[axis] += (from + to) / 2;
  g.translate(c.x, c.y, c.z);
  return g;
}

/**
 * lo: alt (− taraf), hi: üst (+ taraf) parça. type 'pin': alta pim, üste yuva. 'dowel': ikisine de yuva.
 * clearance: yuvanın yarıçap boşluğu (mm). Dönüş: { lo, hi, dowels: [geometri] }
 */
export function addConnectors(lo, hi, axis, points, { type, diameter, depth, clearance = 0.15 }) {
  const r = diameter / 2;
  const dowels = [];
  for (const p of points) {
    hi = csgApply(hi, rod(p, axis, r + clearance, -0.5, depth + 0.4), 'sub') || hi;
    if (type === 'pin') {
      lo = csgApply(lo, rod(p, axis, r, -0.6, depth), 'add') || lo;
    } else {
      lo = csgApply(lo, rod(p, axis, r + clearance, -(depth + 0.4), 0.5), 'sub') || lo;
      const d = new THREE.CylinderGeometry(r, r, depth * 2, 32).toNonIndexed();
      d.deleteAttribute('uv');
      d.rotateX(Math.PI / 2);
      dowels.push(d);
    }
  }
  return { lo, hi, dowels };
}
