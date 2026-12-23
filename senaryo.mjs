// Senaryo akışı: kanıt dosyası (kod) -> senaryolar (model) -> karşıt görüş (model) -> denetim (kod) -> kayıt
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { dbAc, anlasmalar, dosyalar } from './lib/db.mjs';
import { ilgiliMi, latinMi, yazimDuzelt } from './lib/sozluk.mjs';
import * as model from './lib/model.mjs';
import { yerelGun } from './pipeline.mjs';

export const ESIK = 45; // Bu puanın altındaki haber senaryoya kanıt olamaz.
const GUN = 24 * 3600_000;
const kayitBul = new Map(anlasmalar.kayitlar.map((k) => [k.id, k]));

const ONEM = { anlasma: 15, konuslanma: 12, diplomasi: 10, saldiri: 8, catisma: 6, demec: 5, tatbikat: 5, tedarik: 5, diger: 0 };
export function kanitSec(db, dosya, { gun = 7, azami = 14 } = {}) {
  return db.prepare(`SELECT o.* FROM olay o LEFT JOIN gorus g ON g.olay=o.id WHERE o.son>=? AND o.puan>=? AND COALESCE(g.karar,'') NOT IN ('yanlis','eslesme')`)
    .all(new Date(Date.now() - gun * GUN).toISOString(), ESIK)
    .map((o) => ({ ...o, ulkeler: JSON.parse(o.ulkeler) })).filter((o) => ilgiliMi(dosya, o))
    .sort((a, b) => b.puan + ONEM[b.tur] - a.puan - ONEM[a.tur]).slice(0, azami);
}

const kayitMetni = (k) => `${k.id}. ${k.ad} (${k.tarih || 'tarihsiz'}, ${k.durum}): ${k.ozet}`;
const dosyaMetni = (d, olaylar) => `SORU: ${d.soru} Süre: ${d.ufuk} gün.\n\nANLAŞMALAR VE KRİZLER\n${d.kayitlar.map((i) => kayitMetni(kayitBul.get(i))).join('\n')}\n\nSON HABERLER (güven puanı / 100)\n${olaylar.map((o, i) => `H${i + 1}. [${o.puan}] ${o.son.slice(0, 10)} ${o.ozet}${o.celiski ? ' (kaynaklar çelişiyor)' : ''}`).join('\n') || 'Yok'}`;

const m = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const KOORDINAT = /\d{1,3}[.,]\d{3,}\s*°?\s*[NSEWKGDB]?\s*[,/]\s*\d{1,3}[.,]\d{3,}|\d{1,3}°\s*\d{1,2}['′]/;

// Olasılık tek sayı değil aralık olarak gösterilir; kesinlik izlenimi vermez.
export function aralik(p) {
  if (p <= 5) return [1, 5];
  const yuvarla = (x) => Math.round(x / 5) * 5;
  const alt = Math.max(5, yuvarla(p * 0.75)), ust = Math.min(95, yuvarla(p * 1.25));
  return [alt, ust > alt ? ust : alt + 5];
}

// Yazan kim olursa olsun aynı denetimden geçer. Dayanağı olmayan senaryo atılır.
export function denetle(liste, { olayBul, itirazlar = [] }) {
  const kanit = (x) => {
    const gorulen = new Set();
    return (Array.isArray(x) ? x : []).map((k) => {
      const ref = m(k?.ref, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
      const cozulmus = kayitBul.has(ref) ? { kayit: ref } : olayBul(ref) ? { olay: olayBul(ref) } : null;
      if (!cozulmus || gorulen.has(ref)) return null;
      gorulen.add(ref);
      return { ...cozulmus, neden: m(k.neden, 300) };
    }).filter(Boolean);
  };
  const s = [], sablonlar = new Set();
  (Array.isArray(liste) ? liste : []).forEach((x, i) => {
    if (!model.SABLONLAR.includes(x?.sablon) || sablonlar.has(x.sablon)) return;
    const y = itirazlar.find((t) => t.sira === i + 1);
    const p = Number(x.olasilik), q = Number(y?.olasilik);
    const o = { sablon: x.sablon, baslik: m(x.baslik, 120), anlatim: m(x.anlatim, 900), ham: Number.isFinite(q) ? (Math.max(1, p) + Math.max(1, q)) / 2 : Math.max(1, p),
      destek: kanit(x.destek), karsi: kanit(x.karsi), benzer: kayitBul.has(m(x.benzer, 12)) ? { kayit: m(x.benzer, 12), neden: m(x.benzerNeden, 300) } : null,
      gosterge: (Array.isArray(x.gosterge) ? x.gosterge : []).map((g) => m(g, 200)).filter(Boolean).slice(0, 5), itiraz: m(x.itiraz ?? y?.itiraz, 500), gerekce: m(x.gerekce, 400), kosul: (Array.isArray(x.kosul) ? x.kosul : []).map((g) => m(g, 160)).filter(Boolean).slice(0, 3) };
    const hepsi = [o.baslik, o.anlatim, o.itiraz, o.gerekce, ...o.kosul, ...o.gosterge, ...o.destek.map((k) => k.neden), ...o.karsi.map((k) => k.neden)].join(' ');
    if (!o.baslik || !o.anlatim || !Number.isFinite(o.ham) || !o.destek.length || !o.karsi.length || !latinMi(hepsi) || KOORDINAT.test(hepsi)) return;
    sablonlar.add(x.sablon); s.push(o);
  });
  if (s.length < 3) return null;
  const toplam = s.reduce((t, o) => t + o.ham, 0);
  return s.map(({ ham, ...o }) => ({ ...o, olasilik: Math.round((ham / toplam) * 100) })).sort((a, b) => b.olasilik - a.olasilik);
}

// Yazılmış olasılık TEMEL haber ağırlığında sayılır; yeni haberler bunun üstüne eklenir. Haberler sonucu en fazla %30 değiştirebilir.
const TEMEL = 20, AZAMI_PAY = 0.3;
export function egilim(senaryolar, kararlar) {
  const agirlik = Object.fromEntries(senaryolar.map((s) => [s.sablon, 0]));
  for (const k of kararlar) if (k.secim in agirlik) agirlik[k.secim] += k.puan / 100;
  const toplam = Object.values(agirlik).reduce((a, b) => a + b, 0);
  if (!toplam) return Object.fromEntries(senaryolar.map((s) => [s.sablon, s.olasilik]));
  const pay = Math.min(AZAMI_PAY, toplam / (toplam + TEMEL));
  return Object.fromEntries(senaryolar.map((s) => [s.sablon, Math.round((1 - pay) * s.olasilik + (pay * 100 * agirlik[s.sablon]) / toplam)]));
}

// Yerel modeller Ollama adıyla kaydedilir ("qwen3:8b" gibi, iki nokta içerir).
export const yerelMi = (yazar) => yazar.includes(':');
// Yazılmış temel tahminin son sürümünü verir. Yerel modellerin kendi yazdıkları temel sayılmaz.
export const temelSurum = (db, dosya) => db.prepare("SELECT * FROM senaryo WHERE dosya=? AND instr(yazar,':')=0 ORDER BY zaman DESC LIMIT 1").get(dosya);

// Temel tahminden sonra gelen ve en az ESIK puanlı her olay için yerel modele sorar.
export async function yonGuncelle(db, { bildir = () => {}, yonBul = model.yonBul } = {}) {
  let n = 0;
  for (const d of dosyalar) {
    const t = temelSurum(db, d.id);
    if (!t) continue;
    const { senaryolar } = JSON.parse(t.icerik);
    const sorulan = new Set(db.prepare('SELECT olay FROM yon WHERE dosya=? AND surum=?').all(d.id, t.zaman).map((x) => x.olay));
    const kullanilan = new Set(senaryolar.flatMap((s) => [...s.destek, ...s.karsi].map((k) => k.olay)));
    for (const o of kanitSec(db, d, { azami: 60 })) {
      if (sorulan.has(o.id) || kullanilan.has(o.id)) continue;
      bildir(`Senaryo eğilimi hesaplanıyor: ${d.ad}`);
      try {
        const y = await yonBul(d, senaryolar, o);
        db.prepare('INSERT OR REPLACE INTO yon VALUES (?,?,?,?,?,?,?)').run(o.id, d.id, t.zaman, [...model.SABLONLAR, 'yok'].includes(y.secim) ? y.secim : 'yok', latinMi(m(y.gerekce, 200)) ? yazimDuzelt(m(y.gerekce, 200)) : '', model.MODEL, new Date().toISOString());
        n++;
      } catch (e) { console.error(`Eğilim bulunamadı (olay ${o.id}): ${e.message}`); }
    }
  }
  return n;
}

export function kaydet(db, dosya, yazar, senaryolar, ek = {}) {
  const simdi = new Date();
  db.prepare('INSERT OR REPLACE INTO senaryo VALUES (?,?,?,?,?)').run(dosya, yazar, yerelGun(simdi), simdi.toISOString(), JSON.stringify({ ...ek, senaryolar }));
}

export async function yerelUret(db, d) {
  const olaylar = kanitSec(db, d);
  const metin = dosyaMetni(d, olaylar);
  const { senaryolar } = await model.senaryoYaz(metin);
  const { itirazlar } = await model.karsitGorus(metin, senaryolar.map((s, i) => `${i + 1}) ${s.baslik}: ${s.anlatim} (yüzde ${s.olasilik})`).join('\n'));
  const olayBul = (ref) => (/^H\d+$/.test(ref) ? olaylar[Number(ref.slice(1)) - 1]?.id : undefined);
  const s = denetle(senaryolar, { olayBul, itirazlar });
  if (!s) throw new Error('Denetimden geçen senaryo sayısı üçten az');
  kaydet(db, d.id, model.MODEL, s);
  return s;
}

// Günde bir kez, o gün henüz yazılmamış dosyalar için çalışır.
export async function gunlukSenaryolar(db, bildir = () => {}) {
  const kalan = dosyalar.filter((d) => !db.prepare('SELECT 1 FROM senaryo WHERE dosya=? AND yazar=? AND gun=?').get(d.id, model.MODEL, yerelGun()));
  for (const [i, d] of kalan.entries()) {
    bildir(`Senaryolar yazılıyor: ${i + 1}/${kalan.length}`);
    await yerelUret(db, d).catch((e) => console.error(`Senaryo yazılamadı (${d.id}): ${e.message}`));
  }
}

// node senaryo.mjs            : yerel modelle bütün dosyalar
// node senaryo.mjs kanit      : dosyaların kanıtlarını listeler
// node senaryo.mjs ekle x.json: dışarıda yazılmış senaryoları aynı denetimden geçirip ekler
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = dbAc();
  const [komut, yol] = process.argv.slice(2);
  if (komut === 'kanit') {
    for (const d of dosyalar) console.log(`\n## ${d.id}\n${kanitSec(db, d, { azami: 30 }).map((o) => `#${o.id} [${o.puan}] ${o.son.slice(5, 16)} ${o.tur}: ${o.ozet}`).join('\n')}`);
  } else if (komut === 'ekle') {
    const { yazar, dosyalar: ds } = JSON.parse(readFileSync(yol, 'utf8'));
    const varMi = db.prepare('SELECT id FROM olay WHERE id=? AND puan>=?');
    for (const [id, v] of Object.entries(ds)) {
      const s = dosyalar.some((d) => d.id === id) && denetle(v.senaryolar, { olayBul: (ref) => (/^H\d+$/.test(ref) ? varMi.get(Number(ref.slice(1)), ESIK)?.id : undefined) });
      if (s) kaydet(db, id, yazar, s, { ozet: m(v.ozet, 600) });
      console.log(id, s ? `${s.length}/${v.senaryolar.length} senaryo eklendi` : 'REDDEDİLDİ', s ? s.map((x) => `${x.sablon} %${x.olasilik} (${x.destek.length}+${x.karsi.length} kanıt)`).join(', ') : '');
    }
  } else {
    for (const d of dosyalar) {
      const t = Date.now();
      try { const s = await yerelUret(db, d); console.log(`\n## ${d.id} (${Math.round((Date.now() - t) / 1000)} sn)\n${JSON.stringify(s, null, 1)}`); } catch (e) { console.log(`\n## ${d.id} HATA ${e.message}`); }
    }
  }
  db.close();
}
