// Müşteriye verilecek fiyat teklifi PDF'i. Sayfa tuvale çizilip JPEG olarak PDF'e gömülür
// (Türkçe karakterler için yazı tipi gömmeye gerek kalmaz). Maliyet ve kâr teklife yazılmaz.
const W = 1240, H = 1754; // A4, 150 dpi

const money = (v) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₺';

const loadImage = (url) => new Promise((res) => {
  const img = new Image();
  img.onload = () => res(img);
  img.onerror = () => res(null);
  img.src = url;
});

/**
 * d: { business, customer, item, qty, unit (birim fiyat görünsün mü), total (KDV dahil), vatAmt, shipping, delivery, note,
 *      thumb, logo, photos: [dataURL], details: [[ad, değer]] }
 * Dönüş: tuval.
 */
export async function drawQuote(d) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const text = (s, x, y, { size = 28, bold = false, color = '#1c1f24', align = 'left', max } = {}) => {
    g.font = `${bold ? 'bold ' : ''}${size}px "Segoe UI", Arial, sans-serif`;
    g.fillStyle = color; g.textAlign = align;
    g.fillText(s, x, y, max);
  };
  const line = (y, color = '#d5d9de') => { g.fillStyle = color; g.fillRect(90, y, W - 180, 2); };

  const logo = d.logo ? await loadImage(d.logo) : null;
  let left = 90;
  if (logo) {
    const k = Math.min(200 / logo.width, 120 / logo.height);
    g.drawImage(logo, 90, 100, logo.width * k, logo.height * k);
    left += logo.width * k + 30;
  }
  text(d.business || 'Fiyat Teklifi', left, 150, { size: 52, bold: true, max: 850 - left });
  if (d.business) text('Fiyat Teklifi', left, 200, { size: 30, color: '#5c636e' });
  const now = new Date();
  text(now.toLocaleDateString('tr-TR'), W - 90, 150, { align: 'right', size: 30 });
  text('15 gün geçerlidir', W - 90, 196, { align: 'right', size: 24, color: '#5c636e' });
  line(240, '#1c1f24');
  if (d.customer) { text('Müşteri', 90, 310, { size: 24, color: '#5c636e' }); text(d.customer, 90, 352, { size: 34, max: W - 180 }); }

  let y = 420;
  // Model görseli ve fotoğraflar tek sırada, oranları korunarak sığdırılır
  const images = (await Promise.all([d.thumb, ...(d.photos || [])].filter(Boolean).map(loadImage))).filter(Boolean);
  if (images.length) {
    const slot = Math.min(480, (W - 180 - 20 * (images.length - 1)) / images.length);
    images.forEach((img, i) => {
      const k = Math.min(slot / img.width, 300 / img.height);
      g.drawImage(img, 90 + i * (slot + 20), y, img.width * k, img.height * k);
    });
    y += 340;
  }

  text('Açıklama', 90, y + 30, { size: 24, color: '#5c636e' });
  text('Adet', 760, y + 30, { size: 24, color: '#5c636e', align: 'right' });
  if (d.unit !== false) text('Birim fiyat', 960, y + 30, { size: 24, color: '#5c636e', align: 'right' });
  text('Tutar', W - 90, y + 30, { size: 24, color: '#5c636e', align: 'right' });
  line(y + 50);
  const goods = d.total - d.vatAmt; // KDV hariç
  const vatFactor = goods > 0 ? d.total / goods : 1;
  const ship = d.shipping || 0;
  const productNet = goods - ship;
  const row = (label, qty, unit, sum) => {
    y += 100;
    text(label, 90, y, { max: 560 });
    if (qty) text(String(qty), 760, y, { align: 'right' });
    if (unit != null) text(money(unit), 960, y, { align: 'right' });
    text(money(sum), W - 90, y, { align: 'right' });
    line(y + 30);
  };
  row(d.item || '3D baskı parça', d.qty, d.unit !== false ? productNet / d.qty : null, productNet);
  if (ship > 0) row('Kargo', null, null, ship);

  const sum = (label, v, opts = {}) => { y += 60; text(label, 960, y, { align: 'right', ...opts }); text(money(v), W - 90, y, { align: 'right', ...opts }); };
  y += 30;
  if (vatFactor > 1.0001) { sum('Ara toplam', goods); sum(`KDV (%${Math.round((vatFactor - 1) * 100)})`, d.vatAmt); }
  sum('Genel toplam', d.total, { size: 36, bold: true });

  y += 80;
  for (const [k, v] of d.details || []) {
    text(k, 90, y, { size: 24, color: '#5c636e' });
    text(v, 700, y, { size: 24, align: 'right', max: 300 });
    y += 34;
  }
  y += 40;
  if (d.delivery) { text(`Teslim süresi: ${d.delivery}`, 90, y, { max: W - 180 }); y += 50; }
  if (d.note) {
    // uzun notu satırlara böl
    g.font = '28px "Segoe UI", Arial, sans-serif';
    let l = '';
    for (const w of d.note.split(/\s+/)) {
      const t = l ? `${l} ${w}` : w;
      if (g.measureText(t).width > W - 180 && l) { text(l, 90, y, { color: '#5c636e' }); y += 40; l = w; } else l = t;
    }
    text(l, 90, y, { color: '#5c636e', max: W - 180 });
  }
  return c;
}

/** Tek sayfalık, tek JPEG'li en küçük geçerli PDF. */
export function jpegPdf(jpeg, imgW, imgH) {
  const enc = new TextEncoder();
  const parts = [], offsets = [];
  let len = 0;
  const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const obj = (n, body) => { offsets[n] = len; push(`${n} 0 obj\n`); body(); push('\nendobj\n'); };
  const draw = 'q 595 0 0 842 0 0 cm /Im0 Do Q';
  push('%PDF-1.4\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`);
    push(jpeg);
    push('\nendstream');
  });
  obj(5, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: 'application/pdf' });
}

export async function quotePdf(d) {
  const c = await drawQuote(d);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  return jpegPdf(new Uint8Array(await blob.arrayBuffer()), c.width, c.height);
}
