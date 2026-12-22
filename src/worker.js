// Ağır hesaplar burada çalışır; arayüz donmaz.
import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { computeBoundsTree, acceleratedRaycast, MeshBVH } from 'three-mesh-bvh';
import { computeSupports } from './analysis.js';
import { checkMesh } from './printcheck.js';
import { repair, decimate } from './repair.js';

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const toGeometry = (positions) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return g;
};

/** Ana iş parçacığında doğrudan kullanılabilecek geometri paketi: konum, normal ve hazır BVH. */
function pack(positions) {
  const g = toGeometry(positions);
  g.computeVertexNormals();
  const bvh = MeshBVH.serialize(new MeshBVH(g), { cloneBuffers: false });
  return { positions, normals: g.attributes.normal.array, bvh: { roots: bvh.roots, index: bvh.index } };
}

// Destek ve kontrol aynı nesneler için tekrar tekrar çağrılır: geometri (ve BVH'si) saklanır
const cache = new Map();
function meshOf({ key, positions, matrix, csg }) {
  let g = cache.get(key);
  if (!g) {
    g = toGeometry(positions);
    g.computeBoundsTree();
    g.userData.csg = csg;
    cache.set(key, g);
    if (cache.size > 40) cache.delete(cache.keys().next().value);
  }
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  m.matrixAutoUpdate = false;
  m.matrix.fromArray(matrix);
  m.matrix.decompose(m.position, m.quaternion, m.scale);
  m.matrixAutoUpdate = true;
  m.updateMatrixWorld(true);
  return m;
}

const ops = {
  stl({ buffer }) {
    const g = new STLLoader().parse(buffer);
    const positions = new Float32Array(g.attributes.position.array);
    const tmp = toGeometry(positions);
    tmp.computeBoundingBox();
    const center = tmp.boundingBox.getCenter(new THREE.Vector3());
    tmp.translate(-center.x, -center.y, -center.z);
    return { ...pack(positions), center: center.toArray() };
  },
  repair({ positions }) {
    const r = repair(positions);
    return { ...pack(r.positions), holes: r.holes, filled: r.filled, removed: r.removed };
  },
  async decimate({ positions, ratio }) { return pack(await decimate(positions, ratio)); },
  check({ mesh }) { return checkMesh(meshOf(mesh)); },
  supports({ meshes, opts }) { return computeSupports(meshes.map(meshOf), opts); },
};

self.onmessage = async ({ data: { id, op, args } }) => {
  try { self.postMessage({ id, result: await ops[op](args) }); }
  catch (err) { self.postMessage({ id, error: err.message || String(err) }); }
};
