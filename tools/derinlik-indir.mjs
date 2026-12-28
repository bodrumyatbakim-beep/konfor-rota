// EMODnet derinlik verisini indirir; tam çözünürlükte sıkıştırıp saklar.
import { writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { BOLGE as B, PY, PX, piksel } from '../public/bolge.js';
const url = 'https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage&coverageId=emodnet__mean' +
  `&format=image/tiff&subset=Lat(${B.guney},${B.kuzey})&subset=Long(${B.bati},${B.dogu})`;
const r = await fetch(url);
if (!r.ok || !r.headers.get('content-type')?.includes('tiff')) throw new Error('Derinlik servisi hata verdi: ' + r.status);
const buf = await r.arrayBuffer(), v = new DataView(buf);
const le = v.getUint16(0) === 0x4949;
const ifd = v.getUint32(4, le), tag = {};
for (let i = 0; i < v.getUint16(ifd, le); i++) {
  const o = ifd + 2 + i * 12, tip = v.getUint16(o + 2, le), n = v.getUint32(o + 4, le);
  const boy = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8 }[tip] ?? 1;
  const p = n * boy <= 4 ? o + 8 : v.getUint32(o + 8, le);
  tag[v.getUint16(o, le)] = Array.from({ length: Math.min(n, 100000) }, (_, k) =>
    tip === 3 ? v.getUint16(p + 2 * k, le) : tip === 4 ? v.getUint32(p + 4 * k, le) : tip === 12 ? v.getFloat64(p + 8 * k, le) : 0);
}
const W = tag[256][0], H = tag[257][0];
if (tag[259]?.[0] > 1 || tag[258][0] !== 32) throw new Error('Beklenmeyen TIFF biçimi');
if (W !== PX || H !== PY) throw new Error(`Beklenmeyen boyut ${W}x${H}`);
const px = new Float32Array(W * H);
if (tag[324]) {
  const tw = tag[322][0], th = tag[323][0], nx = Math.ceil(W / tw);
  tag[324].forEach((off, i) => { for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
    const X = (i % nx) * tw + x, Y = Math.floor(i / nx) * th + y;
    if (X < W && Y < H) px[Y * W + X] = v.getFloat32(off + 4 * (y * tw + x), le);
  } });
} else {
  const rps = tag[278]?.[0] ?? H;
  tag[273].forEach((off, i) => { for (let k = 0; k < rps * W && i * rps * W + k < W * H; k++) px[i * rps * W + k] = v.getFloat32(off + 4 * k, le); });
}
// Çıktı satır 0 = güney. Geçersiz piksel kara sayılır.
const out = new Uint8Array(PY * PX);
for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
  const z = px[Math.min(H - 1, H - 1 - y) * W + Math.min(W - 1, x)];
  out[y * PX + x] = Number.isFinite(z) && z < 0 && z > -9000 ? Math.min(255, Math.floor(-z * 5)) : 0;
}
// OpenStreetMap kıyı çizgisi: EMODnet'in kaçırdığı adacıkları kapatır.
const q = `[out:json][timeout:150];way["natural"="coastline"](${B.guney},${B.bati},${B.kuzey},${B.dogu});out geom;`;
const o = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'route-planner-dev' } });
if (!o.ok) throw new Error('Kıyı çizgisi alınamadı: ' + o.status);
const kiyi = (await o.json()).elements; if (kiyi.length < 100) throw new Error('Kıyı çizgisi eksik geldi');
let yeni = 0;
for (const w of kiyi) for (let i = 1; i < w.geometry.length; i++) { const a = w.geometry[i - 1], b = w.geometry[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(b.lat - a.lat), Math.abs(b.lon - a.lon)) * 960 * 4));
  for (let k = 0; k <= n; k++) { const p = piksel(a.lat + (b.lat - a.lat) * k / n, a.lon + (b.lon - a.lon) * k / n); if (p >= 0 && out[p]) { if (out[p] >= 25) yeni++; out[p] = 0; } } }
console.log('kıyı parçası', kiyi.length, '; EMODnet derin derken kıyı olan piksel', yeni);
const gz = gzipSync(out, { level: 9 });
await writeFile(new URL('../public/derinlik.dat', import.meta.url), gz);
console.log(`${W}x${H} piksel; kara/sığ piksel oranı`, (out.filter(d => d < 25).length / out.length).toFixed(2), 'dosya KB', gz.length >> 10);
