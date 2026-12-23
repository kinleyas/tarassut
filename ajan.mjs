// Ülke ajanları: her ülkenin kendi ajanı vardır. Ajan, zamanı gelince kendi ülkesinin ulusal ve yerel basınını ve
// gazetecilerin herkese açık mesleki hesaplarını tarar, haberleri yerel modele okutur, ülke raporunu yazar, yanıt vermeyen kaynağı bildirir.
import { readFileSync } from 'node:fs';
import { kaynaklar, kaynakBul } from './lib/db.mjs';
import { hesaplar, topla as hesapTopla, oku as iletiOku } from './sosyal.mjs';
import { topla, ayikla, eslestir, degerlendir, kisalt } from './pipeline.mjs';
import { adDuzelt, ekranYazi, latinMi, sayilarTutuyorMu, adlarTutuyorMu, olumTutuyorMu, ulkeleriBul, kelimeler, jaccard } from './lib/sozluk.mjs';
import { siyasetOku } from './siyaset.mjs';
import * as model from './lib/model.mjs';

const DK = 60_000, SAAT = 60 * DK;
const HABER_SINIRI = 40; // Bir ajan bir turda en çok bu kadar haber okur; böylece kalabalık bir ülke diğerlerini bekletmez.
const ILETI_SINIRI = 15;
const ERKEN = 5 * DK; // Okunmamış haberi kalan ajan beş dakika sonra yeniden sıraya girer.

const tanim = JSON.parse(readFileSync(new URL('./data/ajanlar.json', import.meta.url), 'utf8'));
const sahipli = new Set(tanim.flatMap((a) => a.ulkeler ?? []));
const bakar = (a, ulke) => (a.ulkeler ? a.ulkeler.includes(ulke) : !sahipli.has(ulke));
// BBC Farsça gibi bir yayın İngiltere'nindir ama İran'ı anlatır; "ajan" alanı onu İran ajanına verir. Güven puanında yine kendi ülkesi sayılır.
export const ajanlar = tanim.map((a) => ({ ...a, kaynaklar: kaynaklar.filter((k) => (k.ajan ? k.ajan === a.id : bakar(a, k.ulke))), gazeteciler: hesaplar.filter((h) => h.tur === 'gazeteci' && bakar(a, h.ulke)) }));

const satir = (db, id) => db.prepare('SELECT * FROM ajan WHERE id=?').get(id);
const kimlikler = (l) => JSON.stringify(l.map((x) => x.id));
export const bekleyenSay = (db, a) => db.prepare("SELECT COUNT(*) n FROM haber WHERE durum='bekliyor' AND kaynak IN (SELECT value FROM json_each(?))").get(kimlikler(a.kaynaklar)).n;

// Ajanın sıradaki tur zamanı. Hiç çalışmamış ajan hemen çalışır.
export function sonraki(s, a) { return s ? Date.parse(s.son) + (s.bekleyen > 0 && s.model ? ERKEN : a.dakika * DK) : 0; }
export const siradakiler = (db, an = Date.now()) => ajanlar.map((a) => ({ a, t: sonraki(satir(db, a.id), a) })).filter((x) => x.t <= an).sort((x, y) => x.t - y.t).map((x) => x.a);

const ONEM = { saldiri: 30, anlasma: 28, catisma: 25, konuslanma: 25, diplomasi: 14, tatbikat: 14, tedarik: 12, demec: 10, diger: 0 };
const olayUlkesi = (u) => (/^(Kıbrıs|KKTC)/.test(u) ? 'Kıbrıs' : u);
// O ülkenin basınının son 24 saatte yazdığı olaylar. Türkiye'yi ve ülkenin kendisini ilgilendiren olay öne alınır; dünya haberi arkada kalır.
export function basinOlaylari(db, a) {
  const l = new Map();
  for (const x of db.prepare(`SELECT o.id, o.tur, o.ozet, o.puan, o.ulkeler, o.son, h.kaynak, h.url, h.baslik, h.bilgi FROM haber h JOIN olay o ON o.id=h.olay LEFT JOIN gorus g ON g.olay=o.id
    WHERE h.tarih>=? AND o.puan IS NOT NULL AND COALESCE(g.karar,'')<>'yanlis' AND h.kaynak IN (SELECT value FROM json_each(?)) ORDER BY h.tarih DESC`).all(new Date(Date.now() - 24 * SAAT).toISOString(), kimlikler(a.kaynaklar))) {
    const o = l.get(x.id) ?? { id: x.id, tur: x.tur, puan: x.puan, ulkeler: JSON.parse(x.ulkeler), son: x.son, ozet: null };
    // Rapora ülkenin kendi kaynağının Türkçe metni girer; çevrilememiş başlık girmez.
    const b = JSON.parse(x.bilgi);
    if (!o.ozet && (b.ceviri || kaynakBul.get(x.kaynak)?.dil === 'tr')) { o.ozet = b.ozet; o.kaynak = kaynakBul.get(x.kaynak)?.ad ?? x.kaynak; o.url = x.url; }
    l.set(x.id, o);
  }
  const kendi = new Set((a.ulkeler ?? []).map(olayUlkesi));
  const deger = (o) => { const u = new Set([...o.ulkeler, ...ulkeleriBul(o.ozet)]); return (ONEM[o.tur] ?? 0) + o.puan * 0.3 + (u.has('Türkiye') ? 35 : 0) + ([...u].some((x) => kendi.has(x)) ? 45 : 0); };
  return [...l.values()].filter((o) => o.ozet).sort((x, y) => deger(y) - deger(x) || y.son.localeCompare(x.son));
}

// Cümle başlıktan sapıyorsa (sayı, ülke, ölüm bilgisi veya sözcüklerin çoğu değişmişse) cümle kullanılmaz.
export function cumleTutuyorMu(c, baslik) {
  // Başlıkta sözü söyleyen belli değilse model konuşan uyduramaz: "Pentagon kontrollü F-35'ler uygun değil" bir kez "Pentagon bildirdi" oldu.
  if (/(?:bildirdi|duyurdu|açıkladı|belirtti|söyledi|vurguladı)\.$/.test(c) && !/:|bildir|duyur|açıkla|belirt|söyle|vurgula/.test(baslik)) return false;
  return !!c && /(?:[dt][ıiuü]|yor|[ae]c[ae]k|m[ıiuü]ş|[ıiuüae]r|ıldı)\.$/u.test(c) && latinMi(c) && sayilarTutuyorMu(c, baslik) && sayilarTutuyorMu(baslik, c) && adlarTutuyorMu(c, baslik) && adlarTutuyorMu(baslik, c) && olumTutuyorMu(c, baslik) && jaccard(kelimeler(c), kelimeler(baslik)) >= 0.45;
}

// Zaten tam cümle olan başlık modele verilmez; model onu yeniden yazarken harf hatası yapabiliyor ("dışıladı").
export function tamCumleMi(s) {
  const t = s.replace(/\.$/, ''), w = t.split(/\s+/).filter((x) => /^\p{L}/u.test(x));
  return w.length >= 4 && !/:\s| [-–] |[?!;…]|\.\./.test(t) && /(?:[dt][ıiuü]|yor|[ae]c[ae]k|m[ıiuü]ş)$/u.test(t) && w.filter((x) => /^\p{Lu}/u.test(x)).length / w.length < 0.7;
}

// Rapor en önemli üç haberden oluşur; her cümle tek haberden yazılır ve özgün haberine bağlanır.
// Düzgün cümle çıkmayan haber atlanır, sıradakine geçilir. Girdisi değişmedikçe yeniden yazılmaz.
export async function raporYaz(db, a, { yaz = model.haberCumlesi } = {}) {
  if (!a.ulkeler) return null;
  const l = basinOlaylari(db, a).slice(0, 8), eski = db.prepare('SELECT * FROM ajanrapor WHERE ajan=?').get(a.id), anahtar = l.map((o) => o.ozet).join('|');
  if (eski && JSON.parse(eski.icerik).anahtar === anahtar) return null;
  const cumleler = [];
  for (const o of l) {
    if (cumleler.length === 3) break;
    let metin = tamCumleMi(o.ozet) ? kisalt(o.ozet, 1) : '';
    if (!metin) { const c = kisalt(adDuzelt(String(await yaz(o.ozet) ?? '').replace(/\s+/g, ' ')), 1); if (cumleTutuyorMu(c, o.ozet)) metin = c; }
    // Aynı gelişmenin iki haberi raporda iki cümle olmaz.
    if (metin && !cumleler.some((x) => jaccard(kelimeler(x.metin), kelimeler(metin)) >= 0.25)) cumleler.push({ metin: ekranYazi(adDuzelt(metin)), olay: o.id, kaynak: o.kaynak, url: o.url });
  }
  const r = { anahtar, cumleler };
  db.prepare('INSERT OR REPLACE INTO ajanrapor VALUES (?,?,?)').run(a.id, new Date().toISOString(), JSON.stringify(r));
  return r;
}

export async function ajanCalistir(db, a, { modelVar = true, bildir = () => {} } = {}) {
  const de = (s) => bildir(`${a.ad} ajanı: ${s}`), basla = Date.now();
  de('kaynaklar taranıyor');
  const t = await topla(db, { liste: a.kaynaklar });
  if (a.gazeteciler.length) await hesapTopla(db, { liste: a.gazeteciler });
  let okunan = 0, degisen = [];
  if (modelVar) {
    okunan = await ayikla(db, { azami: HABER_SINIRI, liste: a.kaynaklar, ilerleme: (n, m) => de(`haberler okunuyor, ${n}/${m}`) });
    de('olaylar eşleştiriliyor');
    degisen = await eslestir(db);
    await degerlendir(db, degisen);
    if (a.gazeteciler.length) await iletiOku(db, { azami: ILETI_SINIRI, liste: a.gazeteciler, ilerleme: (n, m) => de(`gazeteci paylaşımları okunuyor, ${n}/${m}`) });
    // Siyaset bölümündeki bir hata ajanın askerî haberlerini durdurmaz.
    await siyasetOku(db, a, { ilerleme: (n, m) => de(`siyaset haberleri okunuyor, ${n}/${m}`) }).catch((e) => { if (e.cause?.code === 'ECONNREFUSED') throw e; console.error(`Siyaset haberleri okunamadı (${a.id}): ${e.message}`); });
    de('rapor yazılıyor');
    await raporYaz(db, a).catch((e) => { if (e.cause?.code === 'ECONNREFUSED') throw e; console.error(`Ülke raporu yazılamadı (${a.id}): ${e.message}`); });
  }
  db.prepare('INSERT OR REPLACE INTO ajan VALUES (?,?,?,?,?,?,?,?)').run(a.id, new Date().toISOString(), (satir(db, a.id)?.tur ?? 0) + 1, t.yeni, okunan, bekleyenSay(db, a), modelVar ? 1 : 0, Math.round((Date.now() - basla) / 1000));
  return { ...t, okunan, degisen: degisen.length };
}

// Yerel yayın: yerel basın ile devlet yayıncılarının bölge servisleri.
const yerelMi = (k) => k.tur === 'yerel basın' || !!k.bolge;
// Sayfanın verisi. olaylar: sunucunun hazırladığı son 24 saatin olayları.
export function ajanVerisi(db, olaylar, iletiler, calisan = null) {
  const sinir = new Date(Date.now() - 24 * SAAT).toISOString(), tarama = new Map(db.prepare('SELECT * FROM tarama').all().map((x) => [x.kaynak, x])), aksama = new Map(db.prepare('SELECT * FROM aksama').all().map((x) => [x.kaynak, x]));
  const say = new Map(db.prepare('SELECT kaynak, COUNT(*) toplam, SUM(olay IS NOT NULL) askeri FROM haber WHERE alindi>=? GROUP BY kaynak').all(sinir).map((x) => [x.kaynak, x]));
  return ajanlar.map((a) => {
    const s = satir(db, a.id), r = db.prepare('SELECT * FROM ajanrapor WHERE ajan=?').get(a.id), adlar = new Set(a.kaynaklar.map((k) => k.ad)), yerelAd = new Set(a.kaynaklar.filter(yerelMi).map((k) => k.ad));
    const l = !a.ulkeler ? [] : olaylar.flatMap((o) => { const h = o.haberler.filter((x) => adlar.has(x.kaynak)); return h.length ? [{ id: o.id, tur: o.tur, ozet: o.ozet, puan: o.puan, son: o.son, onem: o.onem, turkiye: o.ulkeler.includes('Türkiye'), yerel: h.some((x) => yerelAd.has(x.kaynak)), kaynaklar: [...new Map(h.map((x) => [x.kaynak, { ad: x.kaynak, url: x.url }])).values()].slice(0, 4) }] : []; }).sort((x, y) => y.onem - x.onem);
    const topla_ = (f) => a.kaynaklar.reduce((t, k) => t + (say.get(k.id)?.[f] ?? 0), 0), toplam = topla_('toplam'), askeri = topla_('askeri'), gaz = new Set(a.gazeteciler.map((g) => g.ad));
    return {
      id: a.id, ad: a.ad, dakika: a.dakika, calisiyor: calisan === a.id, son: s?.son ?? null, sonraki: s ? new Date(sonraki(s, a)).toISOString() : null, tur: s?.tur ?? 0, bekleyen: s?.bekleyen ?? 0,
      ulusal: a.kaynaklar.length - yerelAd.size, yerel: yerelAd.size, gazeteci: a.gazeteciler.length, toplam, askeri,
      rapor: r ? { zaman: r.zaman, cumleler: JSON.parse(r.icerik).cumleler ?? [] } : null,
      turkiye: l.filter((o) => o.turkiye).slice(0, 12), haberler: l.filter((o) => !o.turkiye).slice(0, 12), yerelHaber: l.filter((o) => o.yerel).slice(0, 12),
      iletiler: iletiler.filter((x) => gaz.has(x.ad) && bakar(a, x.ulke)).slice(0, 20),
      aksayan: a.kaynaklar.filter((k) => aksama.has(k.id)).map((k) => ({ ad: k.ad, hata: tarama.get(k.id)?.hata ?? '', adet: aksama.get(k.id).adet, ilk: aksama.get(k.id).ilk })),
      kaynaklar: a.kaynaklar.map((k) => ({ ad: k.ad, tur: k.tur, bolge: k.bolge ?? '', not: k.not, sayfa: new URL(k.url).origin, zaman: tarama.get(k.id)?.zaman ?? null, hata: tarama.get(k.id)?.durum === 'hata' })),
      gazeteciler: a.gazeteciler.map((g) => ({ ad: g.ad, yayin: g.yayin, konu: g.konu, platform: g.platform, sayfa: g.platform === 'youtube' ? `https://www.youtube.com/channel/${g.adres}` : g.platform === 'bluesky' ? `https://bsky.app/profile/${g.adres}` : new URL(g.adres).origin, x: g.x ? `https://x.com/${g.x}` : null })),
    };
  });
}
