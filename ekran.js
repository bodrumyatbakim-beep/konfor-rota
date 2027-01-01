import { BOLGE as B } from './bolge.js';
import { etiket, havaAl, goreliYon } from './motor.js';
import { TIPLER } from './tekne.js';
import { rotadaKonum, sapmaSiniri, hareket } from './takip.js';
const $ = s => document.querySelector(s), isci = new Worker('isci.js', { type: 'module' });
const say = (x, n = 1) => x.toLocaleString('tr-TR', { minimumFractionDigits: n, maximumFractionDigits: n });
const saat = h => new Date(h * 3600e3).toLocaleString('tr-TR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const sure = h => { const d = Math.round(h * 60); return (d >= 60 ? (d / 60 | 0) + ' sa ' : '') + d % 60 + ' dk'; };
const renk = J => J < 0.5 ? '#1b7f4d' : J < 1 ? '#5d9c23' : J < 1.7 ? '#d08a00' : J < 2.6 ? '#d2541b' : '#a3162e';
const yerel = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60e3).toISOString().slice(0, 16); // telefonun saati
const kutu = [[B.guney, B.bati], [B.kuzey, B.dogu]];
const map = L.map('harita', { minZoom: 4, maxBounds: L.latLngBounds(kutu).pad(.3) });
try { const g = JSON.parse(localStorage.gorunum); map.setView([g[0], g[1]], g[2]); } catch { map.fitBounds([[36.25, 26.9], [37.5, 29.3]]); if (map.getZoom() < 8) map.setZoom(8, { animate: false }); }
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> | Derinlik: EMODnet | Tahmin: <a href="https://open-meteo.com/">Open-Meteo</a>' }).addTo(map);
const seamark = L.tileLayer('https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png', { maxZoom: 17, attribution: '&copy; OpenSeaMap' }).addTo(map);
const oklar = L.layerGroup().addTo(map), ruzgar = L.layerGroup().addTo(map), cizim = L.layerGroup().addTo(map);
L.control.layers(null, { 'Rüzgâr okları': ruzgar, 'Dalga okları': oklar, 'Deniz işaretleri': seamark }).addTo(map);
const acik = L.control({ position: 'bottomleft' }); acik.onAdd = () => { const d = L.DomUtil.create('div', 'aciklama'); d.innerHTML = '<span class="or">➤ Rüzgâr: ortalama/hamle, knot</span><br><span class="od">➤ Dalga: metre</span><br>Oklar gidiş yönünü gösterir. Kesikli çizgi: en kısa yol'; return d; }; acik.addTo(map);

let rota = null, takip = null; // çizili rota ve canlı konum
let uc = [null, null], hava, denizler, no = 0;
const ad = ['Kalkış', 'Varış'];
function koy(i, ll) {
  if (uc[i]) uc[i].setLatLng(ll);
  else uc[i] = L.marker(ll, { draggable: true, title: ad[i], alt: ad[i] }).bindTooltip(ad[i], { permanent: true, direction: 'top', offset: [-15, -12] }).addTo(map).on('dragend', bayat);
  bayat();
}
function bayat() { no++; rota = null; takipYaz(); cizim.clearLayers(); hizlar.clearLayers(); $('#sonuc').hidden = true; durum(uc[0] && uc[1] ? 'Hazır: rotayı çizebilirsin.' : uc[0] ? 'Şimdi varış noktasına tıkla.' : ''); }
function durum(m, hata) { if (takip) { takip.hata = hata ? m : ''; takipYaz(); } $('#durum').textContent = m; $('#durum').classList.toggle('hata', !!hata); }
map.on('click', e => takip && rota ? 0 : koy(uc[0] ? 1 : 0, e.latlng));
$('#ters').onclick = () => { if (!uc[0] || !uc[1]) return durum('Önce iki noktayı da seç.', true); const a = uc[0].getLatLng(), b = uc[1].getLatLng(); koy(0, b); koy(1, a); };
$('#konum').onclick = () => navigator.geolocation.getCurrentPosition(p => { const l = L.latLng(p.coords.latitude, p.coords.longitude);
  if (!L.latLngBounds(kutu).contains(l)) return durum(`Konumun ${B.ad} dışında.`, true); koy(0, l); map.panTo(l); }, () => durum('Konum alınamadı. Haritaya tıklayarak seçebilirsin.', true), { enableHighAccuracy: true, timeout: 15000 });

const k = $('#kalkis'); k.value = yerel(Math.ceil(Date.now() / 3600e3) * 3600e3);
const kalkis = () => new Date(k.value).getTime() / 3600e3;
k.onchange = () => { bayat(); okCiz(); };
const ozet = () => $('#ozet').textContent = `${say(+$('#boy').value)} x ${say(+$('#en').value)} m`;
// Tekne seçimi: cins değişince tipik değerler gelir, hepsi telefonda hatırlanır
const TEKNE = ['seyir', 'azami', 'boy', 'en', 'cekim', 'deplasman', 'yalpa'];
$('#tip').innerHTML = Object.entries(TIPLER).map(([k, t]) => `<option value="${k}">${t.ad}</option>`).join('');
const sakla = () => { try { localStorage.tekne = JSON.stringify({ tip: $('#tip').value, stabilizor: $('#stabilizor').checked, ...Object.fromEntries(TEKNE.map(i => [i, $('#' + i).value])) }); } catch {} };
try { const t = JSON.parse(localStorage.tekne); if (TIPLER[t.tip]) { $('#tip').value = t.tip; TEKNE.forEach(i => $('#' + i).value = t[i] ?? ''); $('#stabilizor').checked = !!t.stabilizor; } } catch {}
$('#tip').onchange = () => { const t = TIPLER[$('#tip').value]; TEKNE.forEach(i => $('#' + i).value = t[i] ?? ''); $('#stabilizor').checked = false; hizDenetle(); ozet(); sakla(); };
const hizDenetle = () => $('#azami').setCustomValidity(+$('#azami').value < +$('#seyir').value ? 'Azami hız seyir hızından düşük olamaz.' : '');
$('#form').addEventListener('input', e => { hizDenetle(); ozet(); sakla(); if (e.target !== k) bayat(); }); ozet();
$('#form').addEventListener('invalid', e => { if (e.target.closest('details')) $('details').open = true; }, true);
$('#form').onsubmit = e => { e.preventDefault(); hesapla(); };
function hesapla() {
  if (!uc[0] || !uc[1]) return durum('Haritada kalkış ve varış noktalarını seç.', true);
  const s = i => +$('#' + i).value, nk = m => { const l = m.getLatLng(); return { lat: l.lat, lon: l.lng }; };
  rota = null; durum('Tahmin alınıyor ve rota hesaplanıyor…'); $('#sonuc').hidden = true; cizim.clearLayers(); hizlar.clearLayers();
  isci.postMessage({ tur: 'rota', no: ++no, a: nk(uc[0]), b: nk(uc[1]), kalkis: kalkis(), agirlik: +$('[name=agirlik]:checked').value,
    tekne: { tip: $('#tip').value, boy: s('boy'), en: s('en'), cekim: s('cekim'), deplasman: s('deplasman'), seyir: s('seyir'), azami: s('azami'), yalpa: s('yalpa') || 0, stabilizor: $('#stabilizor').checked } });
}
isci.onmessage = ({ data: d }) => {
  if (d.tur === 'hava') { hava = d.hava; denizler = d.tip; $('#havagetir').disabled = false; tahminYasi(d.alindi); return okCiz(); }
  if (d.no !== undefined && d.no !== no) return; // eski istek
  if (d.tur === 'hata') { $('#havagetir').disabled = false; return durum(d.mesaj, true); }
  if (d.tur === 'rota') goster(d); else saatler(d.l);
};
isci.onerror = () => durum('Hesap motoru yüklenemedi. Sayfayı yenile.', true);
const gorunen = () => { const b = map.getBounds(), s = (x, a, c) => Math.max(a, Math.min(c, x)); return { guney: s(b.getSouth(), B.guney, B.kuzey - .5), kuzey: s(b.getNorth(), B.guney + .5, B.kuzey), bati: s(b.getWest(), B.bati, B.dogu - .5), dogu: s(b.getEast(), B.bati + .5, B.dogu) }; };
const denizMi = (lat, lon) => denizler[Math.floor((lat - B.guney) * 32) * (B.dogu - B.bati) * 32 + Math.floor((lon - B.bati) * 32)] > 0;
const havaDugme = L.control({ position: 'topright' });
havaDugme.onAdd = () => { const b = L.DomUtil.create('button', 'canli havagetir'); b.type = 'button'; b.id = 'havagetir'; b.textContent = 'Buranın havası'; L.DomEvent.disableClickPropagation(b); b.onclick = () => { b.disabled = true; isci.postMessage({ tur: 'hava', kutu: gorunen() }); }; return b; };
havaDugme.addTo(map);
isci.postMessage({ tur: 'hava', kutu: gorunen(), ilk: true }); $('#havagetir').disabled = true;
map.on('moveend', () => { try { const c = map.getCenter(); localStorage.gorunum = JSON.stringify([c.lat, c.lng, map.getZoom()]); } catch {} okCiz(); });
function okCiz() {
  oklar.clearLayers(); ruzgar.clearLayers(); if (!hava || !Number.isFinite(kalkis())) return;
  const ad = hava.adim * Math.max(1, Math.ceil(66 / (hava.adim / 360 * 256 * 2 ** map.getZoom()))); // oklar üst üste binmesin
  const g = map.getBounds().pad(.1), kes = (bas, a, z, pay) => { const l = []; for (let x = bas + pay * ad; x < z; x += ad) if (x > a) l.push(x); return l; }, laS = p => kes(hava.lat0, g.getSouth(), Math.min(g.getNorth(), hava.lat0 + (hava.ny - 1) * hava.adim), p), loS = p => kes(hava.lon0, g.getWest(), Math.min(g.getEast(), hava.lon0 + (hava.nx - 1) * hava.adim), p);
  const ok = (lat, lon, u, v, yazi, renk, katman) => { if (denizMi(lat, lon)) L.marker([lat, lon], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'ok', iconSize: [40, 36], html: `<svg width="40" height="36" viewBox="0 0 40 36" aria-hidden="true"><g transform="rotate(${(Math.atan2(u, v) * 180 / Math.PI).toFixed(0)} 20 13)" stroke="${renk}" stroke-width="2.2" fill="none" opacity=".85"><path d="M20 22V4M15 9l5-5 5 5"/></g><text x="20" y="34" text-anchor="middle" font-size="11" font-weight="600" fill="${renk}" stroke="#fff" stroke-width="2.5" paint-order="stroke">${yazi}</text></svg>` }) }).addTo(katman); };
  for (const lat of laS(.25)) for (const lon of loS(.25)) {
    const h = havaAl(hava, lat, lon, kalkis()); ok(lat, lon, h.ru, h.rv, `${say(Math.hypot(h.ru, h.rv), 0)}/${say(h.hm, 0)}`, '#7a1f7a', ruzgar);
  }
  for (const lat of laS(.75)) for (const lon of loS(.75)) {
    const h = havaAl(hava, lat, lon, kalkis()), [p, q] = h.dalga, a = p.H >= q.H ? p : q; ok(lat, lon, a.u, a.v, say(Math.hypot(p.H, q.H)), '#12415a', oklar);
  }
}
const gelis = (u, v) => Math.atan2(u, v) * 180 / Math.PI + 180;
const HAMLE_SERT = 27; // knot, yaklaşık 7 bofor
let yas = 0, etiketler = [];
const hizlar = L.layerGroup().addTo(map);
function etiketCiz() { // hız etiketleri birbirini ve rotayı kapatmasın
  hizlar.clearLayers(); if (!cizim.getLayers().length) return; const dolu = [];
  for (const x of [...etiketler].sort((a, b) => b.mil - a.mil)) {
    const o = [(x.a.lat + x.b.lat) / 2, (x.a.lon + x.b.lon) / 2], p = map.latLngToLayerPoint(o);
    if (map.latLngToLayerPoint([x.a.lat, x.a.lon]).distanceTo(map.latLngToLayerPoint([x.b.lat, x.b.lon])) < 24 || dolu.some(q => Math.abs(q.x - p.x) < 54 && Math.abs(q.y - p.y) < 34)) continue;
    dolu.push(p); L.marker(o, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'hizet', iconSize: [46, 20], iconAnchor: [-8, 10], html: say(x.V, 0) + ' kn' }) }).addTo(hizlar);
  }
}
map.on('zoomend', etiketCiz);
function tahminYasi(t) { yas = (Date.now() - t) / 3600e3; }
function goster({ r, k: kk, a, b, emniyet, yalpa, alindi }) {
  tahminYasi(alindi);
  const ll = p => [p.lat, p.lon], bc = r.bacaklar.filter((x, i, l) => x.mil >= .05 || l.length === 1);
  if (kk) L.polyline([ll(kk.bacaklar[0].a), ...kk.bacaklar.map(x => ll(x.b))], { color: '#12303f', weight: 2, dashArray: '5 6', interactive: false }).addTo(cizim);
  etiketler = [];
  bc.forEach((x, i) => {
    L.polyline([ll(x.a), ll(x.b)], { color: '#fff', weight: 8 }).addTo(cizim);
    L.polyline([ll(x.a), ll(x.b)], { color: x.dar ? '#a3162e' : renk(x.J), weight: x.dar ? 4 : 5, dashArray: x.dar ? '3 7' : null }).bindTooltip(`Bacak ${i + 1}: ${say(x.V, 0)} kn, ${x.dar ? 'dar/sığ geçit, elle seyir' : etiket(x.J)}`).addTo(cizim);
    etiketler.push(x);
  });
  uc.forEach((m, i) => { const s = i ? b : a, l = m.getLatLng(); if (Math.hypot(l.lat - s.lat, l.lng - s.lon) > 1e-4) L.polyline([l, ll(s)], { color: '#a3162e', weight: 2, dashArray: '2 5' }).bindTooltip('Sığ ya da dar bölge: elle seyir').addTo(cizim); });
  rota = bc; if (takip) { takip.bacak = 0; takip.uzak = 0; surukle(false); takipYaz(); } else map.fitBounds(L.latLngBounds([a, b, ...bc.map(x => x.b)].map(ll)), { paddingTopLeft: [40, 95], paddingBottomRight: [40, matchMedia('(width < 800px)').matches ? 105 : 60] });
  etiketCiz();
  const u = [];
  if (yas > 3) u.push(`Tahmin ${sure(yas)} önce alındı, yenisi indirilemedi. İnternete bağlanınca yeniden hesapla.`);
  if (hava?.adim >= .5) u.push(`Uzun rota: tahmin yaklaşık ${say(hava.adim * 60, 0)} mil arayla alındı. Boğaz ve burun rüzgârları görünmeyebilir. Yaklaştıkça kısa rotalarla yeniden hesapla.`);
  if (bc.some(x => x.dar)) u.push('Kırmızı kesikli bölümler dar ya da sığ geçit. Derinlik verisi burada güvenilir değil: resmî haritaya bakarak elle geç.');
  const hb = bc.reduce((m, x) => x.enH > m.enH ? x : m);
  if (Math.round(hb.enH) >= HAMLE_SERT) u.push(`${Math.round(hb.enH) >= 34 ? 'Fırtına kuvvetinde hamle' : 'Sert hamle'}: ${bc.indexOf(hb) + 1}. bacakta ${say(hb.enH, 0)} knota çıkıyor (${saat(hb.enHt)}). ${Math.round(hb.enH) >= 34 ? 'Bu saatte çıkma.' : 'Aşağıdaki kalkış saatlerinde hamleye de bak.'}`);
  if (r.enJ >= 2.6) u.push('Rotanın bir bölümünde deniz bu tekne için sert. Çıkışı ertelemeyi düşün.');
  if (r.risk > .4) u.push('Kıçtan gelen dik dalgalarla savrulma riski var.');
  const sat = (ad, x) => `<tr><th scope="row">${ad}</th><td>${say(x.mil)} mil</td><td>${sure(x.sure)}</td><td><span class="nokta" style="background:${renk(x.J)}"></span>${etiket(x.J)}</td><td>${say(x.enY)}°</td><td>${say(x.enH, 0)} kn</td></tr>`;
  $('#sonuc').innerHTML = `<p class="baslik"><span class="nokta" style="background:${renk(r.J)}"></span>${etiket(r.J)}: ${say(r.mil)} mil, ${sure(r.sure)}</p>
  <p>Kalkış ${saat(r.kalkis)}, varış ${saat(r.varis)}.</p>${u.map(x => `<p class="dikkat">${x}</p>`).join('')}
  <div class="tablo" tabindex="0" role="region" aria-labelledby="c1"><table><caption id="c1">Bacaklar</caption><thead><tr><th>#</th><th>Rota</th><th>Hız</th><th>Mil</th><th>Konfor</th><th>Rüzgâr ve dalga</th></tr></thead><tbody>${bc.map((x, i) => { const [p, q] = x.hava.dalga, d = p.H >= q.H ? p : q;
    return `<tr><th scope="row">${i + 1}</th><td>${String(Math.round(x.yon) % 360).padStart(3, '0')}°</td><td class="hiz">${say(x.V, 0)} kn</td><td>${say(x.mil)}</td><td><span class="nokta" style="background:${renk(x.J)}"></span>${x.dar ? 'Dar geçit' : etiket(x.J)}</td><td class="hd"><span>Rüzgâr ${say(Math.hypot(x.hava.ru, x.hava.rv), 0)} kn, hamle <b class="${Math.round(x.enH) >= HAMLE_SERT ? 'sert' : ''}">${say(x.enH, 0)}</b>, ${goreliYon(gelis(x.hava.ru, x.hava.rv), x.yon)}</span><span>Dalga ${say(Math.hypot(p.H, q.H))} m, ${say(d.T)} sn, ${goreliYon(gelis(d.u, d.v), x.yon)}</span></td></tr>`; }).join('')}</tbody></table></div>
  ${kk ? `<div class="tablo" tabindex="0" role="region" aria-labelledby="c2"><table><caption id="c2">Karşılaştırma</caption><thead><tr><th></th><th>Yol</th><th>Süre</th><th>Konfor</th><th>Yalpa</th><th>Hamle</th></tr></thead><tbody>${sat('Önerilen', r)}${sat('En kısa, seyir hızı', kk)}</tbody></table></div>` : ''}
  <div id="saatler"><h2>Kalkış saati</h2><p class="ipucu">Diğer saatler hesaplanıyor…</p></div>
  <p class="ipucu">Rota gerçek kuzeye göre, hız suya göredir. En az derinlik ${say(emniyet)} m. Kullanılan yalpa süresi ${say(yalpa)} sn. Yalpa ortalama (RMS) değerdir, tek tek dalgalarda iki katını aşabilir.</p>`;
  $('#sonuc').hidden = false; durum(''); if (!takip && matchMedia('(width < 800px)').matches) $('#sonuc').scrollIntoView({ block: 'start' });
}
function saatler(l) {
  const e = $('#saatler'); if (!e) return; if (!l.length) { e.remove(); return; }
  const en = l.reduce((a, b) => b.J < a.J - .02 ? b : a);
  e.innerHTML = `<div class="tablo" tabindex="0" role="region" aria-labelledby="c3"><table><caption id="c3">Kalkış saati</caption><thead><tr><th>Kalkış</th><th>Süre</th><th>Hamle</th><th>Konfor</th><th></th></tr></thead><tbody>${l.map(x => `<tr class="${x === en ? 'en' : ''}"><th scope="row">${saat(x.kalkis)}</th><td>${sure(x.sure)}</td><td class="${Math.round(x.enH) >= HAMLE_SERT ? 'sert' : ''}">${say(x.enH, 0)} kn</td><td><span class="nokta" style="background:${renk(x.J)}"></span>${etiket(x.J)} (${say(x.J)})${x === en ? ', en rahat' : ''}</td><td>${x.d ? `<button type="button" data-d="${x.kalkis}">Seç</button>` : 'Seçili'}</td></tr>`).join('')}</tbody></table></div><p class="ipucu">Parantezdeki sayı sarsıntı puanıdır, düşük olan daha rahattır.</p>`;
  e.querySelectorAll('button').forEach(b => b.onclick = () => { k.value = yerel(+b.dataset.d * 3600e3); okCiz(); hesapla(); });
}

// Telefona kurulum
navigator.serviceWorker?.register('sw.js').catch(e => console.warn('Çevrimdışı destek açılamadı', e));
let kurulum; const kurulu = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); kurulum = e; $('#kur').hidden = false; });
addEventListener('appinstalled', () => $('#kur').hidden = true);
$('#kur').onclick = async () => { await kurulum?.prompt(); kurulum = null; $('#kur').hidden = true; };
if (!kurulu && 'standalone' in navigator && navigator.maxTouchPoints > 1) $('#kurios').hidden = false;

// ---------- Canlı konum ----------
const kart = L.control({ position: 'bottomleft' });
kart.onAdd = () => { const d = L.DomUtil.create('div', 'kart'); d.hidden = true; d.innerHTML = '<div id="kbilgi"></div><p id="kuyari" role="alert"></p><div class="sira"><button type="button" id="kyeni" hidden>Buradan yeniden hesapla</button><button type="button" id="korta" hidden>Beni ortala</button><button type="button" id="kbitir">Takibi bitir</button></div>'; L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d); return d; };
kart.addTo(map);
const canliDugme = L.control({ position: 'topleft' });
canliDugme.onAdd = () => { const b = L.DomUtil.create('button', 'canli'); b.type = 'button'; b.id = 'canli'; b.textContent = 'Canlı konum'; L.DomEvent.disableClickPropagation(b); return b; };
canliDugme.addTo(map);
const surukle = ac => uc.forEach(m => m?.dragging[ac ? 'enable' : 'disable']());
let ekranKilidi = null;
async function ekraniAcikTut() { try { if (takip && document.visibilityState === 'visible' && (!ekranKilidi || ekranKilidi.released)) { const k = await navigator.wakeLock.request('screen'); if (takip) ekranKilidi = k; else k.release(); } } catch {} } // desteklenmiyorsa ekran normal kapanır
document.addEventListener('visibilitychange', ekraniAcikTut);

$('#canli').onclick = () => {
  if (takip) return;
  if (!navigator.geolocation) return durum('Bu telefon ya da tarayıcı konum vermiyor.', true);
  takip = { gecmis: [], bacak: 0, uzak: 0, izle: true, sonFix: Date.now(), hata: '', katman: L.layerGroup().addTo(map) };
  takip.no = navigator.geolocation.watchPosition(konumGeldi, konumHatasi, { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
  takip.saat = setInterval(takipYaz, 5000); // sinyal kesilirse kart bunu göstersin
  $('main').classList.add('takipte'); map.invalidateSize(); scrollTo(0, 0); if (rota) surukle(false); ekraniAcikTut(); takipYaz();
};
function takipBitir(mesaj) {
  if (!takip) return; navigator.geolocation.clearWatch(takip.no); clearInterval(takip.saat); takip.katman.remove(); takip = null;
  ekranKilidi?.release().catch(() => {}); ekranKilidi = null; surukle(true); $('main').classList.remove('takipte'); map.invalidateSize(); takipYaz(); if (mesaj) durum(mesaj, true);
}
$('#kbitir').onclick = () => takipBitir();
$('#korta').onclick = () => { takip.izle = true; ortala(); takipYaz(); };
map.on('dragstart', () => { if (takip) { takip.izle = false; takipYaz(); } });
function konumHatasi(e) {
  if (e.code === 1) return takipBitir('Konum izni verilmedi. Telefon ayarlarından bu site için konumu açıp yeniden dene.');
  if (takip) { takip.kesik = true; takipYaz(); }
}
function konumGeldi({ coords: c }) {
  if (!takip) return; const t = Date.now();
  const p = { lat: c.latitude, lon: c.longitude, t, dogruluk: c.accuracy }; takip.p = p; takip.sonFix = t; takip.kesik = false;
  takip.gecmis.push(p); takip.gecmis = takip.gecmis.filter(x => t - x.t < 40e3);
  Object.assign(takip, hareket(takip.gecmis, c)); if (takip.yon != null) takip.sonYon = takip.yon;
  if (rota) { const k = rotadaKonum(rota, p, takip.bacak); takip.bacak = k.i; takip.k = k; takip.uzak = !k.basta && k.sapma > sapmaSiniri(k.bacak, c.accuracy) ? takip.uzak + 1 : 0; }
  if (!takip.isaret) {
    takip.daire = L.circle([p.lat, p.lon], { radius: c.accuracy, color: '#0b5c7d', weight: 1, fillOpacity: .12, interactive: false }).addTo(takip.katman);
    takip.isaret = L.marker([p.lat, p.lon], { interactive: false, keyboard: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'tekne', iconSize: [36, 36], html: '<svg width="36" height="36" viewBox="0 0 36 36"><path d="M18 3c6 7 7 14 6 28H12C11 17 12 10 18 3z" fill="#e67e22" stroke="#fff" stroke-width="2.5"/></svg>' }) }).addTo(takip.katman);
    map.setView([p.lat, p.lon], Math.max(map.getZoom(), 12), { animate: false });
  }
  takip.daire.setLatLng([p.lat, p.lon]).setRadius(c.accuracy); takip.isaret.setLatLng([p.lat, p.lon]);
  takip.isaret.getElement().firstChild.style.transform = `rotate(${takip.sonYon ?? 0}deg)`;
  ortala(); takipYaz();
}
function ortala() { if (takip?.izle && takip.p) map.panTo([takip.p.lat, takip.p.lon], { animate: false }); }
const uc3 = d => String(Math.round(d) % 360).padStart(3, '0') + '°';
const yol = m => m < 0.1 ? say(m * 1852, 0) + ' m' : say(m, m < 1 ? 2 : 1) + ' mil';
function takipYaz() {
  const d = $('.kart'); if (!d) return; d.hidden = !takip; if (!takip) return;
  const t = takip, u = []; let h = '';
  if (!t.p) h = '<p>GPS sinyali bekleniyor…</p>';
  else {
    h = `<p class="kb"><b>${t.hiz == null ? '–' : say(t.hiz)} kn</b> <b>${t.yon == null ? '–' : uc3(t.yon)}</b> <small>GPS, yere göre</small></p>`;
    if (rota) {
      const k = rotadaKonum(rota, t.p, t.bacak), b = k.bacak;
      if (k.vardi) h += '<p>Varış noktasındasın.</p>';
      else if (k.basta) h += `<p>Rotanın başlangıcı ${yol(k.sapma)} uzakta. İlk bacak ${uc3(b.yon)}, ${say(b.V, 0)} kn.</p>`;
      else h += `<p>Bacak ${k.i + 1}/${rota.length}: önerilen <b>${say(b.V, 0)} kn</b>, rota <b>${uc3(b.yon)}</b>${b.dar ? ' (dar geçit, elle seyir)' : ''}</p><p>${k.sapma < 0.02 ? 'Rota üstündesin' : `Rotanın ${yol(k.sapma)} ${k.taraf === 'iskelede' ? 'iskelesindesin' : 'sancağındasın'}`}</p><p>${k.sonraki ? `Dönüşe ${yol(k.donuse)}, sonra ${uc3(k.sonraki.yon)} ve ${say(k.sonraki.V, 0)} kn. ` : ''}Varışa ${yol(k.kalan)}, önerilen hızla ${sure(k.sure)}</p>`;
      if (t.uzak >= 3) u.push(`Rotadan ${yol(k.sapma)} uzaktasın.`);
    } else h += `<p>${no && uc[0] && uc[1] ? 'Çizili rota yok.' : 'Rota çizersen kalan yol ve önerilen hız da görünür.'}</p>`;
    if (t.p.dogruluk > 100) u.push(`Konum kaba: ${say(t.p.dogruluk, 0)} m hata payı.`);
    const g = (Date.now() - t.sonFix) / 1000; if (g > 20 || (t.kesik && g > 10)) u.push(`GPS sinyali yok, konum ${say(g, 0)} saniye önceki.`);
  }
  if (t.hata) u.push(t.hata);
  $('#kbilgi').innerHTML = h; const y = u.join(' '); if ($('#kuyari').textContent !== y) $('#kuyari').textContent = y;
  $('#kyeni').hidden = !(uc[1] && t.p && (t.uzak >= 3 || !rota)); $('#korta').hidden = t.izle || !t.p;
}
$('#kyeni').onclick = () => {
  const p = takip.p, l = [p.lat, p.lon]; if (!L.latLngBounds(kutu).contains(l)) return durum(`Konumun ${B.ad} dışında.`, true);
  if (uc[0]) uc[0].setLatLng(l); else koy(0, l); k.value = yerel(Date.now()); takip.uzak = 0; okCiz(); hesapla();
};
