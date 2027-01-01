# Konfor Rota

Akdeniz'in tamamında (Cebelitarık – İskenderun, Marmara dahil) tekneler için en konforlu rotayı ve her bacakta gidilecek hızı öneren, telefona kurulabilen web uygulaması. Dalga, rüzgâr, hamle ve akıntı tahminini kullanır.

> **Uyarı:** Planlama yardımcısıdır, seyir haritası değildir. Konfor puanları gerçek seyirle doğrulanmamıştır. Rotayı her zaman resmî haritada kontrol edin.

- Çalıştırma: `node server.mjs`, sonra `http://localhost:5178`
- Testler: `node --test`
- Derinlik verisini yenileme: `node tools/derinlik-indir.mjs`, sonra `node tools/karo-uret.mjs` ve `public/isci.js` içindeki `DERINLIK` adını değiştir
- Rota önce 1/32 derecelik deniz ağında (`kaba.dat`), sonra o hattın 12 mil çevresinde ~115 m'lik derinlik karolarında aranır. Telefon yalnız gereken karoları indirir.
- Korint Kanalı gibi derinlik verisinde kapalı görünen geçitler kullanılmaz; bilinenler kaynağıyla `GECITLER` listesine eklenir.

Veri: [EMODnet Bathymetry](https://emodnet.ec.europa.eu/en/bathymetry), © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıcıları (ODbL), [OpenSeaMap](https://www.openseamap.org/), [Open-Meteo](https://open-meteo.com/) (CC BY 4.0; ücretsiz servis ticari kullanıma kapalıdır).
