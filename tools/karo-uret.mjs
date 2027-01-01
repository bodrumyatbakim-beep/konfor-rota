// 2. adım: inen ham veriden public/derinlik karolarını ve public/kaba.dat deniz ağını üretir.
import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';
import { BOLGE as B, N, KY, KX, PY, PX, KENAR, pikY, pikX, karoAdi, gecitPikselleri } from '../public/bolge.js';
const K = new URL('./.onbellek/', import.meta.url), P = new URL('../public/', import.meta.url), dosya = new Set(await readdir(K)), oku = async f => gunzipSync(await readFile(new URL(f, K)));
const kiyiSay = [...dosya].filter(f => f[0] === 'k').length; if (kiyiSay < 117 && !process.argv.includes('--eksik')) throw new Error(`Kıyı verisi eksik (${kiyiSay}/117): derinlik-indir.mjs yeniden çalıştırılmalı`);
const ham = new Map(); // karo -> derinlik; açık derin karolar sabit tutulur
const DERIN = new Uint8Array(N * N).fill(255);
for (const f of dosya) { const m = f.match(/^d_(\d+)_(-?\d+)\.gz$/); if (!m) continue; const d = new Uint8Array(await oku(f)); ham.set((m[1] - B.guney) * KX + (m[2] - B.bati), d.every(x => x === 255) ? DERIN : d); }
const al = (y, x) => { if (y < 0 || x < 0 || y >= PY || x >= PX) return 0; const d = ham.get((y / N | 0) * KX + (x / N | 0)); return d ? d[y % N * N + x % N] : 0; };
const koy = (y, x, v) => { if (y < 0 || x < 0 || y >= PY || x >= PX) return; const k = (y / N | 0) * KX + (x / N | 0); let d = ham.get(k); if (!d) return; if (d === DERIN) ham.set(k, d = DERIN.slice()); d[y % N * N + x % N] = v; };
let parca = 0, kapanan = 0; // OpenStreetMap kıyı çizgisi: EMODnet'in kaçırdığı adacıkları kapatır
for (const f of dosya) if (f[0] === 'k') for (const w of JSON.parse(await oku(f))) { parca++; for (let i = 1; i < w.length; i++) { const [a, b] = [w[i - 1], w[i]], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * N * 4));
  for (let k = 0; k <= n; k++) { const y = pikY(a[0] + (b[0] - a[0]) * k / n), x = pikX(a[1] + (b[1] - a[1]) * k / n); if (al(y, x)) { if (al(y, x) >= 25) kapanan++; koy(y, x, 0); } } } }
const gecit = new Set(); gecitPikselleri((y, x) => gecit.add(y * PX + x));
// Kaba ağ: 30x30 piksellik hücre. 1 = tümü en az 5 m; 2 = karışık, içindeki her bağlı su parçası ayrı düğüm.
const H = 30, CY = PY / H, CX = PX / H, tip = new Uint8Array(CY * CX), dug = [], kenarlar = new Map(); // hücre -> [güney, kuzey, batı, doğu] kenar etiketleri
for (const [k, d] of ham) { const ky = k / KX | 0, kx = k % KX;
  for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) { const c = (ky * 32 + a) * CX + kx * 32 + b, g = new Uint8Array(H * H); let say = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) { const Y = a * H + y, X = b * H + x; if (d[Y * N + X] >= 25 || (gecit.size && gecit.has((ky * N + Y) * PX + kx * N + X))) { g[y * H + x] = 1; say++; } }
    if (!say) continue; if (say === H * H) { tip[c] = 1; continue; } tip[c] = 2;
    const e = new Int32Array(H * H).fill(-1);
    for (let i = 0; i < H * H; i++) if (g[i] && e[i] < 0) { const q = [i], no = dug.length; e[i] = no; let en = 1e9, ep = i;
      while (q.length) { const p = q.pop(), y = p / H | 0, x = p % H, m = (y - 14.5) ** 2 + (x - 14.5) ** 2; if (m < en) { en = m; ep = p; }
        if (y && g[p - H] && e[p - H] < 0) { e[p - H] = no; q.push(p - H); } if (y < H - 1 && g[p + H] && e[p + H] < 0) { e[p + H] = no; q.push(p + H); } if (x && g[p - 1] && e[p - 1] < 0) { e[p - 1] = no; q.push(p - 1); } if (x < H - 1 && g[p + 1] && e[p + 1] < 0) { e[p + 1] = no; q.push(p + 1); } }
      dug.push([c, ep]); }
    const s = [[], [], [], []]; for (let i = 0; i < H; i++) { s[0].push(e[i]); s[1].push(e[(H - 1) * H + i]); s[2].push(e[i * H]); s[3].push(e[i * H + H - 1]); } kenarlar.set(c, s); } }
const NC = CY * CX, id = (c, yan, i) => tip[c] === 1 ? c : tip[c] === 2 ? (kenarlar.get(c)[yan][i] < 0 ? -1 : NC + kenarlar.get(c)[yan][i]) : -1;
const ata = new Int32Array(NC + dug.length).map((_, i) => i), kok = i => { while (ata[i] !== i) i = ata[i] = ata[ata[i]]; return i; }, kn = [];
for (let c = 0; c < NC; c++) if (tip[c]) for (const [o, y1, y2] of [[c + CX, 1, 0], [c % CX < CX - 1 ? c + 1 : NC, 3, 2]]) { if (o >= NC || !tip[o]) continue;
  if (tip[c] === 1 && tip[o] === 1) { ata[kok(c)] = kok(o); continue; }
  const m = new Map(); for (let i = 0; i < H; i++) { const a = id(c, y1, i), b = id(o, y2, i); if (a >= 0 && b >= 0) { const q = a + '_' + b; m.set(q, (m.get(q) ?? 0) + 1); } }
  for (const [q, g] of m) { const [a, b] = q.split('_').map(Number); ata[kok(a)] = kok(b); kn.push([a, b, g]); } }
const boy = new Map(); for (let i = 0; i < ata.length; i++) if (i >= NC || tip[i] === 1) { const r = kok(i); boy.set(r, (boy.get(r) ?? 0) + 1); }
const sirali = [...boy].sort((a, b) => b[1] - a[1]), ana = sirali[0][0], yeni = new Map();
for (let c = 0; c < NC; c++) if (tip[c] === 1 && kok(c) !== ana) tip[c] = 0;
const kalan = []; dug.forEach((d, i) => { if (kok(NC + i) === ana) { yeni.set(NC + i, NC + kalan.length); kalan.push(d); } });
const var_ = new Uint8Array(NC); for (const [c] of kalan) var_[c] = 1; for (let c = 0; c < NC; c++) if (tip[c] === 2 && !var_[c]) tip[c] = 0;
const ek = kn.filter(e => kok(e[0]) === ana).map(([a, b, g]) => [yeni.get(a) ?? a, yeni.get(b) ?? b, g]);
// Karolar
await rm(new URL('derinlik/', P), { recursive: true, force: true }); await mkdir(new URL('derinlik/', P));
const kt = new Uint8Array(KY * KX); let kb = 0, adet = 0;
for (const [k, d] of ham) { const ky = k / KX | 0, kx = k % KX; let deniz = false; for (let a = 0; a < 32 && !deniz; a++) for (let b = 0; b < 32; b++) if (tip[(ky * 32 + a) * CX + kx * 32 + b]) { deniz = true; break; }
  if (!deniz) continue; const o = new Uint8Array(KENAR * KENAR); let hep = true;
  for (let y = 0; y < KENAR; y++) for (let x = 0; x < KENAR; x++) { const v = al(ky * N + y - 1, kx * N + x - 1); o[y * KENAR + x] = v; if (v < 255) hep = false; }
  if (hep) { kt[k] = 1; continue; } kt[k] = 2; const z = gzipSync(o, { level: 9 }); kb += z.length; adet++; await writeFile(new URL(karoAdi(k), P), z); }
const M = kalan.length, E = ek.length, bas = new Int32Array([M, E]), dc = Int32Array.from(kalan, d => d[0]), dp = Uint16Array.from(kalan, d => d[1]), ea = Int32Array.from(ek, e => e[0]), eb = Int32Array.from(ek, e => e[1]), eg = Uint8Array.from(ek, e => e[2]);
const hepsi = gzipSync(Buffer.concat([bas, dc, ea, eb, dp, eg, kt, tip].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))), { level: 9 }); await writeFile(new URL('kaba.dat', P), hepsi);
console.log({ karo: ham.size, parca, kapanan, dosya: adet, derinKaro: kt.filter(x => x === 1).length, MB: +(kb / 2 ** 20).toFixed(1), kabaKB: hepsi.length >> 10, acik: tip.filter(x => x === 1).length, karisik: M, kenar: E, buyukParcalar: sirali.slice(0, 6).map(([r, n]) => [n, r < NC ? [30 + (r / CX | 0) / 32, -6 + r % CX / 32] : [30 + (dug[r - NC][0] / CX | 0) / 32, -6 + dug[r - NC][0] % CX / 32]]) });
