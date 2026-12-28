// Bölge: Didim - Fethiye. Derinlik kaynağı 1/960 derece; rota hücresi 5x6 kaynak pikseli (~0,3 mil).
export const BOLGE = { guney: 36.25, kuzey: 37.5, bati: 26.9, dogu: 29.3, ad: 'Didim – Fethiye' };
export const SATIR = 240, SUTUN = 384;
export const DLAT = 5 / 960, DLON = 6 / 960;
// İnce derinlik ızgarası: 1/960 derece, satır 0 = güney. Değer = derinlik x5 (0 = kara, 255 = 51 m ve üstü).
export const PY = SATIR * 5, PX = SUTUN * 6;
export const piksel = (lat, lon) => { const y = Math.floor((lat - BOLGE.guney) * 960), x = Math.floor((lon - BOLGE.bati) * 960); return y < 0 || x < 0 || y >= PY || x >= PX ? -1 : y * PX + x; };
export const derinlikOku = (d, lat, lon) => { const i = piksel(lat, lon); return i < 0 ? 0 : d[i] / 5; };
export async function derinlikAc(ab) { // gzip ise aç
  const b = new Uint8Array(ab); if (b[0] !== 0x1f || b[1] !== 0x8b || b.length === PY * PX) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
// EMODnet'in kapalı gösterdiği, başka kaynaklardan bilinen geçitler. Hat, OpenStreetMap kıyı çizgisinin ortasından geçer.
export const GECITLER = [{ ad: 'Marmaris Büyük Boğaz (Keçi Adası – Yıldız Adası)', kaynak: 'marmariscruiseport.com, coastguidetr.com', yarim: 0.05,
  yol: [[36.8190, 28.2580], [36.8140, 28.2600], [36.8110, 28.2637], [36.8080, 28.2656], [36.8050, 28.2667], [36.8020, 28.2655], [36.7970, 28.2660], [36.7880, 28.2635]] }];
