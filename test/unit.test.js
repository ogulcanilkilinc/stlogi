import { test } from 'node:test';
import assert from 'node:assert/strict';
import { priceQuote, PRICE_DEFAULTS } from '../src/pricing.js';
import { packRects } from '../src/pack.js';
import { splitUsage, blendedPrice } from '../src/spools.js';
import { mergeById } from '../src/backup.js';
import { repair } from '../src/repair.js';

test('satış fiyatı: KDV ve komisyon toplamla tutarlı', () => {
  const q = priceQuote({ ...PRICE_DEFAULTS, purpose: 'sale', filaments: [{ grams: 60, price: 500 }, { grams: 40, price: 1000 }], hours: 5, commission: 10, material: 'PLA', laborMin: 30, wage: 100 });
  assert.ok(Math.abs(q.lines.filament - 70) < 1e-9);
  assert.equal(q.lines.labor, 50);
  assert.equal(q.perSpool, 10);
  assert.ok(Math.abs(q.lines.fail - (q.lines.filament + q.lines.electricity + q.lines.wear + q.lines.maintenance) * 0.08) < 1e-9);
  assert.ok(Math.abs(q.total - (q.costTotal + q.profit + q.shipping + q.commission + q.vatAmt)) < 1e-6);
  assert.ok(Math.abs(q.commission - q.total * 0.1) < 1e-6);
});

test('dizme: parçalar çakışmaz, sığmayan yeni plakaya gider', () => {
  const r = packRects(Array.from({ length: 5 }, () => ({ w: 120, d: 120 })), 248, 248);
  assert.equal(new Set(r.map((s) => s.plate)).size, 2);
  const keys = r.map((s) => `${s.plate}:${s.x}:${s.y}`);
  assert.equal(new Set(keys).size, keys.length);
});

test('filament: gram slot payına göre bölünür, fiyat ağırlıklı', () => {
  const spools = [{ id: 'a', price: 600 }, { id: 'b', price: 1000 }];
  const used = splitUsage([30, 10, 0, 0], 80, ['a', 'b', null, null], spools);
  assert.deepEqual(used.map((u) => u.g), [60, 20]);
  assert.equal(blendedPrice([30, 10, 0, 0], ['a', 'b', null, null], spools, 700), 700);
});

test('yedek birleştirme: yenisi kalır, hiçbiri silinmez', () => {
  const m = mergeById([{ id: 1, updated: 5, v: 'eski' }, { id: 2 }], [{ id: 1, updated: 9, v: 'yeni' }, { id: 3 }]);
  assert.equal(m.added, 1);
  assert.equal(m.list.length, 3);
  assert.equal(m.list.find((x) => x.id === 1).v, 'yeni');
});

test('onarma: eksik yüzlü küp kapanır', () => {
  const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4]];
  const r = repair(new Float32Array(f.flatMap((t) => t.flatMap((i) => v[i]))));
  assert.equal(r.holes, 1);
  assert.equal(r.positions.length / 9, 12);
  assert.equal(repair(r.positions).holes, 0);
});
