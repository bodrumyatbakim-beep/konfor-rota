// Konfor ve rota motoru. Birimler: mil, knot, saat; fizik kısmı SI.
import { BOLGE as B, SATIR, SUTUN, DLAT, DLON, PY, PX, piksel, GECITLER } from './bolge.js';
import { TIPLER } from './tekne.js';
const g = 9.81, KN = 0.514444, RAD = Math.PI / 180;
export const YON = 32, GECIT = 6; // dar geçitte sürat, knot

// ---------- Tekne ----------
export function tekneHazirla(t) {
  const C = 0.373 + 0.023 * (t.en / t.cekim) - 0.043 * (t.boy / 100);
  const { gm, sonum, vurma } = TIPLER[t.tip] ?? TIPLER.motoryat;
  return { ...t, sonum, vurmaCarpan: vurma, yalpa: t.yalpa || (2 * C * t.en) / Math.sqrt(gm) }; // IMO yaklaşımı, GM cinse göre varsayım
}
export function karsilasmaPeriyodu(T, hizKn, mu) {
  const w = 2 * Math.PI / T;
  return 2 * Math.PI / Math.abs(w - w * w / g * hizKn * KN * Math.cos(mu));
}

// ---------- Konfor ----------
// h: {ru,rv, dalga:[{H,T,u,v}], au,av} ; u=doğu, v=kuzey bileşeni, hepsi GİTTİĞİ yön. Rüzgâr/akıntı knot.
const FREK = [[0.8, 0.25], [1, 0.5], [1.25, 0.25]]; // gerçek deniz tek periyotlu değildir
export function konfor(t, h, bas, V) {
  const hx = Math.sin(bas), hy = Math.cos(bas), v = V * KN;
  const wHeave = 2 * Math.PI / (2 * Math.PI * Math.sqrt(2 * t.cekim / g)), wRoll = 2 * Math.PI / t.yalpa;
  const sonum = t.stabilizor ? 0.4 : t.sonum + 0.003 * V;
  let a2 = 0, r2 = 0, p2 = 0, vurma = 0, risk = 0;
  for (const d of h.dalga) {
    if (d.H < 0.03) continue;
    const c = Math.max(-1, Math.min(1, hx * d.u + hy * d.v)), s2 = 1 - c * c;
    const c0 = g * d.T / (2 * Math.PI), U = (h.au * d.u + h.av * d.v) * KN;
    // Karşı akıntı dalgayı kısaltır ve dikleştirir
    const q = Math.max(0.6, 0.5 * (1 + Math.sqrt(Math.max(0, 1 + 4 * U / c0))));
    const buyut = Math.min(1.6, 1 / Math.sqrt(Math.max(0.2, q * (q + 2 * U / c0))));
    const H = d.H * buyut, z = H / 4;
    for (const [f, p] of FREK) {
      const w0 = f * 2 * Math.PI / d.T, k = w0 * w0 / g / (q * q), w = Math.sqrt(g * k);
      const we = Math.abs(w - k * v * c);
      const yum = 1 / (1 + (k * t.boy * c / 2) ** 2 / 3 + (k * t.en / 2) ** 2 * s2 / 3);
      const r = we / wHeave, dyn = 1 / Math.sqrt((1 - r * r) ** 2 + (0.9 * r) ** 2);
      const bp = k * 0.25 * t.boy * c;
      a2 += p * (we * we * z * yum * dyn) ** 2 * (1 + bp * bp);
      p2 += p * (k * z * yum * c) ** 2;
      const rr = we / wRoll;
      r2 += p * (k * z * yum) ** 2 * s2 / ((1 - rr * rr) ** 2 + (2 * sonum * rr) ** 2);
    }
    // Yüksek süratte baştan vuruş (Savitsky-Brown yaklaşımı)
    const fn = V / Math.sqrt(t.boy * 3.281);
    if (c < 0 && fn > 1) {
      const CD = t.deplasman / (1.025 * t.en ** 3);
      vurma += t.vurmaCarpan * 0.0104 * (H / t.en) * 1.07 * fn * fn * (t.boy / t.en / CD) * g * 0.5 * -c * Math.min(1, fn - 1);
    }
    // Kıçtan dik dalgayla aynı süratte gitmek: dümen dinlememe / savrulma
    const cd = c0 * q, dik = H * g / (2 * Math.PI * cd * cd);
    if (c > 0.7 && dik > 0.03) risk = Math.max(risk, Math.exp(-(((v * c - cd) / (0.2 * cd)) ** 2)) * Math.min(1, (dik - 0.03) / 0.03) * Math.min(1, H / 1.5));
  }
  const ivme = Math.sqrt(a2 + vurma * vurma), yalpa = Math.sqrt(r2) / RAD, basvurma = Math.sqrt(p2) / RAD;
  // Rüzgâr: hamle hızı, ortalama rüzgârın yönünde
  const ort = Math.hypot(h.ru, h.rv), hamle = Math.max(ort, h.hm ?? 0), bas_ = ort > 0.1 ? Math.max(0, -(h.ru * hx + h.rv * hy) / ort) * hamle : 0;
  const serpinti = Math.max(0, bas_ + V - 25) / 25 * Math.min(1, bas_ / 10); // teknede hissedilen baş rüzgârı
  const sagnak = Math.max(0, hamle - 20) / 10; // yönü ne olursa olsun sert hamle
  const J = Math.sqrt((ivme / 0.5) ** 2 + (yalpa / 2.5) ** 2 + (basvurma / 3) ** 2 + serpinti ** 2 + sagnak ** 2 + (2 * risk) ** 2);
  return { J, ivme, yalpa, basvurma, vurma, risk, hamle };
}
export const etiket = J => J < 0.5 ? 'Çok rahat' : J < 1 ? 'Rahat' : J < 1.7 ? 'Orta' : J < 2.6 ? 'Rahatsız' : 'Sert';

// Bir şeyin geldiği yönün (derece) tekneye göre adı
export function goreliYon(gelis, rota) {
  const a = ((gelis - rota) % 360 + 540) % 360 - 180, f = Math.abs(a), taraf = a > 0 ? 'sancak' : 'iskele';
  return f < 20 ? 'baştan' : f > 160 ? 'kıçtan' : taraf + (f < 70 ? ' baş omuzluktan' : f <= 110 ? ' bordadan' : ' kıç omuzluktan');
}
// Yere göre sürat (akıntı üçgeni). Tekne rotada kalamıyorsa 0.
export function yerHizi(V, h, yon) {
  const x = Math.sin(yon), y = Math.cos(yon), ileri = h.au * x + h.av * y, yan = h.au * y - h.av * x;
  return V <= Math.abs(yan) ? 0 : Math.max(0, Math.sqrt(V * V - yan * yan) + ileri);
}
// Saatlik maliyet: zaman + yakıt (ideal sürat = seyir hızı) + konfor
const oran = (t, V, J, agirlik) => 1 + 0.5 * (V / t.seyir) ** 3 + agirlik * J * J +
  (V > t.seyir ? 0.8 * ((V - t.seyir) / (t.azami - t.seyir)) ** 2 : 0); // azamiye yaklaşmak ancak belirgin fayda varsa
const hizlar = t => { const a = []; for (let v = Math.min(6, t.seyir); v < t.azami; v++) a.push(v); a.push(t.azami); return a; };

// ---------- Hava ----------
// hava: {lat0,lon0,adim,ny,nx,t0,nt, alan:{ad:Float32Array(nt*ny*nx)}}
const ALAN = ['ru', 'rv', 'hm', 'au', 'av', 'h1', 't1', 'x1', 'y1', 'h2', 't2', 'x2', 'y2'];
export function havaAl(w, lat, lon, saat) {
  const kis = (x, m) => Math.max(0, Math.min(m, x));
  const y = kis((lat - w.lat0) / w.adim, w.ny - 1), x = kis((lon - w.lon0) / w.adim, w.nx - 1), z = kis(saat - w.t0, w.nt - 1);
  const y0 = Math.min(w.ny - 2, y | 0), x0 = Math.min(w.nx - 2, x | 0), z0 = Math.min(w.nt - 2, z | 0), o = {};
  const fy = y - y0, fx = x - x0, fz = z - z0;
  for (const ad of ALAN) {
    const a = w.alan[ad]; let s = 0;
    for (let i = 0; i < 8; i++) {
      const p = (i & 1 ? fx : 1 - fx) * (i & 2 ? fy : 1 - fy) * (i & 4 ? fz : 1 - fz);
      if (p) s += p * a[((z0 + (i >> 2)) * w.ny + y0 + ((i >> 1) & 1)) * w.nx + x0 + (i & 1)];
    }
    o[ad] = s;
  }
  const d = (H, T, X, Y) => { const n = Math.hypot(X, Y) || 1; return { H, T: Math.max(1.5, T), u: X / n, v: Y / n }; };
  return { ru: o.ru, rv: o.rv, hm: o.hm, au: o.au, av: o.av, dalga: [d(o.h1, o.t1, o.x1, o.y1), d(o.h2, o.t2, o.x2, o.y2)] };
}

// ---------- Izgara ----------
const COS = Math.cos((B.guney + B.kuzey) / 2 * RAD);
const hucre = (lat, lon) => { const s = Math.floor((lat - B.guney) / DLAT), c = Math.floor((lon - B.bati) / DLON);
  return s < 0 || c < 0 || s >= SATIR || c >= SUTUN ? -1 : s * SUTUN + c; };
export function mesafe(a, b) { return Math.hypot((b.lat - a.lat) * 60, (b.lon - a.lon) * 60 * Math.cos((a.lat + b.lat) / 2 * RAD)); }
export function kerteriz(a, b) { return Math.atan2((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * RAD), b.lat - a.lat); }
const ara = (a, b, f) => ({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f });

const obeb = (a, b) => b ? obeb(b, a % b) : a, HAMLE = [];
for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (obeb(Math.abs(x), Math.abs(y)) === 1) {
  const gec = new Set(), n = 24; // kenarın içinden geçtiği hücreler
  for (let i = 1; i <= n; i++) gec.add(Math.round(y * i / n) + ',' + Math.round(x * i / n));
  HAMLE.push({ x, y, gec: [...gec].map(s => s.split(',').map(Number)), mil: Math.hypot(y * DLAT * 60, x * DLON * 60 * COS), yon: Math.atan2(x * DLON * COS, y * DLAT) });
}

// Seyredilebilir deniz: açıkta kaba hücreler, kıyıda ~115 m'lik derinlik pikselleri.
export class Deniz {
  // sig: 0 güvenli, 1 dar/sığ geçit (veriye göre en az su çekimi + 0,5 m), 2 kapalı
  constructor(derinlik, emniyet, asgari) {
    this.emniyet = emniyet; this.asgari = asgari;
    const sig = new Uint8Array(PY * PX), n = SATIR * SUTUN;
    for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) if (derinlik[y * PX + x] < emniyet * 5) // sığlığa bir piksel pay
      for (let b = Math.max(0, y - 1); b <= Math.min(PY - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(PX - 1, x + 1); a++) sig[b * PX + a] = 1;
    for (let i = 0; i < sig.length; i++) if (derinlik[i] < asgari * 5) sig[i] = 2;
    for (const ge of GECITLER) for (let k = 1; k < ge.yol.length; k++) { // bilinen geçitler: dar geçit olarak açılır
      const [a, b] = [ge.yol[k - 1], ge.yol[k]].map(([lat, lon]) => ({ lat, lon })), r = Math.ceil(ge.yarim / 60 * 960 * 1.3) + 1;
      for (let f = 0; f <= 1; f += 0.05) { const m = { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }, p = piksel(m.lat, m.lon);
        for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const j = p + y * PX + x, o = { lat: B.guney + ((j / PX | 0) + 0.5) / 960, lon: B.bati + (j % PX + 0.5) / 960 }; if (sig[j] === 2 && mesafe(m, o) <= ge.yarim) sig[j] = 1; } }
    }
    this.sig = sig; this.tam = new Uint8Array(n); this.kiyi = new Uint8Array(n); this.la = new Float64Array(n); this.lo = new Float64Array(n); this.var = new Uint8Array(n);
    for (let i = 0; i < n; i++) { // her hücrenin düğümü: ortaya en yakın güvenli piksel
      const s = i / SUTUN | 0, c = i % SUTUN; let say = 0, en = 1e9, ey = 0, ex = 0;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const v = sig[(s * 5 + y) * PX + c * 6 + x]; if (v > 1) continue; if (!v) say++; const m = (y - 2) ** 2 + (x - 2.5) ** 2 + v * 100; if (m < en) { en = m; ey = y; ex = x; } }
      if (en === 1e9) continue; this.var[i] = 1;
      if (say === 30) { this.tam[i] = 1; this.la[i] = B.guney + (s + 0.5) * DLAT; this.lo[i] = B.bati + (c + 0.5) * DLON; }
      else { this.la[i] = B.guney + (s * 5 + ey + 0.5) / 960; this.lo[i] = B.bati + (c * 6 + ex + 0.5) / 960; }
    }
    for (let i = 0; i < n; i++) if (!this.tam[i]) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const s = (i / SUTUN | 0) + y, c = i % SUTUN + x; if (s >= 0 && c >= 0 && s < SATIR && c < SUTUN) this.kiyi[s * SUTUN + c] = 1; }
    // Birbirine bağlı en büyük deniz; kapalı göl ve ceplere rota aranmaz
    const e = new Int32Array(n).fill(-1), boy = [], komsu = HAMLE.filter(h => Math.abs(h.x) < 2 && Math.abs(h.y) < 2);
    for (let i = 0; i < n; i++) if (this.var[i] && e[i] < 0) { const q = [i], no = boy.length; let k = 0; e[i] = no;
      while (q.length) { const j = q.pop(); k++; for (const h of komsu) { const o = this.git(j, h); if (o >= 0 && e[o] < 0) { e[o] = no; q.push(o); } } } boy.push(k); }
    const buyuk = boy.indexOf(Math.max(...boy)); for (let i = 0; i < n; i++) if (e[i] !== buyuk) this.var[i] = 0;
  }
  nokta(i) { return { lat: this.la[i], lon: this.lo[i] }; }
  duzMu(i, h) { if (!this.tam[i]) return false; for (const [y, x] of h.gec) if (!this.tam[i + y * SUTUN + x]) return false; return true; }
  git(i, h) { // i'den hamleyle varılan düğüm, yol kapalıysa -1
    const S = (i / SUTUN | 0) + h.y, C = i % SUTUN + h.x; if (S < 0 || C < 0 || S >= SATIR || C >= SUTUN) return -1;
    const j = S * SUTUN + C; return this.var[j] && (this.duzMu(i, h) || this.seviye(this.nokta(i), this.nokta(j)) < 2) ? j : -1;
  }
  seviye(a, b) { // hat üzerindeki en kötü durum
    const n = Math.max(1, Math.ceil(mesafe(a, b) / 0.025)); let k = 0;
    for (let i = 0; i <= n; i++) { const p = piksel(a.lat + (b.lat - a.lat) * i / n, a.lon + (b.lon - a.lon) * i / n); if (p < 0 || this.sig[p] > 1) return 2; if (this.sig[p]) k = 1; }
    return k;
  }
}
const denizler = new WeakMap();
function denizAl(derinlik, emniyet, asgari) { let d = denizler.get(derinlik); if (d?.emniyet !== emniyet || d.asgari !== asgari) denizler.set(derinlik, d = new Deniz(derinlik, emniyet, asgari)); return d; }

export class Planlayici {
  constructor(derinlik, hava, tekne, agirlik) {
    this.hava = hava; this.t = tekneHazirla(tekne); this.ag = agirlik; this.hiz = hizlar(this.t);
    this.emniyet = Math.max(5, this.t.cekim + 3); // metre
    this.d = denizAl(derinlik, this.emniyet, this.t.cekim + 0.5);
    // Hazır tablo: hava karesi x saat x yön -> mil başına maliyet ve süre
    this.kLat = 1 / 16; this.ky = Math.ceil((B.kuzey - B.guney) / this.kLat); this.kx = Math.ceil((B.dogu - B.bati) / this.kLat);
    const n = this.ky * this.kx * hava.nt * YON;
    this.tm = new Float32Array(n); this.ts = new Float32Array(n);
  }
  suya(p, azami = 2) { // en yakın seyre uygun nokta
    const D = this.d, i = hucre(p.lat, p.lon); if (i >= 0 && D.var[i] && D.seviye(p, D.nokta(i)) < 2) return p;
    let en = null, ed = azami;
    for (let j = 0; j < D.var.length; j++) if (D.var[j]) { const m = D.nokta(j), d = mesafe(p, m); if (d < ed) { ed = d; en = m; } }
    return en;
  }
  dar(a, b) { return this.d.seviye(a, b) > 0; }
  tablo(lat, lon, saat, yon) {
    const y = Math.max(0, Math.min(this.ky - 1, (lat - B.guney) / this.kLat | 0)), x = Math.max(0, Math.min(this.kx - 1, (lon - B.bati) / this.kLat | 0));
    const z = Math.max(0, Math.min(this.hava.nt - 1, Math.floor(saat - this.hava.t0)));
    const d = ((Math.round(yon / (2 * Math.PI) * YON) % YON) + YON) % YON, i = ((z * this.ky + y) * this.kx + x) * YON + d;
    if (!this.tm[i]) {
      const h = havaAl(this.hava, B.guney + (y + 0.5) * this.kLat, B.bati + (x + 0.5) * this.kLat, this.hava.t0 + z + 0.5), b = d * 2 * Math.PI / YON;
      let em = Infinity, es = 1;
      for (const V of this.hiz) { const s = yerHizi(V, h, b); if (s < 0.5) continue;
        const m = oran(this.t, V, konfor(this.t, h, b, V).J, this.ag) / s; if (m < em) { em = m; es = 1 / s; } }
      this.tm[i] = em; this.ts[i] = es;
    }
    return i;
  }
  yol(a, b, t0, duz = false) { // zamana bağlı Dijkstra; duz=true yalnız mesafe
    const D = this.d, n = SATIR * SUTUN, M = new Float64Array(n).fill(Infinity), T = new Float64Array(n), on = new Int32Array(n).fill(-1), bit = new Uint8Array(n);
    const bas = hucre(a.lat, a.lon), son = hucre(b.lat, b.lon), hk = [], hi = [];
    const it = (k, v) => { let i = hk.length; hk.push(k); hi.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hi[i] = hi[p]; i = p; } hk[i] = k; hi[i] = v; };
    const cek = () => { const r = hi[0], k = hk.pop(), v = hi.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hi[i] = hi[c]; i = c; } hk[i] = k; hi[i] = v; } return r; };
    M[bas] = 0; T[bas] = t0; it(0, bas);
    while (hk.length) {
      const i = cek(); if (bit[i]) continue; bit[i] = 1; if (i === son) break;
      const s = i / SUTUN | 0, c = i % SUTUN, lat = D.la[i], lon = D.lo[i];
      for (const h of HAMLE) {
        const S = s + h.y, C = c + h.x; if (S < 0 || C < 0 || S >= SATIR || C >= SUTUN) continue;
        const j = S * SUTUN + C; if (bit[j] || !D.var[j]) continue;
        let mil = h.mil, yon = h.yon, dar = 0;
        if (!D.duzMu(i, h)) { const x = D.nokta(i), y = D.nokta(j); dar = D.seviye(x, y); if (dar > 1) continue; mil = mesafe(x, y); yon = kerteriz(x, y); }
        let m = mil, sure = 0;
        if (!duz) { const q = this.tablo((lat + D.la[j]) / 2, (lon + D.lo[j]) / 2, T[i], yon); m *= this.tm[q]; sure = mil * this.ts[q]; }
        if (dar) m *= 8; // geçit yalnız başka yol yoksa
        if (D.kiyi[j]) m *= 1.15; // kıyıya sürtünmeyi azalt
        if (M[i] + m < M[j]) { M[j] = M[i] + m; T[j] = T[i] + sure; on[j] = i; it(M[j], j); }
      }
    }
    if (!Number.isFinite(M[son])) return null;
    const p = []; for (let i = son; i >= 0; i = on[i]) p.push(D.nokta(i));
    const r = [a, ...p.reverse(), b].filter((x, i, l) => !i || mesafe(l[i - 1], x) > 0.01);
    if (r.length === 1) r.push(b); else if (r.at(-1) !== b) r[r.length - 1] = b;
    return r;
  }
  tahmin(a, b, t0, duz) { // düz hattın tablo maliyeti
    const D = mesafe(a, b); if (duz) return { m: D, t: t0 };
    const n = Math.max(1, Math.ceil(D / 0.4)), y = kerteriz(a, b); let m = 0, t = t0;
    for (let i = 0; i < n; i++) { const p = ara(a, b, (i + 0.5) / n), q = this.tablo(p.lat, p.lon, t, y); m += this.tm[q] * D / n; t += this.ts[q] * D / n; }
    return { m, t };
  }
  sadelestir(p, t0, duz) {
    const r = [p[0]], sv = p.map((x, i) => i ? this.d.seviye(p[i - 1], x) : 0); let i = 0, t = t0;
    while (i < p.length - 1) {
      const e = [{ m: 0, t }]; for (let j = i + 1; j < p.length; j++) { const o = e[e.length - 1], k = this.tahmin(p[j - 1], p[j], o.t, duz); e.push({ m: o.m + k.m, t: k.t }); }
      let j = p.length - 1; for (; j > i + 1; j--) { const s = this.d.seviye(p[i], p[j]); if ((s === 0 || (s === 1 && sv.slice(i + 1, j + 1).every(Boolean))) && this.tahmin(p[i], p[j], t, duz).m <= e[j - i].m * 1.015 + (duz ? 0.05 : 0.04)) break; } // her dönüşün bir bedeli var
      t = this.tahmin(p[i], p[j], t, duz).t; i = j; r.push(p[i]);
    }
    return r;
  }
  bacak(a, b, t0, V) { // sabit süratle ayrıntılı benzetim
    const D = mesafe(a, b), n = Math.max(1, Math.ceil(D / 0.5)), y = kerteriz(a, b);
    let t = t0, m = 0, J2 = 0, enJ = 0, enA = 0, enY = 0, risk = 0, enH = 0, enHt = t0, orta;
    for (let i = 0; i < n; i++) {
      const p = ara(a, b, (i + 0.5) / n), h = havaAl(this.hava, p.lat, p.lon, t), s = yerHizi(V, h, y); if (s < 0.5) return null;
      const k = konfor(this.t, h, y, V), dt = D / n / s; if (k.hamle > enH) { enH = k.hamle; enHt = t; }
      m += oran(this.t, V, k.J, this.ag) * dt; J2 += k.J * k.J * dt; t += dt;
      enJ = Math.max(enJ, k.J); enA = Math.max(enA, k.ivme); enY = Math.max(enY, k.yalpa); risk = Math.max(risk, k.risk);
      if (i === n >> 1) orta = h;
    }
    const sure = t - t0;
    return { a, b, V, dar: this.dar(a, b), mil: D, yon: (y / RAD + 360) % 360, t0, t1: t, sog: sure ? D / sure : V, m, J2, J: sure ? Math.sqrt(J2 / sure) : 0, enJ, enA, enY, risk, enH, enHt, hava: orta };
  }
  topla(bc) { const s = f => bc.reduce((x, b) => x + f(b), 0), sure = s(b => b.t1 - b.t0);
    return { bacaklar: bc, mil: s(b => b.mil), sure, maliyet: s(b => b.m), J: Math.sqrt(s(b => b.J2) / Math.max(1e-6, sure)), enJ: Math.max(...bc.map(b => b.enJ)), enA: Math.max(...bc.map(b => b.enA)), enY: Math.max(...bc.map(b => b.enY)), risk: Math.max(...bc.map(b => b.risk)), enH: Math.max(...bc.map(b => b.enH)), kalkis: bc[0].t0, varis: bc.at(-1).t1 }; }
  rota(a, b, t0) { // en konforlu rota, bacak başına tek sürat
    const p = this.yol(a, b, t0); if (!p) return null;
    const q = this.sadelestir(p, t0, false), bol = [];
    for (let i = 1; i < q.length; i++) { const n = Math.ceil(mesafe(q[i - 1], q[i]) / 8); for (let k = 0; k < n; k++) bol.push([ara(q[i - 1], q[i], k / n), ara(q[i - 1], q[i], (k + 1) / n), k > 0]); }
    // Hızlar birlikte seçilir (Viterbi): her hız değişiminin bedeli olduğundan gaz kolu gereksiz oynatılmaz.
    let durum = [{ V: null, m: 0, t: t0, on: null }];
    for (const [x, y] of bol) {
      const yeni = [];
      for (const V of this.dar(x, y) ? [GECIT] : this.hiz) {
        let en = null;
        for (const o of durum) {
          const r = this.bacak(x, y, o.t, V); if (!r) continue;
          const m = o.m + r.m + (o.V === null || o.V === V ? 0 : 0.03 + 0.006 * Math.abs(V - o.V));
          if (!en || m < en.m) en = { V, m, t: r.t1, on: o };
        }
        if (en) yeni.push(en);
      }
      if (!yeni.length) return null;
      durum = yeni;
    }
    const V = []; for (let o = durum.reduce((a, b) => b.m < a.m ? b : a); o.on; o = o.on) V.unshift(o.V);
    const bc = []; let t = t0;
    bol.forEach(([x, y, devam], n) => {
      const o = bc.at(-1), birles = devam && o.V === V[n], r = birles ? this.bacak(o.a, y, o.t0, V[n]) : this.bacak(x, y, t, V[n]);
      if (birles) bc[bc.length - 1] = r; else bc.push(r);
      t = r.t1;
    });
    return this.topla(bc);
  }
  kisa(a, b, t0) { // karşılaştırma: en kısa yol, seyir hızı
    const p = this.yol(a, b, t0, true); if (!p) return null;
    const q = this.sadelestir(p, t0, true), bc = []; let t = t0;
    for (let i = 1; i < q.length; i++) { const r = this.bacak(q[i - 1], q[i], t, this.dar(q[i - 1], q[i]) ? GECIT : this.t.seyir); if (!r) return null; bc.push(r); t = r.t1; }
    return this.topla(bc);
  }
}
