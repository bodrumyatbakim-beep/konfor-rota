// Hesap arka planda yapılır ki harita donmasın.
import { Planlayici } from './motor.js';
import { havaIndir } from './hava.js';
import { BOLGE, derinlikAc } from './bolge.js';
const ANAHTAR = JSON.stringify(BOLGE) + ' hamle'; // veri biçimi değişince eski kopya kullanılmaz
let derin, hava, alindi = 0, bekleyen;
const veri = () => bekleyen ??= veriAl().finally(() => bekleyen = null); // aynı anda iki kez indirme
async function veriAl() {
  if (!derin) { const r = await fetch('derinlik.dat'); if (!r.ok) throw new Error('Derinlik dosyası bulunamadı'); derin = await derinlikAc(await r.arrayBuffer()); }
  if (hava && Date.now() - alindi < 3600e3) return;
  const kutu = await caches.open('konfor-tahmin').catch(() => null);
  if (!hava && kutu) { // telefonda saklanan son tahmin
    const r = await kutu.match('tahmin');
    if (r) { const s = await r.json(); if (s.bolge === ANAHTAR) { hava = s.hava; for (const k in hava.alan) hava.alan[k] = Float32Array.from(hava.alan[k]); alindi = s.alindi; } }
    if (hava && Date.now() - alindi < 3600e3) return;
  }
  try {
    hava = await havaIndir(derin); alindi = Date.now();
    const alan = {}; for (const k in hava.alan) alan[k] = Array.from(hava.alan[k], x => +x.toFixed(3));
    await kutu?.put('tahmin', new Response(JSON.stringify({ bolge: ANAHTAR, alindi, hava: { ...hava, alan } }))).catch(() => {});
  } catch (e) { if (!hava) throw new Error(e instanceof TypeError ? 'Tahmin alınamadı: internet bağlantısı yok.' : e.message); } // eldeki eski tahminle devam
}
onmessage = async ({ data: q }) => {
  try {
    await veri();
    if (q.tur === 'hava') return postMessage({ tur: 'hava', hava, derin, alindi });
    const son = hava.t0 + hava.nt - 1;
    if (q.kalkis < hava.t0 || q.kalkis >= son) throw new Error('Kalkış saati 5 günlük tahminin dışında.');
    const p = new Planlayici(derin, hava, q.tekne, q.agirlik), a = p.suya(q.a), b = p.suya(q.b);
    if (!a || !b) throw new Error((a ? 'Varış' : 'Kalkış') + ' noktasının 2 mil çevresinde yeterince derin deniz yok ya da nokta bölge dışında.');
    const r = p.rota(a, b, q.kalkis); if (!r) throw new Error('Bu iki nokta arasında güvenli derinlikte bir yol bulunamadı.');
    if (r.varis > son) throw new Error('Varış saati tahmin süresini aşıyor; daha erken bir kalkış seçin.');
    postMessage({ tur: 'rota', no: q.no, r, k: p.kisa(a, b, q.kalkis), a, b, emniyet: p.emniyet, yalpa: p.t.yalpa, alindi });
    const l = [];
    for (let d = 0; d <= 24; d += 3) { const x = p.rota(a, b, q.kalkis + d); if (x && x.varis <= son) l.push({ d, J: x.J, enJ: x.enJ, enH: x.enH, sure: x.sure, kalkis: x.kalkis }); }
    postMessage({ tur: 'saatler', no: q.no, l });
  } catch (e) { postMessage({ tur: 'hata', no: q.no, mesaj: e.message }); }
};
