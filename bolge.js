// Bölge: Akdeniz (Cebelitarık – İskenderun, Marmara dahil). Kaynak pikseli 1/960 derece (~115 m).
// Rota hücresi 5x6 piksel (~0,3 mil), kaba ağ hücresi 30x30 piksel (1/32 derece). Derinlik 1x1 derecelik karolarda durur.
export const BOLGE = { guney: 30, kuzey: 46, bati: -6, dogu: 37, ad: 'Akdeniz' };
export const N = 960, KY = 16, KX = 43, HY = 192, HX = 160, DLAT = 5 / N, DLON = 6 / N;
export const PY = KY * N, PX = KX * N, KENAR = N + 2; // karo dosyası çevresinde 1 piksel komşu payı taşır
export const pikY = lat => Math.floor((lat - BOLGE.guney) * N), pikX = lon => Math.floor((lon - BOLGE.bati) * N);
export async function ac(ab) { // gzip ise aç
  const b = new Uint8Array(ab); if (b[0] !== 0x1f || b[1] !== 0x8b) return b;
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export const karoAdi = k => `derinlik/${BOLGE.guney + (k / KX | 0)}_${BOLGE.bati + k % KX}.dat`;
// EMODnet'in kapalı gösterdiği, başka kaynaklardan bilinen geçitler. Hat, OpenStreetMap kıyı çizgisinin ortasından geçer.
export const GECITLER = [{ ad: 'Marmaris Büyük Boğaz (Keçi Adası – Yıldız Adası)', kaynak: 'marmariscruiseport.com, coastguidetr.com', yarim: 0.05,
  yol: [[36.8190, 28.2580], [36.8140, 28.2600], [36.8110, 28.2637], [36.8080, 28.2656], [36.8050, 28.2667], [36.8020, 28.2655], [36.7970, 28.2660], [36.7880, 28.2635]] }];
// Geçit piksellerini (genel y, x) bildirir
export function gecitPikselleri(f) {
  for (const ge of GECITLER) for (let k = 1; k < ge.yol.length; k++) { const [a, b] = [ge.yol[k - 1], ge.yol[k]], r = Math.ceil(ge.yarim / 60 * N * 1.3) + 1;
    for (let t = 0; t <= 1; t += 0.05) { const la = a[0] + (b[0] - a[0]) * t, lo = a[1] + (b[1] - a[1]) * t, Y = pikY(la), X = pikX(lo);
      for (let y = Y - r; y <= Y + r; y++) for (let x = X - r; x <= X + r; x++) if (Math.hypot(BOLGE.guney + (y + .5) / N - la, (BOLGE.bati + (x + .5) / N - lo) * Math.cos(la * Math.PI / 180)) * 60 <= ge.yarim) f(y, x); } }
}
