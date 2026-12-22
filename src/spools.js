// Filament stoğu: makaralar localStorage'da. slotSpools: AMS slotu (0-3) → makara id.
const KEY = 'stlogi.spools';
const SLOT_KEY = 'stlogi.slotSpools';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok say */ } };

export const listSpools = () => read(KEY, []);
export const loadSlotSpools = () => { const s = read(SLOT_KEY, null); return Array.isArray(s) && s.length === 4 ? s : [null, null, null, null]; };
export const saveSlotSpools = (s) => write(SLOT_KEY, s);

export function saveSpool(spool) {
  const all = listSpools();
  const i = all.findIndex((x) => x.id === spool.id);
  const s = { ...spool, updated: Date.now() };
  if (i < 0) { s.id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); all.push(s); } else all[i] = s;
  write(KEY, all);
  return s;
}
export function deleteSpool(id) {
  write(KEY, listSpools().filter((x) => x.id !== id));
  saveSlotSpools(loadSlotSpools().map((x) => (x === id ? null : x)));
}

/** Toplam gramı, slotların model içindeki payına göre makaralara böler: [{ slot, spool, g }] (makarasız slot atlanır). */
export function splitUsage(perSlot, totalGrams, slotSpools, spools) {
  const sum = perSlot.reduce((a, b) => a + b, 0);
  if (!(sum > 0) || !(totalGrams > 0)) return [];
  const out = [];
  perSlot.forEach((g, slot) => {
    const spool = spools.find((s) => s.id === slotSpools[slot]);
    if (spool && g > 0) out.push({ slot, spool: spool.id, g: (totalGrams * g) / sum });
  });
  return out;
}

/** Kullanılan gramları makaralardan düşer (sign=-1) ya da geri ekler (sign=+1). */
export function applyUsage(used, sign = -1) {
  const done = []; // gerçekten düşülen miktar (makarada kalandan fazlası düşülmez), geri alırken kullanılır
  if (!used?.length) return done;
  const all = listSpools();
  for (const u of used) {
    const s = all.find((x) => x.id === u.spool);
    if (!s) continue;
    const g = sign < 0 ? Math.min(u.g, s.grams) : u.g;
    s.grams = +(s.grams + sign * g).toFixed(1); s.updated = Date.now();
    done.push({ ...u, g });
  }
  write(KEY, all);
  return done;
}

/** Slot paylarına göre ağırlıklı ₺/kg; makarasız (ya da fiyatsız) slotlar için fallback kullanılır. */
export function blendedPrice(perSlot, slotSpools, spools, fallback) {
  let sum = 0, cost = 0, linked = false;
  perSlot.forEach((g, i) => {
    if (!(g > 0)) return;
    const s = spools.find((x) => x.id === slotSpools[i]);
    const price = s?.price > 0 ? s.price : fallback;
    if (s?.price > 0) linked = true;
    if (price == null) return;
    sum += g; cost += g * price;
  });
  return linked && sum > 0 ? cost / sum : fallback;
}

/** Plaka tahmininde yetmeyecek makaralar: [{ spool, need, have }] */
export function shortages(used, spools) {
  const need = new Map();
  for (const u of used) need.set(u.spool, (need.get(u.spool) || 0) + u.g);
  return [...need].map(([id, g]) => ({ spool: spools.find((s) => s.id === id), need: g }))
    .filter((x) => x.spool && x.need > x.spool.grams).map((x) => ({ ...x, have: x.spool.grams }));
}
