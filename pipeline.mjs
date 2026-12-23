// Akış: topla -> ayıkla (model) -> eşleştir (kod + model) -> puanla (kod) -> günlük özet (model)
import { pathToFileURL } from 'node:url';
import { dbAc, kaynaklar, kaynakBul, dosyalar } from './lib/db.mjs';
import { rssOku, akisMetni } from './lib/rss.mjs';
import { ingilizceMi, sade, askeriMi, ulkeleriBul, alintiAjans, kelimeler, jaccard, BOLGE, adDuzelt, latinMi, ulkeAdi, sayilarTutuyorMu, yansizBaslik, adliMi, ilgiliMi, adlarTutuyorMu, olumTutuyorMu } from './lib/sozluk.mjs';
import { yabanciMi, DIL_ADI, TERIM, TURK_SEHRI, BASRA, yalin } from './lib/diller.mjs';
import { puanla } from './lib/puan.mjs';
import * as model from './lib/model.mjs';

const SAAT = 3600_000;
const AZAMI_YAS = 48 * SAAT; // İki günden eski haber alınmaz.
const simdi = () => new Date().toISOString();

const YEREL = new Set(['yerel basın', 'savunma basını', 'ordu gazetesi']);

const KUSUR = 5, KUSUR_ARA = 6 * SAAT; // Art arda beş kez yanıt vermeyen kaynağa altı saatte bir bakılır.

export async function topla(db, { liste: okunacak = kaynaklar } = {}) {
  // İki günde okunamamış haber artık haber değildir; sırayı tıkamasın.
  db.prepare("UPDATE haber SET durum='elendi' WHERE durum='bekliyor' AND tarih<?").run(new Date(Date.now() - AZAMI_YAS).toISOString());
  const aksayan = new Map(db.prepare('SELECT a.kaynak, a.adet, t.zaman FROM aksama a LEFT JOIN tarama t ON t.kaynak=a.kaynak').all().map((x) => [x.kaynak, x]));
  const kusur = db.prepare('INSERT INTO aksama VALUES (?,1,?) ON CONFLICT(kaynak) DO UPDATE SET adet=adet+1'), duzeldi = db.prepare('DELETE FROM aksama WHERE kaynak=?');
  const ekle = db.prepare('INSERT OR IGNORE INTO haber (kaynak,url,baslik,ozet,tarih,alindi,alinti,durum) VALUES (?,?,?,?,?,?,?,?)');
  const tarama = db.prepare('INSERT INTO tarama VALUES (?,?,?,?,?) ON CONFLICT(kaynak) DO UPDATE SET zaman=excluded.zaman,durum=excluded.durum,adet=excluded.adet,hata=excluded.hata');
  let yeni = 0, aday = 0;
  // Yüzden fazla kaynağa aynı anda bağlanınca bir kısmı yanıt vermiyor; aynı anda en çok 20 kaynak okunur.
  const sira = okunacak.filter((k) => { const x = aksayan.get(k.id); return !x || x.adet < KUSUR || Date.now() - Date.parse(x.zaman) >= KUSUR_ARA; });
  await Promise.all(Array.from({ length: 20 }, async () => { for (let k; (k = sira.shift());) await tekKaynak(k); }));
  return { yeni, aday };

  async function tekKaynak(k) {
    try {
      const cek = async () => {
        const r = await fetch(k.url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; OSINT-student-reader/0.1)' }, signal: AbortSignal.timeout(20_000) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return rssOku(await akisMetni(r));
      };
      // Geçici kopmada kaynak hemen aksıyor sayılmaz, bir kez daha denenir. Sunucunun reddettiği istek (HTTP hatası) yinelenmez.
      const liste = await cek().catch((e) => { if (/^HTTP /.test(e.message)) throw e; return cek(); });
      if (!liste.length) throw new Error('Akışta haber bulunamadı');
      for (const h of liste) {
        const an = Date.now();
        const t = h.tarih ? Math.min(Date.parse(h.tarih), an) : an;
        if (an - t > AZAMI_YAS) continue;
        if (k.dil === 'tr' && ingilizceMi(h.baslik)) continue;
        const metin = `${h.baslik}. ${h.ozet}`;
        // Yerel basın kendi ülkesinin adını çoğu zaman yazmaz; onda ülke şartı aranmaz, bölgeye modelden sonra bakılır.
        const yabanci = yabanciMi(k.dil), uygun = askeriMi(metin, yabanci) && (YEREL.has(k.tur) || ulkeleriBul(metin, yabanci).length > 0);
        const { changes } = ekle.run(k.id, h.url, h.baslik, h.ozet, new Date(t).toISOString(), simdi(), alintiAjans(metin), uygun ? 'bekliyor' : 'elendi');
        if (changes) { yeni++; if (uygun) aday++; }
      }
      tarama.run(k.id, simdi(), 'tamam', liste.length, null); duzeldi.run(k.id);
    } catch (e) {
      tarama.run(k.id, simdi(), 'hata', 0, String(e.cause?.code || e.message).slice(0, 200)); kusur.run(k.id, simdi());
    }
  }
}

const kaynakUlkesi = (k) => (/^(Kıbrıs|KKTC)/.test(k.ulke) ? 'Kıbrıs' : k.ulke);

// "Kıbrıs'ın güneyinde" (denizde) ile "Güney Kıbrıs'ta" (karada) bambaşka şeylerdir; model ikisini karıştırdı.
const KIBRIS_GUNEYI = /νοτι(?:ως|α) της κυπρου|south of (?:the )?(?:coast of )?cyprus|южно от кипър|южнее кипра|югу от кипра/u;
// "Batı, Ermenistan'ı ..." cümlesi "Batı Ermenistan" diye okunuyordu; kaynakta bu ad geçmiyorsa özne ayrılır.
const BATI_ERMENISTAN = /западн\p{L}* армени|արեւմտյան հայաստան|արևմտյան հայաստան|western armenia|qərbi ermənistan/u;
// "Konuşlandırma" bildiren haberde model "konuşulma" yazabiliyor.
const KONUSLANMA = /نشر|dislocat|desfasurat|разполож|размест|разверн|deploy|αναπτυ/u;
export function yonDuzelt(ceviri, h) {
  const k = yalin(`${h.baslik} ${h.ozet ?? ''}`);
  // Model, Gürcistan'ın adını bazen İngilizce bırakıyor.
  let c = ceviri.replace(/Georgia['’]ya(?!\p{L})/gu, "Gürcistan'a").replace(/Georgia(['’])(n?)(?=[ıi]n(?!\p{L}))/gu, 'Gürcistan$1').replace(/(?<!\p{L})Georgia(?!\p{L})/gu, 'Gürcistan');
  if (KIBRIS_GUNEYI.test(k)) c = c.replace(/Güney Kıbrıs['’]ta/gu, "Kıbrıs'ın güneyinde");
  if (!BATI_ERMENISTAN.test(k)) c = c.replace(/Batı Ermenistan(?=['’][ıi]n(?!\p{L}))/gu, "Batı'nın Ermenistan").replace(/Batı Ermenistan/gu, 'Batı, Ermenistan');
  // Türkiye F-35 satmaz; "Türkiye'den F-35 tedariki" yönü ters çevrilmiş cümledir.
  c = c.replace(/Türkiye['’]den (?=F-35\p{L}*(?: savaş)?(?: uça[kğ]\p{L}*)? (?:tedarik|satın al))/gu, "Türkiye'ye ");
  if (KONUSLANMA.test(k)) c = c.replace(/konuşul(?=mas)/gu, 'konuşlandırıl').replace(/(?<=l[ae]r[ıi] )konuş(?:uldu|t?tu|turdu)(?!\p{L})/gu, 'konuşlandırdı').replace(/konuşuldu/gu, 'konuşlandırıldı');
  return c;
}

// Çeviride kaynakta olmayan sayı, ülke veya deniz varsa ya da ölüm bilgisi kaybolduysa çeviri kullanılmaz.
export function ceviriTutuyorMu(ceviri, h) {
  const kaynak = `${h.baslik} ${h.ozet ?? ''}`, k = kaynakBul.get(h.kaynak), yabanci = yabanciMi(k?.dil);
  // Çevrilmeden kopyalanan cümle çeviri sayılmaz (Rumence ve Azerbaycan Türkçesi de Latin harflidir).
  if (yabanci && jaccard(kelimeler(ceviri ?? ''), kelimeler(h.baslik)) > 0.7) return false;
  if (yabanci && TURK_SEHRI.test(sade(ceviri ?? '')) && !ulkeleriBul(kaynak, true).includes('Türkiye')) return false;
  // Özgün başlıkta adı geçen her ülke çeviride de olmalıdır; "Romanya" bir kez "Rumeli" diye çevrildi.
  if (yabanci) { const c = new Set([...ulkeleriBul(ceviri ?? ''), kaynakUlkesi(k), /Devrim Muhafız/.test(ceviri ?? '') ? 'İran' : null, /Meriç|Gümülcine|Dedeağaç|İskeçe|Sakız|Midilli|Rodos|Girit/.test(ceviri ?? '') ? 'Yunanistan' : null]); if (!ulkeleriBul(h.baslik, true).every((u) => c.has(u))) return false; }
  // Patriot savunma sistemidir; "Patriot ile üs vuruldu" cümlesi, vurulan Patriot'un yanlış çevirisidir.
  if (/Patriot(?: hava savunma)?(?: (?:sistem|füze|batarya)\p{L}*?(?:iyle|ıyla|yle|yla)| (?:sistem|füze|batarya)\p{L}* ile| ile|['’]\p{L}*l[ae]) (?:[^.]{0,30} )?(?:hedef al|vur)/u.test(ceviri ?? '')) return false;
  if (yabanci && /Basra(?! Körfez)/.test(ceviri ?? '') && !BASRA.test(yalin(kaynak))) return false;
  return !!ceviri && latinMi(ceviri) && sayilarTutuyorMu(ceviri, kaynak) && adlarTutuyorMu(ceviri, kaynak, { yabanci, kendi: yabanci ? kaynakUlkesi(k) : null }) && olumTutuyorMu(ceviri, h.baslik, yabanci);
}

// Haberi modele okutur. Çeviri denetimden kalırsa bir kez daha, yalnızca çeviri için sorar.
// Model bazen tarafı yazmıyor: "Devrim Muhafızları Kuveyt'e saldırdı" haberinde yalnızca Kuveyt kalınca haber bölge dışı sayılıyordu.
export async function haberOku(h) {
  return ulkeTamamla(await haberiOku(h), h);
}

// Bölge ülkesi yazılmamışsa özetten ve yer adından bulunur. Yerel gazete kendi ülkesinin adını yazmaz ("Kuban'da İHA saldırısı"); hiçbir ülke yoksa gazetenin ülkesi alınır.
export function ulkeTamamla(b, h) {
  if (!b.askeri) return b;
  const l = [...new Set(b.ulkeler.map(ulkeAdi))], k = kaynakBul.get(h.kaynak);
  if (!l.some((u) => u in BOLGE)) l.push(...ulkeleriBul(`${b.ozet} ${b.yer ?? ''}`), ...(/Devrim Muhafız/.test(b.ozet) ? ['İran'] : []));
  if (!l.length && ['yerel basın', 'ordu gazetesi'].includes(k?.tur)) l.push(kaynakUlkesi(k));
  return { ...b, ulkeler: [...new Set(l)].slice(0, 6) };
}

async function haberiOku(h) {
  const k = kaynakBul.get(h.kaynak), g = { ...h, kaynakAd: k?.ad ?? h.kaynak };
  if (yabanciMi(k?.dil)) return yabanciOku(g, h, k.dil);
  const b = temizle(await model.ayikla(g), h);
  if (!b.askeri || b.ceviri || k?.dil === 'tr') return b;
  const c = adDuzelt(String(await model.cevir(g).catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 400));
  return ceviriTutuyorMu(c, h) ? { ...b, ozet: c, ceviri: true } : b;
}

// Haber başlığı alışkanlıkları temizlenir: "- FOTOĞRAFLAR" gibi ekler, bölü çizgisi, Türkçede olmayan vurgu işaretleri.
const duzenle = (s) => s.replace(/\s*[-–|(]\s*(?:FOTO|VİDEO|VIDEO|Foto|Video|GÜNCELLEN|Güncellen)[^)]*\)?$/u, '').replace(/\s*\/\s+/g, '; ').replace(/[áàéèíìóòúù]/g, (c) => c.normalize('NFD')[0]).replace(/[.\s]+$/, '');

// Yunanca, Arapça gibi dillerdeki haber: önce çeviri, sonra Türkçe metinden ayıklama. Denetim her zaman özgün metne göre yapılır.
async function yabanciOku(g, h, dil) {
  const c = await model.yabanciCevir(g, DIL_ADI[dil], TERIM[dil]);
  const m = (x, n) => adDuzelt(String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)), baslik = duzenle(yonDuzelt(m(c.baslik, 400), h)), metin = yonDuzelt(m(c.metin, 900), h);
  const b = temizle(await model.ayikla({ ...g, baslik, ozet: metin }), h);
  // Model, saldırıyı kınayan veya ölü sayısı veren haberi sık sık askerî saymıyor.
  if (/(?:İHA|[Hh]ava|[Ff]üze|[İi]nsansız)[^.]{0,30}saldırı/u.test(`${baslik}. ${metin}`)) b.askeri = true;
  // Mayın, savaş kalıntısı ve patlama haberlerini de; komşu ülkede güvenlik durumunu gösterirler.
  if (/(?<!\p{L})(?:savaş kalıntı|mayın|el yapımı patlayıcı|patlama ses)|(?:İsrail|Rus|İran|ABD|Ukrayna|Türk)[^.]{0,100}bombala/u.test(`${baslik}. ${metin}`)) b.askeri = true;
  // Çevrilen metinde geçmeyen yer adı yazılmaz.
  if (b.yer && ![...kelimeler(b.yer)].some((w) => kelimeler(`${baslik} ${metin}`).has(w))) b.yer = '';
  if (adliMi(baslik)) b.askeri = false;
  if (!b.askeri) return b;
  // Çevrilen başlık denetimden geçiyorsa o kullanılır. Hiçbir ülke adı vermeyen kapalı başlık ("İlk savaş başarılıydı") yerine modelin özeti yazılır.
  if (ceviriTutuyorMu(baslik, h) && !(b.ceviri && (!ulkeleriBul(baslik).length || /\?$/.test(baslik)))) return { ...b, ozet: baslik, ceviri: true };
  // İngilizce haber özgün başlığıyla gösterilir; Yunanca veya Arapça başlığı okuyan anlayamaz, haber kullanılmaz.
  return b.ceviri ? b : { ...b, askeri: false, cevrilemedi: true };
}

// Model çıktısı da güvenilmez: beklenen biçime zorlanır.
export function temizle(b, h) {
  const m = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const d = (x, n) => (Array.isArray(x) ? [...new Set(x.map((y) => m(y, 60)).filter(Boolean))].slice(0, n) : []);
  const ulkeler = d(b.ulkeler, 6).filter(latinMi).map(ulkeAdi);
  const ceviri = yonDuzelt(adDuzelt(m(b.ozet, 400)), h);
  // Türkçe haberde model yeniden yazmaz, kaynağın başlığı kullanılır. Çeviri bozuksa özgün başlık gösterilir.
  const turkce = kaynakBul.get(h.kaynak)?.dil === 'tr';
  const ozet = turkce ? yansizBaslik(h.baslik) : ceviriTutuyorMu(ceviri, h) ? ceviri : h.baslik;
  let tur = model.TURLER.includes(b.tur) ? b.tur : 'diger';
  if (tur === 'diger' && m(b.konusan, 120) && m(b.soz, 400)) tur = 'demec';
  let kesinlik = ['dogrudan', 'iddia', 'soylenti'].includes(b.kesinlik) ? b.kesinlik : 'iddia';
  // "X, vurduğunu duyurdu" biçimindeki olay tek tarafın açıklamasıdır; model bunu sık kaçırıyor.
  if (kesinlik === 'dogrudan' && ['saldiri', 'catisma', 'konuslanma'].includes(tur) && /(duyurdu|bildirdi|açıkladı|iddia etti|öne sürdü|savundu)/.test(`${ozet} ${ceviri}`)) kesinlik = 'iddia';
  return {
    askeri: b.askeri === true && !adliMi(h.baslik), tur, ozet, ceviri: !turkce && ozet !== h.baslik,

    ulkeler: ulkeler.length ? [...new Set(ulkeler)] : ulkeleriBul(`${h.baslik}. ${h.ozet}`, yabanciMi(kaynakBul.get(h.kaynak)?.dil)).slice(0, 4),
    yer: adDuzelt(m(b.yer, 80)), silahlar: d(b.silahlar, 5).filter(latinMi).map(adDuzelt), kesinlik,
    konusan: turkce ? m(b.konusan, 120) : adDuzelt(m(b.konusan, 120)), soz: turkce ? m(h.ozet, 300) : latinMi(m(b.soz, 400)) ? adDuzelt(m(b.soz, 400)) : '',
  };
}

export async function ayikla(db, { azami = 150, liste: okunacak = kaynaklar, ilerleme = () => {}, oku = haberOku } = {}) {
  const liste = db.prepare("SELECT * FROM haber WHERE durum='bekliyor' AND kaynak IN (SELECT value FROM json_each(?)) ORDER BY tarih DESC").all(JSON.stringify(okunacak.map((k) => k.id)))
    // Kuyruk uzunsa Türkiye'den söz eden haber önce okunur; ötekiler yeniden eskiye gider.
    .map((h) => ({ h, tr: ulkeleriBul(`${h.baslik} ${h.ozet}`, yabanciMi(kaynakBul.get(h.kaynak)?.dil)).includes('Türkiye') })).sort((a, b) => b.tr - a.tr).slice(0, azami).map((x) => x.h);
  const yaz = db.prepare('UPDATE haber SET durum=?, bilgi=?, deneme=deneme+1 WHERE id=?');
  let n = 0;
  for (const h of liste) {
    try {
      const b = await oku(h);
      const bolgede = b.ulkeler.some((u) => u in BOLGE);
      yaz.run(b.askeri && bolgede ? 'islendi' : 'elendi', JSON.stringify(b), h.id);
    } catch (e) {
      // Bağlantı koptuysa haber sırada kalır; aynı haber üç kez hata verirse bırakılır.
      if (e.cause?.code === 'ECONNREFUSED') throw e;
      yaz.run(h.deneme >= 2 ? 'hata' : 'bekliyor', null, h.id);
      console.error(`Ayıklama hatası (haber ${h.id}): ${e.message}`);
    }
    ilerleme(++n, liste.length);
  }
  return n;
}

export function benzerlik(a, b) {
  const metin = jaccard(kelimeler(a.ozet), kelimeler(b.ozet));
  const ulke = jaccard(new Set(a.ulkeler), new Set(b.ulkeler));
  const yer = a.yer && b.yer && jaccard(kelimeler(a.yer), kelimeler(b.yer)) > 0 ? 0.15 : 0;
  const tur = a.tur === b.tur ? 0.05 : 0;
  return ulke === 0 ? 0 : metin + ulke * 0.1 + yer + tur;
}

const ESIK = 0.28;
const tanim = (x) => `${x.ozet} (Yer: ${x.yer || 'belirtilmemiş'})`;
// Önce ucuz kod süzgeci, geçerse model karar verir.
export async function ayniOlay(a, b, ayniMi = model.ayniOlayMi) {
  const s = benzerlik(a, b);
  if (s < ESIK) return false;
  return s >= 0.8 || ayniMi(tanim(a), tanim(b));
}

export async function eslestir(db, { ayniMi = model.ayniOlayMi } = {}) {
  const yeniler = db.prepare("SELECT * FROM haber WHERE durum='islendi' AND olay IS NULL ORDER BY tarih").all();
  const degisen = new Set();
  for (const h of yeniler) {
    const b = JSON.parse(h.bilgi);
    const t = Date.parse(h.tarih);
    const adaylar = db.prepare('SELECT * FROM olay WHERE son >= ? AND ilk <= ?').all(new Date(t - 36 * SAAT).toISOString(), new Date(t + 36 * SAAT).toISOString())
      .map((o) => ({ ...o, ulkeler: JSON.parse(o.ulkeler) })).map((o) => ({ o, s: benzerlik(b, o) })).filter((x) => x.s >= ESIK).sort((x, y) => y.s - x.s).slice(0, 3);
    let olay = null;
    for (const { o } of adaylar) if (await ayniOlay(b, o, ayniMi)) { olay = o; break; }
    let id;
    if (olay) {
      id = olay.id;
      const ulkeler = [...new Set([...olay.ulkeler, ...b.ulkeler])].slice(0, 8);
      db.prepare('UPDATE olay SET ilk=min(ilk,?), son=max(son,?), ulkeler=?, yer=COALESCE(NULLIF(yer,\'\'),?) WHERE id=?').run(h.tarih, h.tarih, JSON.stringify(ulkeler), b.yer, id);
    } else {
      id = db.prepare('INSERT INTO olay (tur,ozet,yer,ulkeler,bolgede,ilk,son) VALUES (?,?,?,?,?,?,?)').run(b.tur, b.ozet, b.yer, JSON.stringify(b.ulkeler), 1, h.tarih, h.tarih).lastInsertRowid;
    }
    db.prepare('UPDATE haber SET olay=? WHERE id=?').run(id, h.id);
    degisen.add(Number(id));
  }
  return [...degisen];
}

const olayHaberleri = (db, id) => db.prepare('SELECT * FROM haber WHERE olay=? ORDER BY tarih').all(id).map((h) => {
  const k = kaynakBul.get(h.kaynak) ?? { ad: h.kaynak, grup: h.kaynak, not: 'F', ulke: '?', tur: '?' };
  return { ...h, bilgi: JSON.parse(h.bilgi), k };
});

// Çelişki denetimi kapalı: qwen3:8b gerçek haberlerde işaretlediği olayların hepsinde yanıldı, gemma4 bu işte sınanmadı.
// Açmak için celiskiBul: model.celiskiBul verilir.
export async function degerlendir(db, idler, { celiskiBul = null } = {}) {
  for (const id of idler) {
    const o = db.prepare('SELECT * FROM olay WHERE id=?').get(id);
    const hs = olayHaberleri(db, id);
    let celiski = o.celiski;
    if (celiskiBul && hs.length >= 2 && hs.length !== o.celiski_adet) {
      try {
        const c = await celiskiBul(hs.slice(0, 8).map((h) => `- ${h.k.ad}: ${h.bilgi.ozet}`));
        celiski = ['yalanlama', 'fail'].includes(c.tur) && c.aciklama ? String(c.aciklama).slice(0, 300) : null;
        db.prepare('UPDATE olay SET celiski=?, celiski_adet=? WHERE id=?').run(celiski, hs.length, id);
      } catch (e) { console.error(`Çelişki kontrolü yapılamadı (olay ${id}): ${e.message}`); }
    }
    const p = puanla(hs.map((h) => ({ grup: h.k.grup, not: h.k.not, ulke: h.k.ulke, tur: h.k.tur, alinti: h.alinti, kesinlik: h.bilgi.kesinlik })), { celiski: !!celiski, taraflar: JSON.parse(o.ulkeler) });
    // Olayı Türkçe yazan bir kaynak varsa makine çevirisi yerine onun başlığı gösterilir.
    const ozet = hs.some((h) => h.bilgi.ozet === o.ozet && h.bilgi.ceviri) ? hs.find((h) => h.k.dil === 'tr')?.bilgi.ozet ?? o.ozet : o.ozet;
    db.prepare('UPDATE olay SET puan=?, puanlama=?, ozet=? WHERE id=?').run(p.puan, JSON.stringify(p), ozet, id);
  }
}

export const yerelGun = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Model uzun yazarsa ilk üç cümle alınır.
export const kisalt = (s, n = 3) => String(s ?? '').split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u).map((x) => x.trim()).filter(Boolean).slice(0, n).map((x) => (/[.!?]$/.test(x) ? x : `${x}.`)).join(' ');

export async function gunluk(db, { ozetle = model.konuOzeti } = {}) {
  // Yalnızca en az 35 puanlı (bilgi notu 3 ve üstü) olaylar özete girer. Her konu ayrı özetlenir, bir olay tek konuda kullanılır.
  const olaylar = db.prepare('SELECT * FROM olay WHERE son >= ? AND puan >= 35 ORDER BY puan DESC, son DESC').all(new Date(Date.now() - 24 * SAAT).toISOString()).map((o) => ({ ...o, ulkeler: JSON.parse(o.ulkeler) }));
  // Çevirisi reddedilmiş, yani İngilizce başlıkla duran olay Türkçe özete girmez.
  const cevrilmemis = (o) => db.prepare('SELECT kaynak FROM haber WHERE olay=? AND baslik=?').all(o.id, o.ozet).some((h) => kaynakBul.get(h.kaynak)?.dil !== 'tr');
  const kullanilan = new Set();
  const konular = dosyalar.map((d) => {
    const l = olaylar.filter((o) => !kullanilan.has(o.id) && o.tur !== 'diger' && ilgiliMi(d, o) && !cevrilmemis(o)).slice(0, 6);
    l.forEach((o) => kullanilan.add(o.id));
    return { d, l };
  }).filter((x) => x.l.length).sort((x, y) => y.l.reduce((t, o) => t + o.puan, 0) - x.l.reduce((t, o) => t + o.puan, 0)).slice(0, 5);
  const maddeler = [];
  for (const { d, l } of konular) {
    const satirlar = l.map((o) => `- ${o.ozet}`);
    const metin = adDuzelt(kisalt(await ozetle(d.ad, satirlar)).slice(0, 500));
    // Kaynakta olmayan sayı ya da bozuk karakter varsa model metni yerine en güçlü olayın başlığı yazılır.
    maddeler.push({ baslik: d.ad, metin: metin && latinMi(metin) && sayilarTutuyorMu(metin, satirlar.join(' ')) ? metin : l[0].ozet, olaylar: l.map((o) => o.id) });
  }
  if (!maddeler.length) return null;
  db.prepare('INSERT OR REPLACE INTO gunluk VALUES (?,?,?)').run(yerelGun(), simdi(), JSON.stringify(maddeler));
  return maddeler;
}

export async function calistir(db, { azami = 300, bildir = () => {} } = {}) {
  bildir('Kaynaklar taranıyor');
  const t = await topla(db);
  if (!(await model.modelHazirMi())) { bildir('Model hazır değil'); return { ...t, model: false }; }
  const islenen = await ayikla(db, { azami, ilerleme: (n, m) => bildir(`Haberler okunuyor: ${n}/${m}`) });
  bildir('Aynı olaylar eşleştiriliyor');
  const degisen = await eslestir(db);
  bildir('Puanlar hesaplanıyor');
  await degerlendir(db, degisen);
  if (degisen.length) { bildir('Günlük değerlendirme yazılıyor'); await gunluk(db).catch((e) => console.error(`Günlük özet yazılamadı: ${e.message}`)); }
  return { ...t, model: true, islenen, degisen: degisen.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = dbAc();
  console.log(await calistir(db, { azami: Number(process.argv[2]) || 150, bildir: (s) => console.log(s) }));
  db.close();
}
