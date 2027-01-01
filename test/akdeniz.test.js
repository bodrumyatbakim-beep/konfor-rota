import test from 'node:test'; import assert from 'node:assert/strict';
import { mesafe } from '../public/motor.js'; import { BOLGE, pikY, pikX, N, KX, KENAR } from '../public/bolge.js';
import { kaba, karolar, hava, plan, nk } from '../tools/test-ortak.mjs';
const T = { tip: 'motoryat', boy: 20, en: 5.3, cekim: 1.6, deplasman: 40, seyir: 18, azami: 26, stabilizor: false };
// [ad, kalkış, varış, en az mil, en çok mil]: aralık kuş uçuşu ve bilinen seyir mesafelerine göre
const L = [['Didim-Bodrum', [37.33, 27.25], [37.02, 27.42], 25, 45], ['Datça-Marmaris', [36.72, 27.70], [36.84, 28.28], 35, 55], ['Göcek-Fethiye', [36.74, 28.93], [36.65, 29.10], 7, 20], ['Didim-Fethiye', [37.33, 27.25], [36.65, 29.10], 100, 160],
  ['Antalya-Girne', [36.82, 30.62], [35.35, 33.32], 150, 190], ['Çeşme-Mikonos', [38.33, 26.28], [37.46, 25.31], 60, 95], ['Pire-Korfu (Mora çevresinden)', [37.92, 23.60], [39.60, 19.94], 310, 400], ['İstanbul-Çanakkale', [40.96, 28.90], [40.16, 26.39], 115, 150],
  ['Split-Bari', [43.48, 16.42], [41.15, 16.88], 135, 175], ['Venedik-Pula', [45.41, 12.47], [44.88, 13.80], 55, 80], ['Napoli-Messina', [40.80, 14.25], [38.20, 15.58], 160, 190], ['Kalyari-Palermo', [39.17, 9.13], [38.15, 13.38], 200, 235],
  ['Cenova-Ajaccio', [44.37, 8.92], [41.90, 8.70], 145, 185], ['Barselona-Palma', [41.34, 2.19], [39.54, 2.62], 105, 130], ['Malaga-Cebelitarık', [36.69, -4.42], [36.12, -5.38], 55, 75], ['Malta-Trablus', [35.92, 14.55], [32.95, 13.20], 180, 220], ['İskenderiye-Beyrut', [31.25, 29.85], [33.93, 35.48], 310, 350], ['Marsilya-Pire (Messina çıkışı)', [43.28, 5.33], [37.93, 23.60], 980, 1100]];
for (const [ad, a, c, en, cok] of L) test(ad, async () => {
  const w = hava({ h1: .5, x1: 1, y1: 0 }, { guney: 30, kuzey: 46, bati: -6, dogu: 37 }, 1, 100), A0 = nk(a), C0 = nk(c), t = Date.now(), o = await plan(w, T, 2.5, A0, C0); assert.ok(o, 'yol yok'); const { p, r, k, A, C } = o;
  assert.ok(mesafe(A, A0) < 1.5 && mesafe(C, C0) < 1.5, 'liman denize uzak');
  for (const x of [...r.bacaklar, ...k.bacaklar]) for (let i = 0, n = Math.ceil(x.mil / .05); i <= n; i++) { // ham derinliğe karşı bağımsız denetim (haritada düz çizgi)
    const m = q => Math.log(Math.tan(Math.PI / 4 + q * Math.PI / 360)), f = i / n, la = (Math.atan(Math.exp(m(x.a.lat) + (m(x.b.lat) - m(x.a.lat)) * f)) * 360 / Math.PI) - 90, lo = x.a.lon + (x.b.lon - x.a.lon) * f, y = pikY(la), X = pikX(lo), kr = (y / N | 0) * KX + (X / N | 0);
    const d = kaba.karo[kr] === 1 ? 255 : kaba.karo[kr] ? karolar.ham.get(kr)[(y % N + 1) * KENAR + X % N + 1] : 0; assert.ok(x.dar || d >= 25, `sığ ${la.toFixed(4)} ${lo.toFixed(4)} ${d / 5} m`); }
  const dar = r.bacaklar.filter(x => x.dar).reduce((q, x) => q + x.mil, 0);
  console.log(ad, r.mil.toFixed(0), 'mil, en kısa', k.mil.toFixed(0), 'bacak', r.bacaklar.length, 'dar', dar.toFixed(1), (Date.now() - t) + ' ms'); assert.ok(k.mil >= en && k.mil <= cok, 'mil ' + k.mil); assert.ok(r.mil < k.mil * 1.25); assert.ok(dar < 3);
});
test('kara ve bölge dışı reddedilir', async () => { const w = hava({}, BOLGE, 1, 10); await assert.rejects(plan(w, T, 2, { lat: 39, lon: 33 }, { lat: 36.6, lon: 28 })); assert.equal(kaba.kutu({ lat: 39, lon: 33 }, { lat: 36.6, lon: 28 }), null); });
