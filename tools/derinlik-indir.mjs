// 1. adım: Akdeniz'in EMODnet derinliğini ve OpenStreetMap kıyısını 1 derecelik karolar hâlinde tools/.onbellek'e indirir.
// Yarıda kalırsa yeniden çalıştırmak yeterli; inmiş karolar atlanır. 2. adım: karo-uret.mjs
import { writeFile, mkdir, access } from 'node:fs/promises';
import { inflateSync, gzipSync } from 'node:zlib';
const K = new URL('./.onbellek/', import.meta.url), N = 960; await mkdir(K, { recursive: true });
// Enlem satırı -> deniz olabilecek boylam aralığı
export const SATIRLAR = { 30: [17, 34], 31: [15, 35], 32: [11, 36], 33: [9, 36], 34: [9, 37], 35: [-6, 37], 36: [-6, 37], 37: [-3, 29], 38: [-1, 28], 39: [-1, 28], 40: [-1, 31], 41: [0, 30], 42: [2, 21], 43: [3, 18], 44: [7, 17], 45: [11, 16] };
const var_ = f => access(new URL(f, K)).then(() => true, () => false), bekle = ms => new Promise(r => setTimeout(r, ms));
const dene = async (f, ad) => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 5) throw new Error(ad + ': ' + e.message); await bekle(5000 * 2 ** i); } };
function tiff(buf) { // tek bantlı float32
  const v = new DataView(buf), le = v.getUint16(0) === 0x4949, ifd = v.getUint32(4, le), tag = {};
  for (let i = 0; i < v.getUint16(ifd, le); i++) { const o = ifd + 2 + i * 12, tip = v.getUint16(o + 2, le), n = v.getUint32(o + 4, le), boy = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8 }[tip] ?? 1, p = n * boy <= 4 ? o + 8 : v.getUint32(o + 8, le);
    tag[v.getUint16(o, le)] = Array.from({ length: Math.min(n, 100000) }, (_, k) => tip === 3 ? v.getUint16(p + 2 * k, le) : tip === 4 ? v.getUint32(p + 4 * k, le) : 0); }
  const W = tag[256][0], H = tag[257][0], z = tag[259]?.[0] ?? 1;
  if (W !== N || H !== N || tag[258][0] !== 32 || (tag[317]?.[0] ?? 1) !== 1 || ![1, 8, 32946].includes(z)) throw new Error(`Beklenmeyen TIFF ${W}x${H} sıkıştırma ${z} öngörü ${tag[317]}`);
  const px = new Float32Array(W * H), tw = tag[322]?.[0] ?? W, th = tag[323]?.[0] ?? tag[278]?.[0] ?? H, nx = Math.ceil(W / tw), of = tag[324] ?? tag[273], bo = tag[325] ?? tag[279];
  of.forEach((off, i) => { const h = Buffer.from(buf, off, bo[i]), d = z === 1 ? h : inflateSync(h), dv = new DataView(d.buffer, d.byteOffset, d.length);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const X = i % nx * tw + x, Y = (i / nx | 0) * th + y; if (X < W && Y < H) px[Y * W + X] = dv.getFloat32(4 * (y * tw + x), le); } });
  return px;
}
async function derinlik(la, lo) {
  const r = await fetch(`https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean&format=image/tiff&geotiff:compression=DEFLATE&subset=Lat(${la},${la + 1})&subset=Long(${lo},${lo + 1})`, { signal: AbortSignal.timeout(90000) });
  if (!r.ok || !r.headers.get('content-type')?.includes('tiff')) throw new Error('derinlik servisi ' + r.status);
  const px = tiff(await r.arrayBuffer()), out = new Uint8Array(N * N); // satır 0 = güney, değer = derinlik x5
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const z = px[(N - 1 - y) * N + x]; out[y * N + x] = Number.isFinite(z) && z < 0 && z > -9000 ? Math.min(255, Math.floor(-z * 5)) : 0; }
  await writeFile(new URL(`d_${la}_${lo}.gz`, K), gzipSync(out));
}
async function kiyi(la, lo) {
  const q = `[out:json][timeout:120];way["natural"="coastline"](${la},${lo},${la + 2},${lo + 2});out geom;`;
  const o = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', signal: AbortSignal.timeout(150000), body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'route-planner-dev' } });
  if (!o.ok) throw new Error('kıyı servisi ' + o.status);
  const j = await o.json(); if (j.remark) throw new Error('kıyı eksik: ' + j.remark);
  await writeFile(new URL(`k_${la}_${lo}.gz`, K), gzipSync(JSON.stringify(j.elements.map(w => w.geometry.map(g => [g.lat, g.lon])))));
  await bekle(20000); // ortak servisi yorma
}
const ds = [], ks = new Map(); let hata = 0;
for (const [s, [b, d]] of Object.entries(SATIRLAR)) for (let lo = b; lo < d; lo++) { const la = +s; if (!await var_(`d_${la}_${lo}.gz`)) ds.push([la, lo]); const kl = la - la % 2, kb = Math.floor(lo / 2) * 2; if (!await var_(`k_${kl}_${kb}.gz`)) ks.set(kl + '_' + kb, [kl, kb]); }
const kl = [...ks.values()], n = ds.length, m = kl.length; console.log('inecek derinlik karosu', n, 'kıyı parçası', m);
const isle = async (l, f, ad) => { while (l.length) { const [a, b] = l.shift(); try { await dene(() => f(a, b), `${ad} ${a} ${b}`); } catch (e) { hata++; console.log('HATA', e.message); } } };
// Kıyı servisi bir süre verip bağlantıyı kesiyor: kesilince 15 dk sus, 16 kez üst üste olmazsa bırak
const kiyilar = async () => { for (let ust = 0; kl.length;) { const p = kl.shift(); try { await kiyi(...p); ust = 0; } catch (e) { kl.push(p); console.log('kıyı', ...p, e.message, '- kalan', kl.length); if (++ust >= 16) { hata += kl.length; return; } await bekle(15 * 60e3); } } };
const t = Date.now(), sayac = setInterval(() => console.log(((Date.now() - t) / 60e3).toFixed(1) + ' dk; kalan derinlik', ds.length, 'kıyı', kl.length), 60000);
await Promise.all([...Array(5)].map(() => isle(ds, derinlik, 'derinlik')).concat([kiyilar()]));
clearInterval(sayac); console.log(hata ? hata + ' parça inmedi, yeniden çalıştır' : 'bitti'); process.exitCode = hata ? 1 : 0;
