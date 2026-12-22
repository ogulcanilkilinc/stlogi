// Arka plan işçisinin istemcisi.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

let worker = null, seq = 0;
const pending = new Map();

function start() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    if (data.error) p.rej(new Error(data.error)); else p.res(data.result);
  };
  worker.onerror = (e) => { // işçi çökerse (bellek vb.) bekleyenleri bırak, sonraki çağrıda yenisi açılır
    for (const p of pending.values()) p.rej(new Error(e.message || 'Arka plan hesabı durdu'));
    pending.clear();
    worker.terminate();
    worker = null;
  };
}

export function run(op, args) {
  if (!worker) start();
  return new Promise((res, rej) => {
    pending.set(++seq, { res, rej });
    worker.postMessage({ id: seq, op, args });
  });
}

/** İşçiye gönderilecek nesne özeti. */
export function meshPayload(mesh) {
  mesh.updateMatrixWorld(true);
  return {
    key: mesh.geometry.uuid,
    positions: mesh.geometry.attributes.position.array,
    matrix: mesh.matrixWorld.elements.slice(),
    csg: !!mesh.geometry.userData.csg,
  };
}

/** İşçiden gelen {positions, normals, bvh} paketinden geometri kurar. */
export function unpackGeometry({ positions, normals, bvh }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.boundsTree = MeshBVH.deserialize(bvh, g);
  return g;
}
