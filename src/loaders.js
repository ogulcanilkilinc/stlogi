import * as THREE from 'three';
import { unzipSync, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/examples/jsm/loaders/3MFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Herhangi bir geometriyi sadece position + normal içeren indekssiz hale getirir. */
export function normalizeGeometry(geom) {
  let g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position') g.deleteAttribute(name);
  }
  g.clearGroups();
  g.computeVertexNormals();
  return g;
}

/** Bir Object3D ağacındaki tüm meshleri dünya dönüşümüyle birlikte tek geometride birleştirir. */
function groupToGeometry(root) {
  root.updateWorldMatrix(true, true);
  const parts = [];
  root.traverse((o) => {
    if (o.isMesh && o.geometry) {
      const g = normalizeGeometry(o.geometry);
      g.applyMatrix4(o.matrixWorld);
      parts.push(g);
    }
  });
  if (!parts.length) throw new Error('Dosyada geometri bulunamadı');
  return parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
}

/**
 * 3MF'deki her yerleştirilmiş nesneyi ayrı döner: [{ geom, name, slot (0-3) }].
 * AMS slotu Bambu / STLOgi'nin model_settings.config dosyasındaki "extruder" alanından okunur.
 */
export async function load3MFParts(file) {
  const buf = await file.arrayBuffer();
  const root = new ThreeMFLoader().parse(buf);
  root.updateMatrixWorld(true);
  const zip = unzipSync(new Uint8Array(buf), { filter: (f) => /(3dmodel\.model|model_settings\.config)$/i.test(f.name) });
  const text = (re) => { const k = Object.keys(zip).find((n) => re.test(n)); return k ? strFromU8(zip[k]) : ''; };
  const xml = (s) => new DOMParser().parseFromString(s, 'application/xml');
  const ids = [...xml(text(/3dmodel\.model$/i)).getElementsByTagName('item')].map((el) => el.getAttribute('objectid'));
  const extruder = new Map();
  for (const obj of xml(text(/model_settings\.config$/i)).getElementsByTagName('object')) {
    const m = [...obj.children].find((c) => c.getAttribute('key') === 'extruder');
    if (m) extruder.set(obj.getAttribute('id'), +m.getAttribute('value'));
  }
  return root.children.map((child, i) => {
    const n = extruder.get(ids[i]);
    return { geom: groupToGeometry(child), name: child.name || '', slot: n >= 1 && n <= 4 ? n - 1 : 0 };
  });
}

/** File nesnesini okur, BufferGeometry döner. */
export async function loadFile(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = await file.arrayBuffer();
  if (ext === 'stl') {
    return normalizeGeometry(new STLLoader().parse(buf));
  }
  if (ext === 'obj') {
    const text = new TextDecoder().decode(buf);
    const root = new OBJLoader().parse(text);
    // OBJ genelde Y-yukarı; Z-yukarı sahneye çevir
    root.rotation.x = Math.PI / 2;
    return groupToGeometry(root);
  }
  if (ext === '3mf') {
    const root = new ThreeMFLoader().parse(buf);
    return groupToGeometry(root);
  }
  throw new Error(`Desteklenmeyen dosya türü: .${ext}`);
}
