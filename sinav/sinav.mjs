// Yerel modeli etiketlenmiş gerçek haberlerle sınar: node sinav/sinav.mjs [1|2]
// Etiketleri Claude, model çalışmadan önce yalnızca başlık ve özete bakarak verdi. null = belirsiz, puana katılmaz.
import { readFileSync, writeFileSync } from 'node:fs';
import { MODEL } from '../lib/model.mjs';
import { haberOku, ayniOlay } from '../pipeline.mjs';
import { kaynakBul } from '../lib/db.mjs';

const no = process.argv[2] === '1' ? '1' : '2'; // 1: ayar kümesi, 2: ayarda kullanılmayan kontrol kümesi
const ac = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const { etiketler: E, ciftler: CIFT } = ac(`etiket${no}.json`);

const liste = ac(`ornek${no}.json`);
const sonuc = [];
const t0 = Date.now();
for (const [i, h] of liste.entries()) {
  try { sonuc[i + 1] = await haberOku(h); } catch (e) { console.log(`${i + 1} HATA ${e.message}`); }
}
const sn = (Date.now() - t0) / 1000;
let dogru = 0, n = 0, kacan = 0, fazla = 0, turD = 0, turN = 0;
for (const [i, [askeri, ...tur]] of Object.entries(E)) {
  const s = sonuc[i]; if (!s) continue;
  if (askeri !== null) { n++; if (s.askeri === askeri) dogru++; else { askeri ? kacan++ : fazla++; console.log(`ALAKA ${i}: beklenen ${askeri} | ${liste[i - 1].baslik}`); } }
  if (askeri && s.askeri) { turN++; if (tur.includes(s.tur)) turD++; else console.log(`TÜR ${i}: ${s.tur}, beklenen ${tur} | ${liste[i - 1].baslik}`); }
}
// Çevirisi denetimden geçmeyen İngilizce haber ekranda İngilizce kalır.
const ing = liste.map((h, i) => [h, sonuc[i + 1]]).filter(([h, s]) => s?.askeri && kaynakBul.get(h.kaynak).dil === 'en');
let cd = 0;
for (const [a, b, ayni] of CIFT) {
  const y = sonuc[a] && sonuc[b] ? await ayniOlay(sonuc[a], sonuc[b]) : null;
  if (y === ayni) cd++; else console.log(`EŞLEŞME ${a}-${b}: ${y}, beklenen ${ayni}`);
}
console.log({ model: MODEL, haberBasinaSn: +(sn / liste.length).toFixed(1), askeriMi: `${dogru}/${n}`, kacan, fazla, tur: `${turD}/${turN}`, eslesme: `${cd}/${CIFT.length}`, cevrilen: `${ing.filter(([, s]) => s.ceviri).length}/${ing.length}` });
writeFileSync(new URL(`sonuc${no}-${MODEL.replace(/[^a-z0-9.]+/gi, '_')}.json`, import.meta.url), JSON.stringify(sonuc.map((s, i) => s && { no: i, baslik: liste[i - 1].baslik, ...s }).filter(Boolean), null, 1));
