// Open-Meteo'dan rüzgâr, dalga ve akıntı. Yönler "gittiği yön" vektörüne çevrilir.
import { BOLGE as B, PY, PX } from './bolge.js';
const ADIM = 0.125;
// Yalnız yakınında deniz olan noktalar istenir; servis sınırını boşa harcamayalım.
export function denizNoktalari(derin, ny, nx) {
  const l = [], r = Math.round(ADIM * 960);
  for (let i = 0; i < ny * nx; i++) {
    const s = (i / nx | 0) * r, c = i % nx * r; let var_ = false;
    for (let y = Math.max(0, s - r); y < Math.min(PY, s + r) && !var_; y += 4) for (let x = Math.max(0, c - r); x < Math.min(PX, c + r); x += 4) if (derin[y * PX + x] >= 25) { var_ = true; break; }
    if (var_) l.push(i);
  }
  return l;
}
export async function havaIndir(derin, gun = 5) {
  const ny = Math.ceil((B.kuzey - B.guney) / ADIM - 1e-9) + 1, nx = Math.ceil((B.dogu - B.bati) / ADIM - 1e-9) + 1, la = [], lo = [];
  const nokta = denizNoktalari(derin, ny, nx);
  for (const i of nokta) { la.push((B.guney + (i / nx | 0) * ADIM).toFixed(3)); lo.push((B.bati + i % nx * ADIM).toFixed(3)); }
  const ortak = `latitude=${la}&longitude=${lo}&forecast_days=${gun}&timeformat=unixtime&wind_speed_unit=kn&cell_selection=sea`;
  const al = async (u, ad) => { const r = await fetch(u); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${ad} alınamadı: ${j.reason ?? r.status}`); return j; };
  const [d, r] = await Promise.all([
    al('https://marine-api.open-meteo.com/v1/marine?hourly=wave_height,wave_direction,wave_period,wind_wave_height,wind_wave_direction,wind_wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,ocean_current_velocity,ocean_current_direction&' + ortak, 'Dalga tahmini'),
    al('https://api.open-meteo.com/v1/forecast?hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m&' + ortak, 'Rüzgâr tahmini')]);
  return havaKur(d, r, ny, nx, nokta);
}
export function havaKur(d, r, ny, nx, nokta) {
  const n = ny * nx, zaman = d[0].hourly.time, nt = Math.min(zaman.length, r[0].hourly.time.length);
  if (zaman[0] !== r[0].hourly.time[0]) throw new Error('Dalga ve rüzgâr saatleri uyuşmuyor');
  const alan = {}; for (const a of ['ru', 'rv', 'hm', 'au', 'av', 'h1', 't1', 'x1', 'y1', 'h2', 't2', 'x2', 'y2']) alan[a] = new Float32Array(nt * n);
  const S = Math.PI / 180, sag = d.map(p => p.hourly.wave_height.slice(0, nt).every(Number.isFinite)), rs = r.map(p => p.hourly.wind_speed_10m.slice(0, nt).every(Number.isFinite));
  if (!sag.some(Boolean) || !rs.some(Boolean)) throw new Error('Tahmin verisi boş geldi');
  const yakin = (i, ok) => { let en = -1, e = 1e9; for (let q = 0; q < nokta.length; q++) if (ok[q]) { const j = nokta[q], m = Math.hypot((i / nx | 0) - (j / nx | 0), i % nx - j % nx); if (m < e) { e = m; en = q; } } return en; };
  for (let i = 0; i < n; i++) {
    const h = d[yakin(i, sag)].hourly, w = r[yakin(i, rs)].hourly;
    for (let t = 0; t < nt; t++) {
      const k = t * n + i, yaz = (x, y, b, yon) => { alan[x][k] = b * Math.sin(yon * S); alan[y][k] = b * Math.cos(yon * S); };
      yaz('ru', 'rv', w.wind_speed_10m[t], w.wind_direction_10m[t] + 180);
      alan.hm[k] = Math.max(w.wind_speed_10m[t], w.wind_gusts_10m[t] ?? 0);
      yaz('au', 'av', h.ocean_current_velocity[t] ?? 0, h.ocean_current_direction[t] ?? 0);
      const H1 = h.wind_wave_height[t], H2 = h.swell_wave_height[t], ayri = H1 != null && H2 != null && H1 + H2 > 0;
      const dal = (no, H, T, y) => { alan['h' + no][k] = H; alan['t' + no][k] = T || h.wave_period[t] || 4; yaz('x' + no, 'y' + no, Math.max(H, 0.01), (y ?? h.wave_direction[t]) + 180); };
      if (ayri) { dal(1, H1, h.wind_wave_period[t], h.wind_wave_direction[t]); dal(2, H2, h.swell_wave_period[t], h.swell_wave_direction[t]); }
      else { dal(1, h.wave_height[t], h.wave_period[t], h.wave_direction[t]); dal(2, 0, 4, h.wave_direction[t]); }
    }
  }
  return { lat0: B.guney, lon0: B.bati, adim: ADIM, ny, nx, t0: zaman[0] / 3600, nt, alan };
}
