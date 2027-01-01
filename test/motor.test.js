import test from 'node:test'; import assert from 'node:assert/strict';
import { konfor, tekneHazirla, karsilasmaPeriyodu, yerHizi, mesafe, goreliYon } from '../public/motor.js';
import { hava, plan } from '../tools/test-ortak.mjs';
const T = { boy: 20, en: 5.3, cekim: 1.6, deplasman: 40, seyir: 18, azami: 26, stabilizor: false }, t = tekneHazirla(T);
const yakin = (x, y, e) => assert.ok(Math.abs(x - y) <= e, `${x} ~ ${y}`);
const deniz = (H, P, gittigi, o = {}) => ({ ru: 0, rv: 0, au: 0, av: 0, dalga: [{ H, T: P, u: Math.sin(gittigi), v: Math.cos(gittigi) }], ...o });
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
const kapaliDegil = ({ p, r, k }) => { for (const x of [...r.bacaklar, ...k.bacaklar]) assert.ok(p.d.seviye(x.a, x.b) < 2); }, enKuzey = r => Math.max(...r.bacaklar.map(x => x.b.lat));
test('sakin denizde seyir hızı ve kısa yola yakın rota; hiçbir bacak kapalı hücreden geçmez', async () => {
  for (const [a, c] of [[BODRUM, DATCA], [BODRUM, SYMI], [BATI, SYMI]]) { const o = await plan(hava(), T, 2, a, c), { r, k, A, C } = o; kapaliDegil(o);
    for (const x of r.bacaklar) if (!x.dar) yakin(x.V, 18, .01);
    assert.ok(r.mil <= k.mil * 1.06 && r.mil >= mesafe(A, C) - .01, `${r.mil} ${k.mil}`); yakin(r.sure, r.bacaklar.reduce((q, x) => q + x.mil / x.V, 0), .01); } });
test('sert denizde yavaşlar ve kısa yoldan daha konforludur', async () => { const { r, k } = await plan(hava({ h1: 1.5, t1: 4.8, x1: 0, y1: 1 }), T, 6, SYMI, BODRUM);
  assert.ok(r.J < k.J, `${r.J} ${k.J}`); assert.ok(r.maliyet <= k.maliyet); assert.ok(r.bacaklar.some(x => x.V < 18)); });
const G = { lat: 36.35, lon: 27.0 }, Y = { lat: 36.35, lon: 27.65 };
test('yalnız bir tarafta dalga varsa sakin tarafa sapar', async () => { const { r, k } = await plan(hava({ h1: la => la < 36.45 ? 2 : .1, t1: 5, x1: -1, y1: 0 }), T, 6, G, Y); assert.ok(enKuzey(r) > enKuzey(k) + .03); assert.ok(r.J < k.J); });
import { TIPLER } from '../public/tekne.js';
test('rüzgâr: sert hamle konforu bozar, baştan gelen kıçtan gelenden kötüdür', () => { const J = (rv, hm) => konfor(t, deniz(.3, 3, 0, { rv, hm }), 0, 18).J; // kuzeye gidiş, rv<0 baştan
  assert.ok(J(-18, 32) > J(-18, 20)); assert.ok(J(18, 32) > J(18, 20)); assert.ok(J(-18, 24) > J(18, 24)); assert.equal(J(0, 0), J(5, 8)); });
test('göreli yön adları', () => { const l = [[0, 0, 'baştan'], [45, 0, 'sancak baş omuzluktan'], [315, 0, 'iskele baş omuzluktan'], [90, 0, 'sancak bordadan'], [180, 0, 'kıçtan'], [10, 350, 'sancak baş omuzluktan'], [200, 330, 'iskele kıç omuzluktan']];
  for (const [g, r, s] of l) assert.equal(goreliYon(g, r), s); });
test('sert hamleli bölgenin çevresinden dolaşır', async () => { const { r, k } = await plan(hava({ ru: 10, hm: la => la < 36.45 ? 42 : 12 }), T, 8, G, Y); assert.ok(enKuzey(r) > enKuzey(k) + .03); });
test('her tekne cinsi rota verir ve azami hızını aşmaz', async () => { for (const [tip, x] of Object.entries(TIPLER)) { const { r } = await plan(hava({ h1: .8, t1: 4, x1: 1, y1: -1, ru: 10, rv: -10, hm: 20 }), { ...x, tip }, 2.5, BODRUM, DATCA);
  for (const b of r.bacaklar) assert.ok(b.V <= x.azami && Number.isFinite(b.J), tip); } });
