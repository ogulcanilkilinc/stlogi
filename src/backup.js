import { zipSync, unzipSync, strToU8, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js';
import { loadScene, putScene } from './library.js';

// Yedek dosyası (.stlogi): zip içinde data.json + her kütüphane nesnesinin geometrisi (Float32).
const LISTS = ['stlogi.lib', 'stlogi.prints', 'stlogi.spools']; // id'ye göre birleştirilir
const SINGLES = ['stlogi.settings', 'stlogi.pricing', 'stlogi.ams', 'stlogi.slotSpools']; // bu cihazda yoksa alınır

const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };

export async function exportBackup() {
  const data = { app: 'stlogi', version: 1, date: Date.now(), local: {}, scenes: {} };
  for (const k of [...LISTS, ...SINGLES]) { const v = read(k); if (v != null) data.local[k] = v; }
  const files = {};
  for (const e of data.local['stlogi.lib'] || []) {
    const scene = await loadScene(e.id);
    if (!scene) continue;
    data.scenes[e.id] = scene.map((o, i) => {
      const file = `scenes/${e.id}/${i}.bin`;
      const p = o.positions;
      files[file] = new Uint8Array(p.buffer, p.byteOffset, p.byteLength);
      return { ...o, positions: file };
    });
  }
  files['data.json'] = strToU8(JSON.stringify(data));
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/octet-stream' });
}

/** Aynı id'li kayıtta daha yeni olan kalır; diğerleri eklenir. */
export function mergeById(local, incoming) {
  const map = new Map(local.map((x) => [x.id, x]));
  const stamp = (x) => x.updated || x.date || 0;
  let added = 0;
  for (const x of incoming) {
    const old = map.get(x.id);
    if (!old) { map.set(x.id, x); added++; } else if (stamp(x) > stamp(old)) map.set(x.id, x);
  }
  return { list: [...map.values()], added };
}

/** Yedeği bu cihazdakiyle birleştirir; hiçbir kaydı silmez. */
export async function importBackup(buffer) {
  let zip, data;
  try {
    zip = unzipSync(new Uint8Array(buffer));
    data = JSON.parse(strFromU8(zip['data.json']));
  } catch { throw new Error('Bu dosya bir STLOgi yedeği değil.'); }
  if (data.app !== 'stlogi') throw new Error('Bu dosya bir STLOgi yedeği değil.');

  const have = new Map((read('stlogi.lib') || []).map((x) => [x.id, x]));
  for (const e of data.local['stlogi.lib'] || []) {
    const old = have.get(e.id);
    if (old && (old.updated || 0) >= (e.updated || 0)) continue;
    const scene = data.scenes[e.id];
    if (!scene) continue;
    await putScene(e.id, scene.map((o) => ({ ...o, positions: new Float32Array(zip[o.positions].slice().buffer) })));
  }
  const counts = {};
  for (const k of LISTS) {
    if (!data.local[k]) continue;
    const m = mergeById(read(k) || [], data.local[k]);
    localStorage.setItem(k, JSON.stringify(m.list));
    counts[k] = m.added;
  }
  for (const k of SINGLES) if (data.local[k] != null && read(k) == null) localStorage.setItem(k, JSON.stringify(data.local[k]));
  return { models: counts['stlogi.lib'] || 0, prints: counts['stlogi.prints'] || 0, spools: counts['stlogi.spools'] || 0 };
}
