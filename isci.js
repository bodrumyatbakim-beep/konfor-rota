// Hesap arka planda yapılır ki harita donmasın.
import { Planlayici, Kaba, Karolar } from './motor.js';
import { havaIndir, izgaraSec } from './hava.js';
import { ac, karoAdi } from './bolge.js';
const DERINLIK = 'konfor-derinlik-1', TAHMIN = 'konfor-tahmin', SAAT = 3600e3; // karo verisi yenilenirse DERINLIK adı değişmeli
const depo = ad => caches.open(ad).catch(() => null);
let kaba, karolar, hazir, sonNo = -1, havalar = []; // { hava, alindi }
async function kur() {
  const r = await fetch('kaba.dat'); if (!r.ok) throw new Error('Deniz haritası indirilemedi.'); kaba = new Kaba(await ac(await r.arrayBuffer()));
  caches.keys().then(l => l.forEach(k => k.startsWith('konfor-derinlik-') && k !== DERINLIK && caches.delete(k))).catch(() => {});
  karolar = new Karolar(kaba, async k => { const u = karoAdi(k), d = await depo(DERINLIK); let c = await d?.match(u);
    if (!c) { try { c = await fetch(u); } catch { throw new Error('Bu bölgenin derinliği telefonda yok ve internet bağlantısı kurulamadı.'); } if (!c.ok) throw new Error('Derinlik karosu indirilemedi.'); await d?.put(u, c.clone()).catch(() => {}); }
    return ac(await c.arrayBuffer()); });
  const t = await depo(TAHMIN); // telefonda saklanan son tahminler
  for (const q of await t?.keys() ?? []) { try { const c = await t.match(q), m = JSON.parse(c.headers.get('x-bilgi') ?? 'null'); if (!m) { await t.delete(q); continue; }
    const f = new Float32Array(await c.arrayBuffer()), n = m.hava.nt * m.hava.ny * m.hava.nx, alan = {}; m.adlar.forEach((a, i) => alan[a] = f.slice(i * n, i * n + n)); havalar.push({ hava: { ...m.hava, alan }, alindi: m.alindi, ad: q.url }); } catch { await t.delete(q); } }
  havalar.sort((a, b) => b.alindi - a.alindi);
}
async function sakla(h) {
  const t = await depo(TAHMIN); if (!t) return; const adlar = Object.keys(h.hava.alan), { alan, ...hava } = h.hava, n = hava.nt * hava.ny * hava.nx, f = new Float32Array(n * adlar.length); adlar.forEach((a, i) => f.set(alan[a], i * n));
  h.ad = new URL('tahmin-' + h.alindi, location).href; await t.put(h.ad, new Response(f, { headers: { 'x-bilgi': JSON.stringify({ alindi: h.alindi, adlar, hava }) } })).catch(() => {});
  while (havalar.length > 4) { const e = havalar.pop(); if (e.ad) await t.delete(e.ad); }
}
const kapsar = (h, k) => h.lat0 <= k.guney + 1e-6 && h.lon0 <= k.bati + 1e-6 && h.lat0 + (h.ny - 1) * h.adim >= k.kuzey - 1e-6 && h.lon0 + (h.nx - 1) * h.adim >= k.dogu - 1e-6;
async function havaSagla(k) { // kutuyu kapsayan taze tahmin; internet yoksa eldeki
  const g = izgaraSec(kaba, k), uygun = havalar.filter(h => kapsar(h.hava, k)), taze = uygun.find(h => Date.now() - h.alindi < SAAT && h.hava.adim <= g.adim); if (taze) return taze;
  if (!g.nokta.length) throw new Error('Burada deniz yok.');
  try { const h = { hava: await havaIndir(g), alindi: Date.now() }; havalar.unshift(h); await sakla(h); return h; }
  catch (e) { const eski = uygun.find(h => (Date.now() - h.alindi) / SAAT < h.hava.nt - 12); if (eski) return eski; throw new Error(e instanceof TypeError ? 'Tahmin alınamadı: internet bağlantısı yok.' : e.message); }
}
const bildir = h => postMessage({ tur: 'hava', hava: h.hava, alindi: h.alindi, tip: kaba.tip });
onmessage = async ({ data: q }) => {
  if (q.tur === 'rota') sonNo = q.no; const eski = () => q.no !== sonNo;
  try {
    await (hazir ??= kur().catch(e => { hazir = null; throw e instanceof TypeError ? new Error('Deniz haritası indirilemedi: internet bağlantısı yok.') : e; }));
    if (q.tur === 'hava') return bildir(await havaSagla(q.kutu).catch(e => { if (q.ilk && havalar[0]) return havalar[0]; throw e; }));
    const k = kaba.kutu(q.a, q.b); if (!k) throw new Error('Bu iki nokta arasında denizden bir yol bulunamadı. İşaretleri denize yakın koy.');
    const h = await havaSagla(k), { hava, alindi } = h; if (eski()) return; bildir(h);
    const son = hava.t0 + hava.nt - 1; if (q.kalkis < hava.t0 || q.kalkis >= son) throw new Error('Kalkış saati 8 günlük tahminin dışında.');
    const p = new Planlayici(karolar, hava, q.tekne, q.agirlik), u = await p.hazirla(q.a, q.b, q.kalkis); if (eski()) return; if (!u) throw new Error('Bu iki nokta arasında güvenli derinlikte bir yol bulunamadı.');
    const { a, b } = u, r = p.rota(a, b, q.kalkis); if (!r) throw new Error('Bu iki nokta arasında güvenli derinlikte bir yol bulunamadı.');
    if (r.varis > son) throw new Error('Varış saati 8 günlük tahmini aşıyor. Daha erken bir kalkış ya da ara liman seç.');
    postMessage({ tur: 'rota', no: q.no, r, k: p.kisa(a, b, q.kalkis), a, b, emniyet: p.emniyet, yalpa: p.t.yalpa, alindi });
    const l = [];
    for (let d = 0; d <= 24; d += 3) { await new Promise(r => setTimeout(r)); if (eski()) return; // yeni istek gelirse bırak
      const x = p.rota(a, b, q.kalkis + d); if (x && x.varis <= son) l.push({ d, J: x.J, enJ: x.enJ, enH: x.enH, sure: x.sure, kalkis: x.kalkis }); }
    postMessage({ tur: 'saatler', no: q.no, l });
  } catch (e) { postMessage({ tur: 'hata', no: q.no, mesaj: e.message }); }
};
