import { unzipSync, strFromU8 } from 'three/examples/jsm/libs/fflate.module.js';

/** Fiyatlandırıcı varsayılanları (TL). Kullanıcı değiştirince localStorage'a kaydedilir. */
export const PRICE_DEFAULTS = {
  purpose: 'self',      // self: kendi kullanımım (yalnız maliyet) · sale: satış fiyatı
  watt: 95,             // A1 baskı sırasında ortalama güç (W)
  kwh: 5.2,             // elektrik birim fiyatı (TL/kWh)
  printerCost: 25000,   // yazıcı alış fiyatı (TL)
  printerLife: 5000,    // amortisman: kaç baskı saatinde kendini ödesin
  maintenance: 250,     // aylık sarf/bakım (nozul, PEI, yağ…)
  monthlyPrints: 20,
  failRate: 8,          // başarısız baskı / fire payı (%)
  extra: 0,             // ek malzeme (mıknatıs, vida, kutu…) TL
  laborMode: 'hourly',  // hourly: saatlik ücret × dakika · fixed: sabit tutar
  wage: 150,            // saatlik emek (TL)
  laborMin: 15,         // bu iş için harcanan elle çalışma süresi (dk)
  laborFixed: 0,        // sabit işçilik tutarı (TL)
  profit: 50,           // kâr marjı (%)
  commission: 0,        // platform komisyonu (%)
  shipping: 0,          // kargo (TL, sipariş başına)
  vat: 20,              // KDV (%)
  plates: 1,            // kaç tabla basılacak
  parts: 1,             // bir tablada kaç parça var
};

/** Malzemeye göre ek ısıtma gücü (sıcak tabla / nozul farkı), W — kaba değer. */
const EXTRA_WATT = { PLA: 0, PETG: 15, TPU: 10, ABS: 45, ASA: 45 };

/**
 * Maliyet ve satış fiyatı.
 * inp: PRICE_DEFAULTS alanları + { filaments: [{ grams, price (TL/kg) }], hours, purgeG, material }
 * Tüm tutarlar TL. "Tabla başı" değerler bir baskı içindir; toplamlar plates ile çarpılır.
 */
export function priceQuote(inp) {
  const n = (v) => (Number.isFinite(+v) ? +v : 0);
  const plates = Math.max(1, Math.floor(n(inp.plates) || 1));
  const parts = Math.max(1, Math.floor(n(inp.parts) || 1));
  const hours = Math.max(0, n(inp.hours));
  const rows = (inp.filaments || []).map((f) => ({ g: Math.max(0, n(f.grams)), price: Math.max(0, n(f.price)) }));
  const grams = rows.reduce((a, r) => a + r.g, 0);
  const filament = rows.reduce((a, r) => a + (r.g / 1000) * r.price, 0);
  // Renk atığının fiyatı: satırların gram ağırlıklı ortalaması
  const kgPrice = grams > 0 ? (filament / grams) * 1000 : (rows[0]?.price || 0);
  const purge = (Math.max(0, n(inp.purgeG)) / 1000) * kgPrice;
  const watt = Math.max(0, n(inp.watt)) + (EXTRA_WATT[inp.material] || 0);
  const electricity = (watt / 1000) * hours * Math.max(0, n(inp.kwh));
  const wear = n(inp.printerLife) > 0 ? (n(inp.printerCost) / n(inp.printerLife)) * hours : 0;
  const maintenance = n(inp.monthlyPrints) > 0 ? n(inp.maintenance) / n(inp.monthlyPrints) : 0;
  const extra = Math.max(0, n(inp.extra));
  const sale = inp.purpose === 'sale';
  const labor = !sale ? 0 : inp.laborMode === 'fixed'
    ? Math.max(0, n(inp.laborFixed))
    : (Math.max(0, n(inp.laborMin)) / 60) * Math.max(0, n(inp.wage));
  const printing = filament + purge + electricity + wear + maintenance;
  // Fire yalnızca baskıya işler: bozulan baskı kutu, ek malzeme ya da elle işçilik harcamaz
  const fail = printing * Math.max(0, n(inp.failRate)) / 100;
  const cost = printing + extra + labor + fail; // tabla başı üretim maliyeti

  const out = {
    plates, parts, pieces: plates * parts,
    lines: { filament, purge, electricity, wear, maintenance, extra, labor, fail },
    cost, costTotal: cost * plates, costPerPiece: cost / parts,
    watt,
    grams, // tabla başı filament (atık hariç)
    kWh: (watt / 1000) * hours * plates,
    costPerGram: grams > 0 ? cost / (grams + Math.max(0, n(inp.purgeG))) : 0,
    perSpool: grams > 0 ? Math.floor(1000 / (grams + Math.max(0, n(inp.purgeG)))) : 0, // 1 kg makaradan kaç tabla
  };
  if (!sale) return out;

  // Satış: kâr maliyete eklenir; komisyon KDV dahil satış tutarından kesildiği için payda ile çözülür.
  const vat = Math.max(0, n(inp.vat)) / 100;
  const c = Math.min(Math.max(0, n(inp.commission)) / 100, 0.9 / (1 + vat));
  const profit = cost * Math.max(0, n(inp.profit)) / 100;
  const net = ((cost + profit) * plates + Math.max(0, n(inp.shipping))) / (1 - c * (1 + vat));
  const vatAmt = net * vat;
  const total = net + vatAmt;
  Object.assign(out, {
    profit: profit * plates,
    shipping: Math.max(0, n(inp.shipping)),
    commission: total * c,
    vatAmt,
    total,
    perPiece: total / (plates * parts),
    pocket: (profit + labor) * plates, // cebe kalan: kâr + emek
  });
  return out;
}

const parseDur = (s) => {
  let t = 0;
  for (const [, v, u] of String(s).matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi)) t += +v * { d: 86400, h: 3600, m: 60, s: 1 }[u.toLowerCase()];
  return t;
};

const NOT_SLICED = 'Bu 3MF\'te süre ve gram yok (proje dosyası). Bambu Studio\'da dilimledikten sonra "Baskı tablasını yazdır" yanındaki oktan dilimlenmiş dosyayı dışa aktarın (.gcode.3mf) ve onu seçin.';

/**
 * Dilimlenmiş dosyadan gerçek gram ve süreyi okur:
 * Bambu Studio / OrcaSlicer .3mf (Metadata/slice_info.config) ya da .gcode başlığı (Bambu, Orca, Prusa, Cura).
 * Dönüş: { grams, hours, plates, filaments:[{type,color,grams}], source } — bulunamazsa hata fırlatır.
 */
export async function readSliced(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith('.3mf')) {
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /slice_info\.config$/i.test(f.name) });
    const key = Object.keys(zip)[0];
    if (!key) throw new Error(NOT_SLICED);
    const xml = strFromU8(zip[key]);
    let sec = 0, grams = 0, plates = 0;
    const filaments = [];
    for (const block of xml.match(/<plate\b[\s\S]*?<\/plate>/gi) || []) {
      const meta = (k) => (block.match(new RegExp(`key="${k}"\\s+value="([^"]*)"`, 'i')) || [])[1];
      const p = parseFloat(meta('prediction')), w = parseFloat(meta('weight'));
      if (!(p > 0) && !(w > 0)) continue;
      plates++;
      sec += p > 0 ? p : 0;
      let wg = w > 0 ? w : 0, fg = 0;
      for (const [, a] of block.matchAll(/<filament\b([^>]*)\/?>/gi)) {
        const g = parseFloat((a.match(/used_g="([\d.]+)"/) || [])[1]);
        if (!(g > 0)) continue;
        fg += g;
        filaments.push({ type: (a.match(/type="([^"]+)"/) || [])[1] || '?', color: (a.match(/color="(#[0-9a-f]{6})/i) || [])[1] || '#888', grams: g });
      }
      grams += wg || fg;
    }
    if (!plates) throw new Error(NOT_SLICED); // proje dosyasında ayar dosyası var ama plaka bilgisi yok
    return { grams, hours: sec / 3600, plates, filaments, source: `Bambu/Orca 3MF (${plates} plaka)` };
  }
  if (/\.(gcode|gco|g)$/.test(name)) {
    // Başlık ve son kısım yeter; tüm dosyayı okumaya gerek yok
    const head = await file.slice(0, 400_000).text();
    const tail = file.size > 400_000 ? await file.slice(-200_000).text() : '';
    const txt = head + '\n' + tail;
    const num = (re) => { const m = txt.match(re); return m ? parseFloat(m[1].replace(',', '.')) : NaN; };
    // Çok renkli dosyada gramlar virgülle sıralanır ("12.50,4.50"): hepsi toplanır
    const sum = (re) => { const m = txt.match(re); return m ? (m[1].match(/\d+(\.\d+)?/g) || []).reduce((t, v) => t + +v, 0) : 0; };
    let grams = sum(/total filament used \[g\][ \t]*[:=][ \t]*([\d., \t]+)/i)
      || sum(/total filament weight \[g\][ \t]*[:=][ \t]*([\d., \t]+)/i)
      || sum(/filament used \[g\][ \t]*[:=][ \t]*([\d., \t]+)/i)
      || sum(/;[ \t]*Filament used:[ \t]*((?:[\d.]+m[, \t]*)+)/i) * 2.98; // Cura: metre → g (1,75 mm PLA)
    let sec = 0;
    const t1 = txt.match(/total estimated time:\s*([^;\n]+)/i) || txt.match(/estimated printing time \(normal mode\)\s*=\s*([^\n]+)/i);
    if (t1) sec = parseDur(t1[1]);
    if (!sec) sec = num(/;\s*TIME:\s*(\d+)/i) || 0; // Cura: saniye
    if (!(grams > 0) && !(sec > 0)) throw new Error('G-code başlığında gram/süre bilgisi bulunamadı.');
    return { grams: grams > 0 ? grams : 0, hours: sec / 3600, plates: 1, filaments: [], source: 'G-code başlığı' };
  }
  throw new Error('Desteklenen dosyalar: dilimlenmiş .3mf ya da .gcode');
}
