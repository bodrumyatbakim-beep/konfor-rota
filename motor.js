// Konfor ve rota motoru. Birimler: mil, knot, saat; fizik kısmı SI.
import { BOLGE as B, DLAT, DLON, KX, N, HY, HX, PY, PX, KENAR, pikY, pikX, gecitPikselleri } from './bolge.js';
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

// ---------- Geometri ----------
const HK = HY * HX, SATIR = PY / 5, SUTUN = PX / 6; // karo başına ve toplam rota hücresi
export function mesafe(a, b) { return Math.hypot((b.lat - a.lat) * 60, (b.lon - a.lon) * 60 * Math.cos((a.lat + b.lat) / 2 * RAD)); }
export function kerteriz(a, b) { return Math.atan2((b.lon - a.lon) * Math.cos((a.lat + b.lat) / 2 * RAD), b.lat - a.lat); }
// Sabit rotayla (haritada düz çizgi) gidilirken ara nokta; uzun bacakta enlem doğrusal değişmez
const egim = (a, b) => (b.lat - a.lat) ** 2 * RAD * Math.tan((a.lat + b.lat) / 2 * RAD) / 2;
const ara = (a, b, f) => ({ lat: a.lat + (b.lat - a.lat) * f + egim(a, b) * f * (1 - f), lon: a.lon + (b.lon - a.lon) * f });
const cizgi = p => { const y = [0]; for (let i = 1; i < p.length; i++) y.push(y[i - 1] + mesafe(p[i - 1], p[i])); return y; };

const obeb = (a, b) => b ? obeb(b, a % b) : a;
function hamleler(r, dlat, dlon) { // karo satırı -> hamleler (boylam mili enleme göre değişir)
  const l = [];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (obeb(Math.abs(x), Math.abs(y)) === 1) {
    const gec = new Set(), n = 24; for (let i = 1; i <= n; i++) gec.add(Math.round(y * i / n) + ',' + Math.round(x * i / n)); // içinden geçilen hücreler
    l.push({ x, y, gec: [...gec].map(s => s.split(',').map(Number)) });
  }
  return Array.from({ length: B.kuzey - B.guney }, (_, k) => { const c = Math.cos((B.guney + k + 0.5) * RAD); return l.map(h => ({ ...h, mil: Math.hypot(h.y * dlat, h.x * dlon * c) * 60, yon: Math.atan2(h.x * dlon * c, h.y * dlat) })); });
}
const HAMLE = hamleler(3, DLAT, DLON), KOMSU = HAMLE[0].filter(h => Math.abs(h.x) < 2 && Math.abs(h.y) < 2), KHAMLE = hamleler(2, 1 / 32, 1 / 32);

function kuyruk() { // en küçük önce
  const hk = [], hi = [];
  return { get bos() { return !hk.length; }, get ilk() { return hk[0]; },
    it(k, v) { let i = hk.length; hk.push(k); hi.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hi[i] = hi[p]; i = p; } hk[i] = k; hi[i] = v; },
    cek() { const r = hi[0], k = hk.pop(), v = hi.pop(), m = hk.length; if (m) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= m) break; if (c + 1 < m && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hi[i] = hi[c]; i = c; } hk[i] = k; hi[i] = v; } return r; } };
}

// ---------- Kaba deniz ağı ----------
// 1/32 derecelik hücreler. Açık hücre tek düğüm; kıyı hücresinde birbirine bağlı her su parçası ayrı düğüm, böylece kara dilinin iki yanı karışmaz.
const CX = PX / 30, CY = PY / 30, NC = CX * CY;
export class Kaba {
  constructor(b) { // kaba.dat (açılmış)
    const [M, E] = new Int32Array(b.buffer.slice(b.byteOffset, b.byteOffset + 8)); let o = b.byteOffset + 8;
    const al = (T, n) => { const r = new T(b.buffer.slice(o, o + n * T.BYTES_PER_ELEMENT)); o += n * T.BYTES_PER_ELEMENT; return r; };
    const dc = al(Int32Array, M), ea = al(Int32Array, E), eb = al(Int32Array, E), dp = al(Uint16Array, M), eg = al(Uint8Array, E);
    this.karo = al(Uint8Array, KX * (B.kuzey - B.guney)); this.tip = al(Uint8Array, NC); this.n = NC + M; this.M = M; this.dc = dc; this.dp = dp;
    this.say = new Map(); const ekle = (a, b, g) => { let l = this.say.get(a); if (!l) this.say.set(a, l = []); l.push([b, g]); };
    for (let i = 0; i < E; i++) { ekle(ea[i], eb[i], eg[i]); ekle(eb[i], ea[i], eg[i]); }
    this.hucreDug = new Map(); for (let i = 0; i < M; i++) { const l = this.hucreDug.get(dc[i]); if (l) l.push(NC + i); else this.hucreDug.set(dc[i], [NC + i]); }
  }
  deniz(lat, lon) { const y = Math.floor((lat - B.guney) * 32), x = Math.floor((lon - B.bati) * 32); return y >= 0 && x >= 0 && y < CY && x < CX && this.tip[y * CX + x] > 0; }
  nokta(i) { if (i < NC) return { lat: B.guney + ((i / CX | 0) + 0.5) / 32, lon: B.bati + (i % CX + 0.5) / 32 };
    const c = this.dc[i - NC], p = this.dp[i - NC]; return { lat: B.guney + ((c / CX | 0) * 30 + (p / 30 | 0) + 0.5) / N, lon: B.bati + (c % CX * 30 + p % 30 + 0.5) / N }; }
  civar(p, mil) { // yakındaki düğümler, uzaklığa göre
    const r = Math.ceil(mil / 60 * 32 * 1.5) + 1, Y = Math.floor((p.lat - B.guney) * 32), X = Math.floor((p.lon - B.bati) * 32), l = [];
    for (let y = Math.max(0, Y - r); y <= Math.min(CY - 1, Y + r); y++) for (let x = Math.max(0, X - r); x <= Math.min(CX - 1, X + r); x++) { const c = y * CX + x;
      for (const i of this.tip[c] === 1 ? [c] : this.hucreDug.get(c) ?? []) { const d = mesafe(p, this.nokta(i)); if (d <= mil) l.push([i, d]); } }
    return l.sort((a, b) => a[1] - b[1]);
  }
  // bas/son: [[düğüm, mil]]; maliyet(lat, lon, saat, yön) -> [mil başına maliyet, mil başına saat]; alt: mil başına en düşük maliyet
  yol(bas, son, hedef, { maliyet, t0 = 0, alt = 1, yasak } = {}) {
    if (!bas.length || !son.length) return null;
    const M = new Float64Array(this.n).fill(Infinity), T = new Float64Array(this.n), on = new Int32Array(this.n).fill(-1), bit = new Uint8Array(this.n), q = kuyruk(), sn = new Map(son), tip = this.tip;
    const h = (la, lo) => Math.hypot((hedef.lat - la) * 60, (hedef.lon - lo) * 60 * Math.cos((hedef.lat + la) / 2 * RAD)) * 0.97 * alt;
    for (const [i, d] of bas) { const p = this.nokta(i), k = maliyet ? maliyet(p.lat, p.lon, t0, kerteriz(p, hedef)) : [1, 0]; M[i] = d * k[0]; T[i] = t0 + d * k[1]; q.it(M[i] + h(p.lat, p.lon), i); }
    let en = Infinity, bitis = -1;
    while (!q.bos && q.ilk < en) {
      const i = q.cek(); if (bit[i]) continue; bit[i] = 1; const p = this.nokta(i);
      if (sn.has(i)) { const k = maliyet ? maliyet(p.lat, p.lon, T[i], kerteriz(p, hedef))[0] : 1, m = M[i] + sn.get(i) * k; if (m < en) { en = m; bitis = i; } }
      const gev = (j, la, lo, mil, yon, carpan) => { let m = mil * carpan, sure = 0; if (maliyet) { const k = maliyet((p.lat + la) / 2, (p.lon + lo) / 2, T[i], yon); m *= k[0]; sure = mil * k[1]; }
        if (M[i] + m < M[j]) { M[j] = M[i] + m; T[j] = T[i] + sure; on[j] = i; q.it(M[j] + h(la, lo), j); } };
      if (i < NC) { const y = i / CX | 0, x = i % CX;
        for (const a of KHAMLE[y >> 5]) { const Y = y + a.y, X = x + a.x; if (Y < 0 || X < 0 || Y >= CY || X >= CX) continue; const j = Y * CX + X; if (bit[j] || tip[j] !== 1) continue;
          let ok = true; for (const [c, d] of a.gec) if (tip[(y + c) * CX + x + d] !== 1) { ok = false; break; } if (ok && !yasak?.has(i * this.n + j)) gev(j, p.lat + a.y / 32, p.lon + a.x / 32, a.mil, a.yon, 1); } }
      for (const [j, g] of this.say.get(i) ?? []) { if (bit[j] || yasak?.has(i * this.n + j)) continue; const o = this.nokta(j); gev(j, o.lat, o.lon, mesafe(p, o), kerteriz(p, o), g < 4 ? 6 : g < 9 ? 2 : 1.05); } // dar yerden kaçın
    }
    if (bitis < 0) return null; const r = []; for (let i = bitis; i >= 0; i = on[i]) r.push(i); return r.reverse();
  }
  kutu(a, b) { // rotanın geçeceği yer: tahminin indirileceği dikdörtgen
    const f = p => { for (const r of [3, 8, 20]) { const l = this.civar(p, r); if (l.length) return l.slice(0, 4); } return []; };
    const y = this.yol(f(a), f(b), b); if (!y) return null; const l = [a, b, ...y.map(i => this.nokta(i))], u = (k, g) => l.reduce((m, p) => g(m, p[k]), l[0][k]);
    const k = { guney: u('lat', Math.min), kuzey: u('lat', Math.max), bati: u('lon', Math.min), dogu: u('lon', Math.max) }, pay = Math.min(2.5, Math.max(0.35, 0.2 * Math.max(k.kuzey - k.guney, k.dogu - k.bati)));
    return { guney: Math.max(B.guney, k.guney - pay), kuzey: Math.min(B.kuzey, k.kuzey + pay), bati: Math.max(B.bati, k.bati - pay), dogu: Math.min(B.dogu, k.dogu + pay) };
  }
}

// ---------- İnce ızgara ----------
// Bir derecelik karo: açıkta kaba hücreler, kıyıda ~115 m'lik derinlik pikselleri.
// sig: 0 güvenli, 1 dar/sığ geçit (veriye göre en az su çekimi + 0,5 m), 2 kapalı
const bosSig = new Uint8Array(N * N);
class Karo {
  constructor(k, d, emniyet, asgari) { // d: KENAR x KENAR derinlik ya da null (tümü derin)
    this.ky = k / KX | 0; this.kx = k % KX; const sig = this.sig = d ? new Uint8Array(N * N) : bosSig;
    if (d) {
      for (let y = 0; y < KENAR; y++) for (let x = 0; x < KENAR; x++) if (d[y * KENAR + x] < emniyet * 5) // sığlığa bir piksel pay
        for (let b = Math.max(0, y - 2); b <= Math.min(N - 1, y); b++) for (let a = Math.max(0, x - 2); a <= Math.min(N - 1, x); a++) sig[b * N + a] = 1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (d[(y + 1) * KENAR + x + 1] < asgari * 5) sig[y * N + x] = 2;
      gecitPikselleri((Y, X) => { const y = Y - this.ky * N, x = X - this.kx * N; if (y >= 0 && x >= 0 && y < N && x < N && sig[y * N + x] === 2) sig[y * N + x] = 1; }); // bilinen geçitler dar geçit olarak açılır
    }
    this.tam = new Uint8Array(HK); this.kiyi = new Uint8Array(HK); this.la = new Float64Array(HK); this.lo = new Float64Array(HK); this.var = new Uint8Array(HK);
    const G = B.guney + this.ky, W = B.bati + this.kx;
    for (let i = 0; i < HK; i++) { // her hücrenin düğümü: ortaya en yakın güvenli piksel
      const s = i / HX | 0, c = i % HX; let say = 0, en = 1e9, ey = 0, ex = 0;
      for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) { const v = sig[(s * 5 + y) * N + c * 6 + x]; if (v > 1) continue; if (!v) say++; const m = (y - 2) ** 2 + (x - 2.5) ** 2 + v * 100; if (m < en) { en = m; ey = y; ex = x; } }
      if (en === 1e9) continue; this.var[i] = 1;
      if (say === 30) { this.tam[i] = 1; this.la[i] = G + (s + 0.5) * DLAT; this.lo[i] = W + (c + 0.5) * DLON; }
      else { this.la[i] = G + (s * 5 + ey + 0.5) / N; this.lo[i] = W + (c * 6 + ex + 0.5) / N; }
    }
    for (let i = 0; i < HK; i++) if (!this.tam[i]) { const s = i / HX | 0, c = i % HX; for (let y = Math.max(0, s - 1); y <= Math.min(HY - 1, s + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(HX - 1, c + 1); x++) this.kiyi[y * HX + x] = 1; }
  }
}
// Derinlik karolarını indirir ve saklar. getir(karo no) -> Uint8Array
export class Karolar {
  constructor(kaba, getir) { this.kaba = kaba; this.getir = getir; this.ham = new Map(); this.hazir = new Map(); }
  async yukle(l) { await Promise.all(l.filter(k => this.kaba.karo[k] === 2 && !this.ham.has(k)).map(async k => { const d = await this.getir(k); if (d.length !== KENAR * KENAR) throw new Error('Derinlik karosu bozuk indi'); this.ham.set(k, d); }));
    for (const k of this.ham.keys()) if (this.ham.size > 60 && !l.includes(k)) this.ham.delete(k); }
  al(k, emniyet, asgari) { const a = k + '/' + emniyet + '/' + asgari; let o = this.hazir.get(a); if (o) return o;
    if (!this.kaba.karo[k]) return null; if (this.hazir.size > 60) this.hazir.clear();
    if (this.kaba.karo[k] === 2 && !this.ham.has(k)) throw new Error('Karo yüklenmedi'); this.hazir.set(a, o = new Karo(k, this.ham.get(k) ?? null, emniyet, asgari)); return o; }
}
// Verilen hat çevresindeki seyredilebilir deniz
export class Deniz {
  static karolari(hat, mil) { const s = new Set(); for (const p of hat) { const a = mil / 60 + 0.02, b = a / Math.cos(p.lat * RAD);
    for (const y of [p.lat - a, p.lat, p.lat + a]) for (const x of [p.lon - b, p.lon, p.lon + b]) { const Y = Math.floor(y - B.guney), X = Math.floor(x - B.bati); if (Y >= 0 && X >= 0 && Y < B.kuzey - B.guney && X < KX) s.add(Y * KX + X); } } return [...s]; }
  constructor(karolar, hat, mil, emniyet, asgari) {
    this.kr = []; this.yuva = new Int16Array(KX * (B.kuzey - B.guney)).fill(-1);
    for (const k of Deniz.karolari(hat, mil)) { const o = karolar.al(k, emniyet, asgari); if (o) { this.yuva[k] = this.kr.length; this.kr.push(o); } }
    this.n = this.kr.length * HK; this.var = new Uint8Array(this.n); // hat çevresinde ve anadenize bağlı
    const mask = new Uint8Array(this.n);
    for (const p of hat) { const r = mil / 60 / DLAT, rx = mil / 60 / DLON / Math.cos(p.lat * RAD), Y = Math.floor((p.lat - B.guney) / DLAT), X = Math.floor((p.lon - B.bati) / DLON);
      for (let y = Math.ceil(-r); y <= r; y++) { const w = Math.floor(rx * Math.sqrt(1 - (y / r) ** 2)); for (let x = -w; x <= w; x++) { const i = this.no(Y + y, X + x); if (i >= 0 && this.kr[i / HK | 0].var[i % HK]) mask[i] = 1; } } }
    this.var.set(mask); const kb = karolar.kaba, ana = new Uint8Array(this.n), q = [], tohum = i => { if (i >= 0 && mask[i] && !ana[i]) { ana[i] = 1; q.push(i); } };
    for (let i = 0; i < this.n; i++) if (mask[i]) { const [s, c] = this.sc(i); if (kb.tip[(s / 6 | 0) * CX + (c / 5 | 0)] === 1) tohum(i); }
    for (let i = 0; i < kb.M; i++) { const c = kb.dc[i]; if (this.yuva[((c / CX | 0) >> 5) * KX + (c % CX >> 5)] >= 0) { const p = kb.nokta(NC + i); tohum(this.hucre(p.lat, p.lon)); } }
    while (q.length) { const j = q.pop(); for (const h of KOMSU) { const o = this.git(j, h); if (o >= 0 && !ana[o]) { ana[o] = 1; q.push(o); } } }
    this.var = ana;
  }
  no(s, c) { if (s < 0 || c < 0 || s >= SATIR || c >= SUTUN) return -1; const y = this.yuva[(s / HY | 0) * KX + (c / HX | 0)]; return y < 0 ? -1 : y * HK + s % HY * HX + c % HX; }
  sc(i) { const k = this.kr[i / HK | 0], j = i % HK; return [k.ky * HY + (j / HX | 0), k.kx * HX + j % HX]; }
  hucre(lat, lon) { return this.no(Math.floor((lat - B.guney) / DLAT), Math.floor((lon - B.bati) / DLON)); }
  nokta(i) { const k = this.kr[i / HK | 0], j = i % HK; return { lat: k.la[j], lon: k.lo[j] }; }
  duzMu(i, h) { const k = this.kr[i / HK | 0], j = i % HK; if (!k.tam[j]) return false; const y = j / HX | 0, x = j % HX;
    if (y > 2 && y < HY - 3 && x > 2 && x < HX - 3) { for (const [a, b] of h.gec) if (!k.tam[j + a * HX + b]) return false; return true; }
    for (const [a, b] of h.gec) { const o = this.no(k.ky * HY + y + a, k.kx * HX + x + b); if (o < 0 || !this.kr[o / HK | 0].tam[o % HK]) return false; } return true; }
  git(i, h) { // i'den hamleyle varılan düğüm, yol kapalıysa -1
    const [s, c] = this.sc(i), j = this.no(s + h.y, c + h.x); return j >= 0 && this.var[j] && (this.duzMu(i, h) || this.seviye(this.nokta(i), this.nokta(j)) < 2) ? j : -1;
  }
  sigAl(lat, lon) { const y = pikY(lat), x = pikX(lon); if (y < 0 || x < 0 || y >= PY || x >= PX) return 2; const k = this.yuva[(y / N | 0) * KX + (x / N | 0)]; return k < 0 ? 2 : this.kr[k].sig[y % N * N + x % N]; }
  seviye(a, b) { // hat üzerindeki en kötü durum
    const n = Math.max(1, Math.ceil(mesafe(a, b) / 0.025)), e = egim(a, b), dy = b.lat - a.lat, dx = b.lon - a.lon; let k = 0;
    for (let i = 0; i <= n; i++) { const f = i / n, v = this.sigAl(a.lat + dy * f + e * f * (1 - f), a.lon + dx * f); if (v > 1) return 2; if (v) k = 1; }
    return k;
  }
  suya(p, azami = 2) { // en yakın seyre uygun nokta
    const i = this.hucre(p.lat, p.lon); if (i >= 0 && this.var[i] && this.seviye(p, this.nokta(i)) < 2) return p;
    let en = null, ed = azami; const s0 = Math.floor((p.lat - B.guney) / DLAT), c0 = Math.floor((p.lon - B.bati) / DLON), r = Math.ceil(azami / 0.2);
    for (let s = s0 - r; s <= s0 + r; s++) for (let c = c0 - r; c <= c0 + r; c++) { const j = this.no(s, c); if (j < 0 || !this.var[j]) continue; const m = this.nokta(j), d = mesafe(p, m); if (d < ed) { ed = d; en = m; } }
    return en;
  }
  yayil(a, lim) { // a'dan suyla ulaşılan hücreler ve mil olarak uzaklıkları
    const M = new Float64Array(this.n).fill(Infinity), bit = new Uint8Array(this.n), q = kuyruk(), i0 = this.hucre(a.lat, a.lon); if (i0 < 0) return M; M[i0] = 0; q.it(0, i0);
    while (!q.bos) { const i = q.cek(); if (bit[i]) continue; bit[i] = 1; if (M[i] > lim) break; for (const h of KOMSU) { const j = this.git(i, h); if (j < 0 || bit[j]) continue; const m = M[i] + mesafe(this.nokta(i), this.nokta(j)); if (m < M[j]) { M[j] = m; q.it(m, j); } } }
    return M;
  }
}

const SERIT = 12; // mil: kaba hattın iki yanında ince aramanın baktığı genişlik
export class Planlayici {
  constructor(karolar, hava, tekne, agirlik) {
    this.kr = karolar; this.kaba = karolar.kaba; this.hava = hava; this.t = tekneHazirla(tekne); this.ag = agirlik; this.hiz = hizlar(this.t);
    this.emniyet = Math.max(5, this.t.cekim + 3); this.asgari = this.t.cekim + 0.5; // metre
    // Tablo: hava karesi x saat -> yön başına maliyet ve süre; yalnız uğranan kareler hesaplanır
    this.kLat = hava.adim / 2; this.ky = Math.max(1, (hava.ny - 1) * 2); this.kx = Math.max(1, (hava.nx - 1) * 2);
    this.sayfa = new Int32Array(this.ky * this.kx * hava.nt).fill(-1); this.dolu = 0; this.tm = new Float32Array(YON * 1024); this.ts = new Float32Array(YON * 1024);
    let ak = 0; for (let i = 0; i < hava.alan.au.length; i++) ak = Math.max(ak, Math.hypot(hava.alan.au[i], hava.alan.av[i]));
    this.alt = 0.99 * Math.min(...this.hiz.map(V => oran(this.t, V, 0, this.ag) / (V + ak))); // hiçbir mil bundan ucuz olamaz
    this.k2 = [0, 0]; this.maliyet = (la, lo, t, y) => { const q = this.tablo(la, lo, t, y); this.k2[0] = this.tm[q]; this.k2[1] = this.ts[q]; return this.k2; };
  }
  // Uçları suya oturtur, kaba yolu bulur, çevresindeki derinliği yükler
  async hazirla(a, b, t0) {
    const uc = async (p, ad) => { const l = Deniz.karolari([p], 8); await this.kr.yukle(l); const D = new Deniz(this.kr, [p], 8, this.emniyet, this.asgari), s = D.suya(p);
      if (!s) throw new Error(ad + ' noktasının 2 mil çevresinde yeterince derin deniz yok ya da nokta bölge dışında.');
      const M = D.yayil(s, 12), d = []; for (const [i] of this.kaba.civar(s, 7)) { const q = this.kaba.nokta(i), j = D.hucre(q.lat, q.lon); if (j >= 0 && M[j] < 12) d.push([i, M[j]]); }
      if (!d.length) throw new Error(ad + ' noktasından açık denize yeterince derin bir çıkış bulunamadı.');
      const en = Math.min(...d.map(x => x[1])); return { s, d: d.filter(x => x[1] <= en + 4) }; };
    const A = await uc(a, 'Kalkış'), C = await uc(b, 'Varış'), yasak = new Set();
    for (let tur = 0; tur < 15; tur++) {
      const y = [this.kaba.yol(A.d, C.d, C.s, { yasak }), this.kaba.yol(A.d, C.d, C.s, { maliyet: this.maliyet, t0, alt: this.alt, yasak })]; if (!y[0] || !y[1]) return null;
      const hat = [A.s, C.s, ...y.flat().map(i => this.kaba.nokta(i))]; await this.kr.yukle(Deniz.karolari(hat, SERIT));
      this.d = new Deniz(this.kr, hat, SERIT, this.emniyet, this.asgari);
      const M = this.d.yayil(A.s, Infinity), h = p => { const [s, c] = [Math.floor((p.lat - B.guney) / DLAT), Math.floor((p.lon - B.bati) / DLON)]; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const j = this.d.no(s + v, c + u); if (j >= 0 && M[j] < Infinity) return true; } return false; };
      if (h(C.s)) return { a: A.s, b: C.s };
      let yeni = false; // kaba ağın açık sandığı ama bu tekneye kapalı geçidi ele
      for (const l of y) for (let i = 1; i < l.length; i++) if (h(this.kaba.nokta(l[i - 1])) && !h(this.kaba.nokta(l[i]))) { yasak.add(l[i - 1] * this.kaba.n + l[i]); yasak.add(l[i] * this.kaba.n + l[i - 1]); yeni = true; }
      if (!yeni) return null;
    }
    return null;
  }
  dar(a, b) { return this.d.seviye(a, b) > 0; }
  tablo(lat, lon, saat, yon) {
    const w = this.hava, y = Math.max(0, Math.min(this.ky - 1, (lat - w.lat0) / this.kLat | 0)), x = Math.max(0, Math.min(this.kx - 1, (lon - w.lon0) / this.kLat | 0));
    const z = Math.max(0, Math.min(w.nt - 1, Math.floor(saat - w.t0))), d = ((Math.round(yon / (2 * Math.PI) * YON) % YON) + YON) % YON, u = (z * this.ky + y) * this.kx + x;
    let s = this.sayfa[u]; if (s < 0) { s = this.sayfa[u] = this.dolu++; if (this.dolu * YON > this.tm.length) for (const k of ['tm', 'ts']) { const e = this[k]; this[k] = new Float32Array(e.length * 2); this[k].set(e); } }
    const i = s * YON + d;
    if (!this.tm[i]) {
      const h = havaAl(w, w.lat0 + (y + 0.5) * this.kLat, w.lon0 + (x + 0.5) * this.kLat, w.t0 + z + 0.5), b = d * 2 * Math.PI / YON;
      let em = Infinity, es = 1;
      for (const V of this.hiz) { const s = yerHizi(V, h, b); if (s < 0.5) continue;
        const m = oran(this.t, V, konfor(this.t, h, b, V).J, this.ag) / s; if (m < em) { em = m; es = 1 / s; } }
      this.tm[i] = em; this.ts[i] = es;
    }
    return i;
  }
  yol(a, b, t0, duz = false) { // zamana bağlı A*; duz=true yalnız mesafe
    const D = this.d, n = D.n, M = new Float64Array(n).fill(Infinity), T = new Float64Array(n), on = new Int32Array(n).fill(-1), bit = new Uint8Array(n), q = kuyruk();
    const bas = D.hucre(a.lat, a.lon), son = D.hucre(b.lat, b.lon), alt = (duz ? 1 : this.alt) * 0.98; if (bas < 0 || son < 0) return null;
    const cb = Math.cos(b.lat * RAD), h = (la, lo) => { const c = (Math.cos(la * RAD) + cb) / 2, m = Math.hypot((b.lat - la) * 60, (b.lon - lo) * 60 * c) - 0.5; return m > 0 ? m * alt : 0; };
    M[bas] = 0; T[bas] = t0; q.it(0, bas);
    while (!q.bos) {
      const i = q.cek(); if (bit[i]) continue; bit[i] = 1; if (i === son) break;
      const k = D.kr[i / HK | 0], li = i % HK, y = li / HX | 0, x = li % HX, ic = y > 2 && y < HY - 3 && x > 2 && x < HX - 3, lat = k.la[li], lon = k.lo[li];
      for (const a of HAMLE[k.ky]) {
        const j = ic ? i + a.y * HX + a.x : D.no(k.ky * HY + y + a.y, k.kx * HX + x + a.x); if (j < 0 || bit[j] || !D.var[j]) continue;
        const kj = D.kr[j / HK | 0], lj = j % HK; let mil = a.mil, yon = a.yon, dar = 0;
        if (!D.duzMu(i, a)) { const u = D.nokta(i), v = D.nokta(j); dar = D.seviye(u, v); if (dar > 1) continue; mil = mesafe(u, v); yon = kerteriz(u, v); }
        let m = mil, sure = 0;
        if (!duz) { const q = this.tablo((lat + kj.la[lj]) / 2, (lon + kj.lo[lj]) / 2, T[i], yon); m *= this.tm[q]; sure = mil * this.ts[q]; }
        if (dar) m *= 8; // geçit yalnız başka yol yoksa
        if (kj.kiyi[lj]) m *= 1.15; // kıyıya sürtünmeyi azalt
        if (M[i] + m < M[j]) { M[j] = M[i] + m; T[j] = T[i] + sure; on[j] = i; q.it(M[j] + h(kj.la[lj], kj.lo[lj]), j); }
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
    const n = Math.max(1, Math.ceil(D / this.adim)), y = kerteriz(a, b); let m = 0, t = t0;
    for (let i = 0; i < n; i++) { const p = ara(a, b, (i + 0.5) / n), q = this.tablo(p.lat, p.lon, t, y); m += this.tm[q] * D / n; t += this.ts[q] * D / n; }
    return { m, t };
  }
  sadelestir(p, t0, duz) { // önce yakın noktalar, sonra oluşan uzun bacaklar birleştirilir
    this.adim = 0.4; const toplam = cizgi(p).at(-1); this.adim = Math.min(2, Math.max(0.4, toplam / 300));
    for (let tur = 0; tur < 4; tur++) { const o = p.length; p = this.birlestir(p, t0, duz); if (p.length === o) break; }
    return p;
  }
  birlestir(p, t0, duz, pencere = 160) {
    const r = [p[0]], sv = p.map((x, i) => i ? this.d.seviye(p[i - 1], x) : 0); let i = 0, t = t0;
    while (i < p.length - 1) {
      const son = Math.min(p.length - 1, i + pencere), e = [{ m: 0, t }]; for (let j = i + 1; j <= son; j++) { const o = e[e.length - 1], k = this.tahmin(p[j - 1], p[j], o.t, duz); e.push({ m: o.m + k.m, t: k.t }); }
      let j = son; for (; j > i + 1; j--) { const s = this.d.seviye(p[i], p[j]); if ((s === 0 || (s === 1 && sv.slice(i + 1, j + 1).every(Boolean))) && this.tahmin(p[i], p[j], t, duz).m <= e[j - i].m * 1.015 + (duz ? 0.05 : 0.04)) break; } // her dönüşün bir bedeli var
      t = this.tahmin(p[i], p[j], t, duz).t; i = j; r.push(p[i]);
    }
    return r;
  }
  parcala(q, boy) { // bacakları böler; dar geçit bacağın yalnız bir yerindeyse yalnız orası dar sayılır
    const l = [];
    for (let i = 1; i < q.length; i++) {
      const a = q[i - 1], b = q[i], D = mesafe(a, b), ek = (f0, f1, dar) => { const n = Math.max(1, Math.ceil(D * (f1 - f0) / boy)), g = k => k === 0 ? f0 : k === n ? f1 : f0 + (f1 - f0) * k / n, nk = f => f === 0 ? a : f === 1 ? b : ara(a, b, f);
        for (let k = 0; k < n; k++) l.push({ a: nk(g(k)), b: nk(g(k + 1)), dar, devam: k > 0 }); };
      if (!this.dar(a, b)) { ek(0, 1, false); continue; }
      const n = Math.max(1, Math.ceil(D / 0.025)), pay = 0.1 / D, ar = []; // dar yerlerin iki yanına 0,1 mil pay, arası 0,5 milden kısaysa tek geçit
      for (let k = 0; k <= n; k++) { const p = ara(a, b, k / n); if (!this.d.sigAl(p.lat, p.lon)) continue; const x = Math.max(0, k / n - pay), y = Math.min(1, k / n + pay), o = ar.at(-1); if (o && (x - o[1]) * D < 0.5) o[1] = y; else ar.push([x, y]); }
      if (!ar.length) { ek(0, 1, true); continue; }
      if (ar[0][0] * D < 0.3) ar[0][0] = 0; if ((1 - ar.at(-1)[1]) * D < 0.3) ar.at(-1)[1] = 1;
      let son = 0; for (const [x, y] of ar) { if (x > son) ek(son, x, false); ek(x, y, true); son = y; } if (son < 1) ek(son, 1, false);
    }
    return l;
  }
  bacak(a, b, t0, V, dar) { // sabit süratle ayrıntılı benzetim
    const D = mesafe(a, b), n = Math.max(1, Math.ceil(D / this.dilim)), y = kerteriz(a, b);
    let t = t0, m = 0, J2 = 0, enJ = 0, enA = 0, enY = 0, risk = 0, enH = 0, enHt = t0, orta;
    for (let i = 0; i < n; i++) {
      const p = ara(a, b, (i + 0.5) / n), h = havaAl(this.hava, p.lat, p.lon, t), s = yerHizi(V, h, y); if (s < 0.5) return null;
      const k = konfor(this.t, h, y, V), dt = D / n / s; if (k.hamle > enH) { enH = k.hamle; enHt = t; }
      m += oran(this.t, V, k.J, this.ag) * dt; J2 += k.J * k.J * dt; t += dt;
      enJ = Math.max(enJ, k.J); enA = Math.max(enA, k.ivme); enY = Math.max(enY, k.yalpa); risk = Math.max(risk, k.risk);
      if (i === n >> 1) orta = h;
    }
    const sure = t - t0;
    return { a, b, V, dar, mil: D, yon: (y / RAD + 360) % 360, t0, t1: t, sog: sure ? D / sure : V, m, J2, J: sure ? Math.sqrt(J2 / sure) : 0, enJ, enA, enY, risk, enH, enHt, hava: orta };
  }
  topla(bc) { const s = f => bc.reduce((x, b) => x + f(b), 0), sure = s(b => b.t1 - b.t0);
    return { bacaklar: bc, mil: s(b => b.mil), sure, maliyet: s(b => b.m), J: Math.sqrt(s(b => b.J2) / Math.max(1e-6, sure)), enJ: Math.max(...bc.map(b => b.enJ)), enA: Math.max(...bc.map(b => b.enA)), enY: Math.max(...bc.map(b => b.enY)), risk: Math.max(...bc.map(b => b.risk)), enH: Math.max(...bc.map(b => b.enH)), kalkis: bc[0].t0, varis: bc.at(-1).t1 }; }
  rota(a, b, t0) { // en konforlu rota, bacak başına tek sürat
    const p = this.yol(a, b, t0); if (!p) return null;
    const q = this.sadelestir(p, t0, false), top = cizgi(q).at(-1), parca = Math.max(8, top / 40); this.dilim = Math.max(0.5, Math.min(3, top / 300));
    const bol = this.parcala(q, parca);
    // Hızlar birlikte seçilir (Viterbi): her hız değişiminin bedeli olduğundan gaz kolu gereksiz oynatılmaz.
    let durum = [{ V: null, m: 0, t: t0, on: null }];
    for (const { a: x, b: y, dar } of bol) {
      const yeni = [];
      for (const V of dar ? [GECIT] : this.hiz) {
        let en = null;
        for (const o of durum) {
          const r = this.bacak(x, y, o.t, V, dar); if (!r) continue;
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
    bol.forEach(({ a: x, b: y, dar, devam }, n) => {
      const o = bc.at(-1), birles = devam && o.V === V[n], r = birles ? this.bacak(o.a, y, o.t0, V[n], dar) : this.bacak(x, y, t, V[n], dar);
      if (birles) bc[bc.length - 1] = r; else bc.push(r);
      t = r.t1;
    });
    return this.topla(bc);
  }
  kisa(a, b, t0) { // karşılaştırma: en kısa yol, seyir hızı
    const p = this.yol(a, b, t0, true); if (!p) return null;
    const q = this.sadelestir(p, t0, true), bc = []; let t = t0; this.dilim = Math.max(0.5, Math.min(3, cizgi(q).at(-1) / 300));
    for (const { a: x, b: y, dar } of this.parcala(q, Infinity)) { const r = this.bacak(x, y, t, dar ? GECIT : this.t.seyir, dar); if (!r) return null; bc.push(r); t = r.t1; }
    return this.topla(bc);
  }
}
