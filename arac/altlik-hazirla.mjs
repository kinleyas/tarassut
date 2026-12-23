// Natural Earth ülke sınırlarını bölgeye kırpar, küçültür ve public/altlik.json dosyasına yazar.
// Kullanım: node arac/altlik-hazirla.mjs ne_10m_admin_0_countries_tur.geojson
// Kaynak (kamu malı): https://github.com/nvkelso/natural-earth-vector
import { readFileSync, writeFileSync } from 'node:fs';
import { SINIR, OLCEK, EN, BOY, izdusum } from '../lib/izdusum.mjs';

const kistir = (x, a, b) => Math.min(b, Math.max(a, x));
const AD = { 'Northern Cyprus': 'KKTC', Cyprus: 'Güney Kıbrıs', 'United Arab Emirates': 'BAE', 'Bosnia and Herzegovina': 'Bosna-Hersek' };

const DENIZLER = [['Karadeniz', 34, 43.3], ['Akdeniz', 18.5, 34.3], ['Doğu Akdeniz', 30.5, 33.6], ['Kızıldeniz', 38.2, 20.6], ['Hazar Denizi', 50.6, 41.8], ['Basra Körfezi', 51.2, 27.4], ['Arap Denizi', 63, 19], ['Aden Körfezi', 48.5, 12.4], ['Ege', 25.1, 38.6]];

const g = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const ulkeler = [];
for (const f of g.features) {
  const parcalar = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let d = '', enBuyuk = null;
  for (const halka of parcalar.flat()) {
    const b = halka.map((n) => n[0]), e = halka.map((n) => n[1]);
    if (Math.max(...b) < SINIR.bati || Math.min(...b) > SINIR.dogu || Math.max(...e) < SINIR.guney || Math.min(...e) > SINIR.kuzey) continue;
    // Aynı ızgaraya yuvarlanan ortak sınırlar komşu ülkelerde çakışır, arada boşluk kalmaz.
    const n = [];
    for (const [x, y] of halka) {
      const [px, py] = izdusum(kistir(x, SINIR.bati, SINIR.dogu), kistir(y, SINIR.guney, SINIR.kuzey)).map((v) => Math.round(v * 2.5) / 2.5);
      const son = n.at(-1);
      if (!son || son[0] !== px || son[1] !== py) n.push([px, py]);
    }
    if (n.length < 4) continue;
    const yaz = (v) => String(Math.round(v * 10) / 10);
    d += `M${yaz(n[0][0])} ${yaz(n[0][1])}`;
    for (let i = 1; i < n.length; i++) d += `l${yaz(n[i][0] - n[i - 1][0])} ${yaz(n[i][1] - n[i - 1][1])}`;
    d += 'z';
    const kx = n.map((p) => p[0]), ky = n.map((p) => p[1]), en = Math.max(...kx) - Math.min(...kx), alan = en * (Math.max(...ky) - Math.min(...ky));
    if (!enBuyuk || alan > enBuyuk.alan) enBuyuk = { alan, en, x: (Math.max(...kx) + Math.min(...kx)) / 2, y: (Math.max(...ky) + Math.min(...ky)) / 2 };
  }
  if (!d) continue;
  const p = f.properties, icte = p.LABEL_X > SINIR.bati && p.LABEL_X < SINIR.dogu && p.LABEL_Y > SINIR.guney && p.LABEL_Y < SINIR.kuzey;
  const [x, y] = icte ? izdusum(p.LABEL_X, p.LABEL_Y) : [enBuyuk.x, enBuyuk.y];
  ulkeler.push({ ad: AD[p.ADMIN] ?? p.NAME_TR ?? p.NAME, d, x: Math.round(x), y: Math.round(y), en: Math.round(enBuyuk.en) });
}
writeFileSync(new URL('../public/altlik.json', import.meta.url), JSON.stringify({ en: EN, boy: BOY, olcek: OLCEK, denizler: DENIZLER.map(([ad, b, e]) => [ad, ...izdusum(b, e).map(Math.round)]), ulkeler }));
console.log(ulkeler.length, 'ülke', EN, BOY, ulkeler.map((u) => u.ad).join(', '));
