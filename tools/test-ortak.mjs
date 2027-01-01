// Testlerin ortak kurulumu: gerçek karolar, yapay hava
import { readFile } from 'node:fs/promises';
import { ac, karoAdi } from '../public/bolge.js'; import { Kaba, Karolar, Planlayici } from '../public/motor.js';
const P = new URL('../public/', import.meta.url); export const kaba = new Kaba(await ac(await readFile(new URL('kaba.dat', P)))), karolar = new Karolar(kaba, async k => ac(await readFile(new URL(karoAdi(k), P))));
export function hava(o = {}, k = { guney: 36, kuzey: 37.75, bati: 26.5, dogu: 29.5 }, adim = .125, nt = 48) {
  const v = { ru: 0, rv: 0, hm: 0, au: 0, av: 0, h1: 0, t1: 4, x1: 0, y1: -1, h2: 0, t2: 5, x2: 0, y2: -1, ...o }, ny = Math.round((k.kuzey - k.guney) / adim) + 1, nx = Math.round((k.dogu - k.bati) / adim) + 1, alan = {};
  for (const a in v) { alan[a] = new Float32Array(nt * ny * nx); for (let z = 0; z < nt; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) alan[a][(z * ny + y) * nx + x] = typeof v[a] === 'function' ? v[a](k.guney + y * adim, k.bati + x * adim, z) : v[a]; }
  return { lat0: k.guney, lon0: k.bati, adim, ny, nx, t0: 0, nt, alan }; }
export const nk = ([lat, lon]) => ({ lat, lon });
export async function plan(w, T, ag, a, b, t0 = 1) { const p = new Planlayici(karolar, w, T, ag), u = await p.hazirla(a, b, t0); return u && { p, A: u.a, C: u.b, r: p.rota(u.a, u.b, t0), k: p.kisa(u.a, u.b, t0) }; }
