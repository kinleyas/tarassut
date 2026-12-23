// Yerel modelin "bu haber hangi senaryoyu güçlendirir?" kararını sınar: node sinav/yon.mjs [ayar|kontrol]
// Etiketleri Claude, model çalışmadan önce verdi. Talimat yalnızca ayar kümesine bakılarak düzeltildi.
import { readFileSync } from 'node:fs';
import { yonBul, MODEL } from '../lib/model.mjs';

const ac = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const konular = ac('../data/senaryo-claude.json').dosyalar;
const ad = new Map(ac('../data/dosyalar.json').map((d) => [d.id, d]));
const kume = process.argv[2] === 'kontrol' ? 'kontrol' : 'ayar';
const liste = ac('etiket-yon.json').filter((e) => e.kume === kume);
let dogru = 0, hepDurum = 0; const t0 = Date.now();
for (const e of liste) {
  const y = await yonBul(ad.get(e.konu), konular[e.konu].senaryolar, e).catch((x) => ({ secim: `HATA ${x.message}` }));
  if (e.kabul.includes(y.secim)) dogru++; else console.log(`${e.konu} #${e.olay}: ${y.secim}, beklenen ${e.kabul} | ${e.ozet}`);
  if (e.kabul.includes('durum')) hepDurum++;
}
console.log({ model: MODEL, kume, dogru: `${dogru}/${liste.length}`, hepDurumDeseydi: `${hepDurum}/${liste.length}`, sn: +((Date.now() - t0) / 1000 / liste.length).toFixed(1) });
