// Canlı konum: GPS noktasının rotadaki yeri. Harita ve ekrandan bağımsızdır, test edilebilir.
import { mesafe, kerteriz } from './motor.js';
const RAD = Math.PI / 180, derece = r => (r / RAD + 360) % 360;
const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / RAD;
// bc: bacaklar; p: {lat,lon}; onceki: son bilinen bacak (kesişen rotalarda zıplamayı önler)
export function rotadaKonum(bc, p, onceki = 0) {
  const l = bc.map((b, i) => {
    const c = Math.cos(p.lat * RAD) * 60, bx = (b.b.lon - b.a.lon) * c, by = (merc(b.b.lat) - merc(b.a.lat)) * c, x = (p.lon - b.a.lon) * c, y = (merc(p.lat) - merc(b.a.lat)) * c; // haritadaki düz çizgi: uzun bacakta da doğru
    const t = Math.max(0, Math.min(1, (x * bx + y * by) / (bx * bx + by * by || 1e-12)));
    return { i, t, sapma: Math.hypot(x - t * bx, y - t * by), taraf: bx * y - by * x > 0 ? 'iskelede' : 'sancakta' };
  });
  const en = Math.min(...l.map(x => x.sapma));
  const k = l.find(x => x.i === onceki && x.sapma <= en + 0.02) ?? l.find(x => x.i > onceki && x.sapma <= en + 0.02) ?? l.find(x => x.sapma === en);
  const b = bc[k.i], donuse = b.mil * (1 - k.t), sonra = bc.slice(k.i + 1);
  const kalan = donuse + sonra.reduce((s, x) => s + x.mil, 0);
  return { ...k, bacak: b, donuse, kalan, sure: donuse / b.sog + sonra.reduce((s, x) => s + x.t1 - x.t0, 0), sonraki: bc[k.i + 1] ?? null,
    basta: k.i === 0 && k.t === 0 && k.sapma > 0.1, vardi: k.i === bc.length - 1 && mesafe(p, b.b) < 0.1 };
}
export const sapmaSiniri = (bacak, dogruluk = 0) => Math.max(bacak.dar ? 0.05 : 0.3, dogruluk / 1852 * 1.5);
// Sürat ve gidiş yönü: telefon verirse onunki, vermezse son noktalardan
export function hareket(gecmis, k) {
  const s = gecmis.at(-1); let hiz = k.speed != null && Number.isFinite(k.speed) ? k.speed / 0.514444 : null, yon = k.heading != null && Number.isFinite(k.heading) ? k.heading : null;
  const e = gecmis.find(x => s.t - x.t <= 30e3);
  if (e && s.t - e.t >= 3000) { const d = mesafe(e, s); hiz ??= d / ((s.t - e.t) / 3600e3); if (yon == null && d * 1852 > 15) yon = derece(kerteriz(e, s)); }
  return { hiz, yon: hiz != null && hiz < 0.7 ? null : yon };
}
