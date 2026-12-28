// Tekne cinsleri. Ölçüler başlangıç değeridir, ekrandan değişir. gm: denge yüksekliği (m), sonum: yalpa sönümü, vurma: baştan vuruş çarpanı.
export const TIPLER = {
  motoryat: { ad: 'Motoryat (kayıcı gövde)', boy: 20, en: 5.3, cekim: 1.6, deplasman: 40, seyir: 18, azami: 26, gm: 1.2, sonum: 0.10, vurma: 1 },
  trawler: { ad: 'Trawler / ağır motoryat', boy: 20, en: 6, cekim: 1.9, deplasman: 70, seyir: 10, azami: 13, gm: 1.0, sonum: 0.10, vurma: 1 },
  gulet: { ad: 'Gulet', boy: 24, en: 6.5, cekim: 2.6, deplasman: 90, seyir: 9, azami: 11, gm: 0.9, sonum: 0.11, vurma: 1 },
  yelkenli: { ad: 'Yelkenli (motorla seyir)', boy: 14, en: 4.3, cekim: 2.1, deplasman: 12, seyir: 7, azami: 9, gm: 1.2, sonum: 0.15, vurma: 1 },
  katamaran: { ad: 'Katamaran', boy: 13.5, en: 7.3, cekim: 1.2, deplasman: 13, seyir: 8, azami: 10, gm: 12, sonum: 0.30, vurma: 0.7 },
  surat: { ad: 'Sürat teknesi / RIB', boy: 9, en: 3.1, cekim: 0.9, deplasman: 3.5, seyir: 26, azami: 38, gm: 1.2, sonum: 0.12, vurma: 1 },
};
