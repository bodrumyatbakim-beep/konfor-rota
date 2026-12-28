import test from 'node:test'; import assert from 'node:assert/strict'; import { readFile } from 'node:fs/promises';
import { Planlayici, konfor, tekneHazirla, karsilasmaPeriyodu, yerHizi, mesafe, goreliYon } from '../public/motor.js';
import { derinlikAc, derinlikOku } from '../public/bolge.js';
const derin = await derinlikAc(await readFile(new URL('../public/derinlik.dat', import.meta.url)));
const T = { boy: 20, en: 5.3, cekim: 1.6, deplasman: 40, seyir: 18, azami: 26, stabilizor: false }, t = tekneHazirla(T);
const yakin = (x, y, e) => assert.ok(Math.abs(x - y) <= e, `${x} ~ ${y}`);
const deniz = (H, P, gittigi, o = {}) => ({ ru: 0, rv: 0, au: 0, av: 0, dalga: [{ H, T: P, u: Math.sin(gittigi), v: Math.cos(gittigi) }], ...o });
function hava(o = {}) { const v = { ru: 0, rv: 0, hm: 0, au: 0, av: 0, h1: 0, t1: 4, x1: 0, y1: -1, h2: 0, t2: 5, x2: 0, y2: -1, ...o }, ny = 9, nx = 14, nt = 48, alan = {};
  for (const k in v) { alan[k] = new Float32Array(nt * ny * nx); for (let z = 0; z < nt; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) alan[k][(z * ny + y) * nx + x] = typeof v[k] === 'function' ? v[k](36.3 + y * .125, 26.8 + x * .125, z) : v[k]; }
  return { lat0: 36.3, lon0: 26.8, adim: .125, ny, nx, t0: 0, nt, alan }; }
const BODRUM = { lat: 37.0, lon: 27.42 }, DATCA = { lat: 36.70, lon: 27.72 }, SYMI = { lat: 36.64, lon: 27.85 }, BATI = { lat: 36.95, lon: 27.0 };
test('karşılaşma periyodu', () => { yakin(karsilasmaPeriyodu(6, 8, Math.PI), 4.17, .03); yakin(karsilasmaPeriyodu(6, 8, 0), 10.7, .1); });
test('yalpa rezonansı kaçınılacak kadar kötü, stabilizör azaltır', () => { const P = t.yalpa;
  const r = konfor(t, deniz(.6, P, Math.PI / 2), 0, 8).yalpa, uzak = konfor(t, deniz(.6, P * 2, Math.PI / 2), 0, 8).yalpa;
  assert.ok(r > uzak * 2, `${r} ${uzak}`); assert.ok(konfor(tekneHazirla({ ...T, stabilizor: true }), deniz(.6, P, Math.PI / 2), 0, 8).yalpa < r); });
test('baştan dalga kıçtan dalgadan sert; dalga ve sürat arttıkça kötüleşir', () => {
  const J = (H, y, V) => konfor(t, deniz(H, 4.5, y), 0, V).J;
  assert.ok(J(1, Math.PI, 16) > J(1, 0, 16)); assert.ok(J(1.5, Math.PI, 16) > J(1, Math.PI, 16)); assert.ok(J(1, Math.PI, 22) > J(1, Math.PI, 10)); });
test('dalgaya karşı akıntı konforu bozar', () => assert.ok(konfor(t, deniz(1, 4.5, Math.PI, { av: 2 }), 0, 12).J > konfor(t, deniz(1, 4.5, Math.PI), 0, 12).J));
test('akıntı üçgeni', () => { const h = { au: 0, av: 2 }; yakin(yerHizi(10, h, 0), 12, 1e-9); yakin(yerHizi(10, h, Math.PI), 8, 1e-9); yakin(yerHizi(10, h, Math.PI / 2), Math.sqrt(96), 1e-9); });
test('sakin denizde seyir hızı ve kısa yola yakın rota; hiçbir bacak kapalı hücreden geçmez', () => {
  for (const [a, c] of [[BODRUM, DATCA], [BODRUM, SYMI], [BATI, SYMI]]) { const p = new Planlayici(derin, hava(), T, 2), A = p.suya(a), C = p.suya(c), r = p.rota(A, C, 1), k = p.kisa(A, C, 1);
    assert.ok(r && k); for (const x of r.bacaklar) { if (!x.dar) yakin(x.V, 18, .01); assert.ok(p.d.seviye(x.a, x.b) < 2); } for (const x of k.bacaklar) assert.ok(p.d.seviye(x.a, x.b) < 2);
    assert.ok(r.mil <= k.mil * 1.06 && r.mil >= mesafe(A, C) - .01, `${r.mil} ${k.mil}`); yakin(r.sure, r.bacaklar.reduce((q, x) => q + x.mil / x.V, 0), .01); } });
test('sert denizde yavaşlar ve kısa yoldan daha konforludur', () => { const p = new Planlayici(derin, hava({ h1: 1.5, t1: 4.8, x1: 0, y1: 1 }), T, 6), A = p.suya(BODRUM), C = p.suya(SYMI), r = p.rota(C, A, 1), k = p.kisa(C, A, 1);
  assert.ok(r.J < k.J, `${r.J} ${k.J}`); assert.ok(r.maliyet <= k.maliyet); assert.ok(r.bacaklar.some(x => x.V < 18)); });
test('yalnız bir tarafta dalga varsa sakin tarafa sapar', () => { const G = { lat: 36.35, lon: 27.0 }, Y = { lat: 36.35, lon: 27.65 };
  const w = hava({ h1: la => la < 36.45 ? 2 : .1, t1: 5, x1: -1, y1: 0 }), p = new Planlayici(derin, w, T, 6), A = p.suya(G), C = p.suya(Y), r = p.rota(A, C, 1), k = p.kisa(A, C, 1);
  assert.ok(Math.max(...r.bacaklar.map(x => x.b.lat)) > Math.max(...k.bacaklar.map(x => x.b.lat)) + .03); assert.ok(r.J < k.J); });
test('Didim - Fethiye uçtan uca karaya girmeden çizilir', () => { const p = new Planlayici(derin, hava(), T, 2.5), A = p.suya({ lat: 37.33, lon: 27.25 }), C = p.suya({ lat: 36.66, lon: 29.08 }), r = p.rota(A, C, 1);
  assert.ok(r); for (const x of r.bacaklar) assert.ok(p.d.seviye(x.a, x.b) < 2); assert.ok(r.mil > 100 && r.mil < 160, String(r.mil)); });
test('limanlardan birbirine yol var ve yol boyunca derinlik yeterli', () => {
  const L = { Didim: [37.33, 27.25], Bodrum: [37.02, 27.42], Datca: [36.72, 27.70], Marmaris: [36.84, 28.28], Gocek: [36.74, 28.93], Fethiye: [36.65, 29.10] }, p = new Planlayici(derin, hava(), T, 2.5), ad = Object.keys(L);
  for (let i = 1; i < ad.length; i++) { const [a, c] = [L[ad[i - 1]], L[ad[i]]].map(([lat, lon]) => { const s = p.suya({ lat, lon }); assert.ok(s, ad[i]); assert.ok(mesafe(s, { lat, lon }) < 1, ad[i]); return s; }), r = p.rota(a, c, 1);
    assert.ok(r, ad[i - 1] + '-' + ad[i]);
    for (const x of r.bacaklar) for (let f = 0; f <= 1; f += .004) assert.ok(derinlikOku(derin, x.a.lat + (x.b.lat - x.a.lat) * f, x.a.lon + (x.b.lon - x.a.lon) * f) >= (x.dar ? 0 : 5), ad[i] + ' sığ');
    const dar = r.bacaklar.filter(x => x.dar).reduce((q, x) => q + x.mil, 0); console.log(ad[i - 1], ad[i], r.mil.toFixed(1), 'mil, dar', dar.toFixed(2)); assert.ok(dar < 3); } });
import { TIPLER } from '../public/tekne.js';
test('rüzgâr: sert hamle konforu bozar, baştan gelen kıçtan gelenden kötüdür', () => { const J = (rv, hm) => konfor(t, deniz(.3, 3, 0, { rv, hm }), 0, 18).J; // kuzeye gidiş, rv<0 baştan
  assert.ok(J(-18, 32) > J(-18, 20)); assert.ok(J(18, 32) > J(18, 20)); assert.ok(J(-18, 24) > J(18, 24)); assert.equal(J(0, 0), J(5, 8)); });
test('göreli yön adları', () => { const l = [[0, 0, 'baştan'], [45, 0, 'sancak baş omuzluktan'], [315, 0, 'iskele baş omuzluktan'], [90, 0, 'sancak bordadan'], [180, 0, 'kıçtan'], [10, 350, 'sancak baş omuzluktan'], [200, 330, 'iskele kıç omuzluktan']];
  for (const [g, r, s] of l) assert.equal(goreliYon(g, r), s); });
test('sert hamleli bölgenin çevresinden dolaşır', () => { const w = hava({ ru: 10, hm: la => la < 36.45 ? 42 : 12 }), p = new Planlayici(derin, w, T, 8), A = p.suya({ lat: 36.35, lon: 27.0 }), C = p.suya({ lat: 36.35, lon: 27.65 }), r = p.rota(A, C, 1), k = p.kisa(A, C, 1);
  assert.ok(Math.max(...r.bacaklar.map(x => x.b.lat)) > Math.max(...k.bacaklar.map(x => x.b.lat)) + .03); });
test('her tekne cinsi rota verir ve azami hızını aşmaz', () => { for (const [tip, x] of Object.entries(TIPLER)) { const p = new Planlayici(derin, hava({ h1: .8, t1: 4, x1: 1, y1: -1, ru: 10, rv: -10, hm: 20 }), { ...x, tip }, 2.5), r = p.rota(p.suya(BODRUM), p.suya(DATCA), 1);
  assert.ok(r, tip); for (const b of r.bacaklar) assert.ok(b.V <= x.azami && Number.isFinite(b.J), tip); console.log(tip, 'yalpa', p.t.yalpa.toFixed(1), 'J', r.J.toFixed(2), r.sure.toFixed(1) + 'sa', [...new Set(r.bacaklar.map(b => b.V))].join('/')); } });
