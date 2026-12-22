// Model onarma ve üçgen azaltma: düz Float32Array (üçgen başına 9 sayı) üzerinde çalışır.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';

/** Aynı köşeleri birleştirir. Dönüş: { verts: Float32Array, index: Uint32Array } */
export function weld(positions, tol = 1e-3) {
  const map = new Map();
  const verts = [];
  const index = new Uint32Array(positions.length / 3);
  for (let i = 0; i < index.length; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const k = `${Math.round(x / tol)},${Math.round(y / tol)},${Math.round(z / tol)}`;
    let v = map.get(k);
    if (v === undefined) { v = map.size; map.set(k, v); verts.push(x, y, z); }
    index[i] = v;
  }
  return { verts: new Float32Array(verts), index };
}

/**
 * Bozuk üçgenleri atar ve delikleri (tek üçgene ait kenarlardan oluşan halkaları) üçgenlerle kapatır.
 * Dönüş: { positions, holes, filled, removed }
 */
export function repair(positions) {
  const { verts, index } = weld(positions);
  const tris = [];
  const seen = new Set();
  let removed = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (a === b || b === c || a === c || seen.has(key)) { removed++; continue; }
    seen.add(key);
    tris.push(a, b, c);
  }

  // Eşi olmayan yönlü kenarlar = delik sınırı
  const edges = new Map();
  for (let i = 0; i < tris.length; i += 3) {
    for (const [u, v] of [[tris[i], tris[i + 1]], [tris[i + 1], tris[i + 2]], [tris[i + 2], tris[i]]]) {
      const back = `${v},${u}`;
      if (edges.get(back) > 0) edges.set(back, edges.get(back) - 1);
      else edges.set(`${u},${v}`, (edges.get(`${u},${v}`) || 0) + 1);
    }
  }
  // Kapatma üçgenleri sınırı ters yönde dolaşmalı: v → u
  const next = new Map();
  for (const [k, n] of edges) {
    if (n < 1) continue;
    const [u, v] = k.split(',').map(Number);
    for (let j = 0; j < n; j++) { if (!next.has(v)) next.set(v, []); next.get(v).push(u); }
  }

  const loops = [];
  for (const start of next.keys()) {
    while (next.get(start)?.length) {
      const path = [start];
      const at = new Map([[start, 0]]);
      let cur = start;
      for (;;) {
        const n = next.get(cur)?.pop();
        if (n === undefined) break; // açık zincir: kapatılamaz
        if (at.has(n)) {
          // Halka kapandı (yol üzerinde bir köşeye dönüldü): o kısmı ayır, kalanla devam et
          const i = at.get(n);
          const loop = path.splice(i + 1);
          loop.unshift(n);
          loop.slice(1).forEach((x) => at.delete(x));
          if (loop.length >= 3) loops.push(loop);
          cur = n;
          if (path.length === 1) break;
          continue;
        }
        at.set(n, path.length); path.push(n); cur = n;
      }
    }
  }

  const P = (i) => new THREE.Vector3(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]);
  let filled = 0;
  for (const loop of loops) {
    const pts = loop.map(P);
    const n = new THREE.Vector3(); // Newell: halkanın ortalama normali
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y);
    }
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    const e1 = new THREE.Vector3().crossVectors(Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), n).normalize();
    const e2 = new THREE.Vector3().crossVectors(n, e1);
    const flat = pts.map((p) => new THREE.Vector2(p.dot(e1), p.dot(e2)));
    let faces = THREE.ShapeUtils.triangulateShape(flat, []);
    if (faces.length !== loop.length - 2) faces = Array.from({ length: loop.length - 2 }, (_, i) => [0, i + 1, i + 2]);
    for (const f of faces) {
      let [a, b, c] = f;
      const area = new THREE.Vector3().subVectors(pts[b], pts[a]).cross(new THREE.Vector3().subVectors(pts[c], pts[a]));
      if (area.dot(n) < 0) [b, c] = [c, b]; // halkanın yönüyle aynı olsun
      tris.push(loop[a], loop[b], loop[c]);
      filled++;
    }
  }

  const out = new Float32Array(tris.length * 3);
  tris.forEach((v, i) => out.set(verts.subarray(v * 3, v * 3 + 3), i * 3));
  return { positions: out, holes: loops.length, filled, removed };
}

/** Üçgen sayısını yaklaşık `ratio` oranına indirir (şekli koruyarak; çok bozacaksa daha az indirir). */
export async function decimate(positions, ratio) {
  await MeshoptSimplifier.ready;
  const { verts, index } = weld(positions, 1e-4);
  const target = Math.max(12, Math.floor((index.length / 3) * ratio)) * 3;
  const [simple] = MeshoptSimplifier.simplify(index, verts, 3, target, 0.01);
  const out = new Float32Array(simple.length * 3);
  simple.forEach((v, i) => out.set(verts.subarray(v * 3, v * 3 + 3), i * 3));
  return out;
}
