// Yerel web sunucusu. Normalde yalnızca bu bilgisayardan erişilir (127.0.0.1).
// "node server.mjs --ag" ile aynı Wi-Fi'deki telefondan da erişilir; bunun için erişim kodu gerekir (lib/ag.mjs).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { ekranYazi, ilgiliMi, kucuk } from './lib/sozluk.mjs';
import { dbAc, kaynaklar, kaynakBul, anlasmalar, dosyalar } from './lib/db.mjs';
import { MODEL, modelHazirMi } from './lib/model.mjs';
import { BILGI_ADI } from './lib/puan.mjs';
import { yabanciMi, DIL_ADI } from './lib/diller.mjs';
import { gunluk, yerelGun } from './pipeline.mjs';
import { ajanlar, ajanCalistir, ajanVerisi, siradakiler } from './ajan.mjs';
import { gunlukSenaryolar, aralik, egilim, yonGuncelle, yerelMi, ESIK } from './senaryo.mjs';
import { sosyalGuncelle, sosyalVerisi } from './sosyal.mjs';
import { kayitGuncelle, siberVerisi, kayitVerisi } from './kayit.mjs';
import { haritaVerisi, yerBul } from './lib/harita.mjs';
import { arzVerisi } from './lib/secenek.mjs';
import { tahminKaydet, karneVerisi, sonucYaz } from './lib/karne.mjs';
import { siber } from './kayit.mjs';
import { ucdpVerisi } from './ucdp.mjs';
import { siyasetVerisi, siyasetTahminleri, siyasetHaberleri } from './siyaset.mjs';
import { agKapisi, yerelAdresler, buBilgisayarMi, girisSayfasi } from './lib/ag.mjs';

const PORT = Number(process.env.PORT) || 4173;
const AG = process.argv.includes('--ag') || process.env.AG === '1';
const kapi = AG ? agKapisi() : null;
const AG_ADRES = AG ? yerelAdresler().map((ip) => `http://${ip}:${PORT}`) : [];
const ARALIK = 30 * 60_000;
const SAAT = 3600_000;
const db = dbAc();
const durum = { calisiyor: false, mesaj: 'Hazır', son: null, hata: null, model: MODEL, modelHazir: null, ajan: null };
let genelSon = 0;

// Dakikada bir çağrılır: zamanı gelen ülke ajanları sırayla çalışır. Ortak işler (günlük özet, senaryo eğilimi, kurum hesapları, resmî kayıtlar) 30 dakikada birdir.
async function guncelle({ hepsi = false } = {}) {
  if (durum.calisiyor) return;
  // Otomatik turda ajanlar dörder dörder çalışır; günün özeti ve senaryo yüzdeleri on dört ajanın bitmesini beklemez.
  const sira = hepsi ? ajanlar : siradakiler(db).slice(0, 4), genel = hepsi || Date.now() - genelSon >= ARALIK;
  if (!sira.length && !genel) return;
  durum.calisiyor = true; durum.hata = null;
  try {
    const s = { model: await modelHazirMi() }, bildir = (m) => { durum.mesaj = m; };
    durum.modelHazir = s.model;
    for (const a of sira) {
      durum.ajan = a.id;
      // Bir ajandaki hata diğerlerini durdurmaz; model kapandıysa tur biter.
      try { await ajanCalistir(db, a, { modelVar: s.model, bildir }); } catch (e) { if (e.cause?.code === 'ECONNREFUSED') { durum.modelHazir = false; throw e; } console.error(`${a.ad} ajanı çalışamadı: ${e.message}`); }
    }
    durum.ajan = null;
    if (genel) {
    genelSon = Date.now();
    if (s.model) { bildir('Günlük değerlendirme yazılıyor'); await gunluk(db).catch((e) => console.error(`Günlük özet yazılamadı: ${e.message}`)); }
    // EGILIM=0 ile kapatılır.
    if (s.model && process.env.EGILIM !== '0') await yonGuncelle(db, { bildir: (m) => { durum.mesaj = m; } });
    // Yerel modelin senaryoları zayıf çıktığı için kapalı; YEREL_SENARYO=1 ile açılır.
    if (s.model && process.env.YEREL_SENARYO === '1') await gunlukSenaryolar(db, (m) => { durum.mesaj = m; });
    // Sosyal medyadaki bir hata haber akışını durdurmaz. SOSYAL=0 ile kapatılır.
    if (process.env.SOSYAL !== '0') await sosyalGuncelle(db, { modelVar: s.model, bildir: (m) => { durum.mesaj = m; } }).catch((e) => console.error(`Sosyal medya güncellenemedi: ${e.message}`));
    // KAYIT=0 ile kapatılır.
    if (process.env.KAYIT !== '0') await kayitGuncelle(db, { modelVar: s.model, bildir: (m) => { durum.mesaj = m; } }).catch((e) => console.error(`Siber ve resmî kayıtlar güncellenemedi: ${e.message}`));
    }
    durum.son = new Date().toISOString();
    tahminleriKaydet();
    durum.mesaj = s.model ? 'Hazır' : `Haberler toplandı, ama yerel model (${MODEL}) çalışmıyor. Ollama uygulamasını aç; güncelleme kendiliğinden başlar.`;
  } catch (e) {
    console.error(e); durum.hata = String(e.message).slice(0, 200); durum.mesaj = 'Güncelleme yarıda kaldı';
  } finally { durum.calisiyor = false; durum.ajan = null; }
}

const TUR_ONEM = { saldiri: 30, anlasma: 28, catisma: 25, konuslanma: 25, diplomasi: 14, tatbikat: 14, tedarik: 12, demec: 10, diger: 0 };

function olaylar(saat) {
  const sinir = new Date(Date.now() - saat * SAAT).toISOString();
  const haberler = new Map();
  for (const h of db.prepare('SELECT h.* FROM haber h JOIN olay o ON o.id=h.olay WHERE o.son>=? ORDER BY h.tarih').all(sinir)) {
    const k = kaynakBul.get(h.kaynak);
    const b = JSON.parse(h.bilgi);
    if (!haberler.has(h.olay)) haberler.set(h.olay, []);
    haberler.get(h.olay).push({ giris: h.ozet ?? '', baslik: h.baslik, url: h.url, tarih: h.tarih, alinti: h.alinti, kaynak: k?.ad ?? h.kaynak, dil: k?.dil, ulke: k?.ulke ?? '?', not: k?.not ?? 'F', kesinlik: b.kesinlik, ceviri: b.ceviri, ozet: b.ozet, silahlar: b.silahlar, konusan: b.konusan, soz: b.soz });
  }
  return db.prepare('SELECT o.*, g.karar FROM olay o LEFT JOIN gorus g ON g.olay=o.id WHERE o.son>=? AND o.puan IS NOT NULL').all(sinir).map((o) => {
    const p = JSON.parse(o.puanlama);
    const hs = haberler.get(o.id) ?? [];
    const demec = hs.find((h) => h.konusan && h.soz), ozgun = hs.some((h) => h.baslik === o.ozet && h.dil !== 'tr'), cevrilen = hs.find((h) => h.ozet === o.ozet && h.ceviri);
    return {
      id: o.id, tur: o.tur, ozet: ozgun ? o.ozet : ekranYazi(o.ozet), yer: ekranYazi(o.yer), konum: yerBul(o.yer, hs.map((h) => `${h.baslik} ${h.giris}`)), ulkeler: JSON.parse(o.ulkeler), ilk: o.ilk, son: o.son, celiski: o.celiski, karar: o.karar,
      puan: o.puan, kaynakNotu: p.kaynakNotu, bilgiNotu: p.bilgiNotu, bilgiAdi: BILGI_ADI[p.bilgiNotu], bagimsiz: p.bagimsiz, gerekce: p.gerekce,
      onem: (TUR_ONEM[o.tur] ?? 0) + Math.min(5, p.bagimsiz) * 10 + o.puan * 0.2,
      ceviri: cevrilen?.baslik ?? null, ceviriDil: cevrilen && yabanciMi(cevrilen.dil) ? DIL_ADI[cevrilen.dil] : null, ozgun, silahlar: [...new Set(hs.flatMap((h) => h.silahlar))].slice(0, 6), demec: o.tur === 'demec' && demec ? { kim: demec.konusan, soz: demec.dil === 'en' && !demec.ceviri ? demec.soz : ekranYazi(demec.soz) } : null,
      haberler: hs.map(({ silahlar, konusan, soz, ozet, ceviri, giris, ...h }) => (h.dil === 'tr' ? { ...h, baslik: ekranYazi(h.baslik) } : yabanciMi(h.dil) ? { ...h, baslik: ekranYazi(ozet), ozgunBaslik: h.baslik, dilAd: DIL_ADI[h.dil] } : h)),
    };
  });
}

// Kara ve deniz komşuları.
const KOMSU = new Set(['Yunanistan', 'Bulgaristan', 'Gürcistan', 'Ermenistan', 'Azerbaycan', 'İran', 'Irak', 'Suriye', 'KKTC', 'Kıbrıs (GKRY)', 'Rusya', 'Ukrayna', 'Romanya']);
function kaynakListesi() {
  const sinir = new Date(Date.now() - 7 * 24 * SAAT).toISOString();
  const t = new Map(db.prepare('SELECT * FROM tarama').all().map((x) => [x.kaynak, x]));
  const say = new Map(db.prepare(`SELECT kaynak, COUNT(*) toplam, SUM(h.olay IS NOT NULL) askeri,
      SUM(CASE WHEN json_extract(o.puanlama,'$.bagimsiz')>=2 THEN 1 ELSE 0 END) teyitli
    FROM haber h LEFT JOIN olay o ON o.id=h.olay WHERE h.tarih>=? GROUP BY kaynak`).all(sinir).map((x) => [x.kaynak, x]));
  return kaynaklar.map((k) => ({ ad: k.ad, dil: DIL_ADI[k.dil] ?? k.dil, komsu: KOMSU.has(k.ulke), ulke: k.ulke, tur: k.tur, not: k.not, tarama: t.get(k.id) ?? null, toplam: 0, askeri: 0, teyitli: 0, ...say.get(k.id) }));
}

const kayitBul = new Map(anlasmalar.kayitlar.map((k) => [k.id, k]));
function senaryoListesi(sinir = '9999') {
  const olaySor = db.prepare('SELECT id, ozet, puan, son FROM olay WHERE id=?');
  const haberSor = db.prepare('SELECT url, kaynak FROM haber WHERE olay=? ORDER BY tarih LIMIT 1');
  const kanit = (k) => {
    if (k.kayit) { const x = kayitBul.get(k.kayit); return x && { neden: k.neden, ad: x.ad, durum: x.durum, url: x.kaynak[0][1] }; }
    const o = olaySor.get(k.olay), h = o && haberSor.get(k.olay);
    return h && { neden: k.neden, ad: ekranYazi(o.ozet), puan: o.puan, tarih: o.son, url: h.url, kaynak: kaynakBul.get(h.kaynak)?.ad ?? h.kaynak };
  };
  const yonSor = db.prepare(`SELECT y.secim, y.gerekce, y.model, o.id, o.ozet, o.puan, o.son FROM yon y JOIN olay o ON o.id=y.olay LEFT JOIN gorus g ON g.olay=o.id
    WHERE y.dosya=? AND y.surum=? AND o.puan>=? AND y.zaman<=? AND COALESCE(g.karar,'') NOT IN ('yanlis','eslesme') ORDER BY o.son DESC`);
  const son = db.prepare('SELECT * FROM senaryo s WHERE dosya=? AND zaman=(SELECT MAX(zaman) FROM senaryo WHERE dosya=s.dosya AND yazar=s.yazar) ORDER BY instr(yazar,\':\')>0, zaman DESC');
  return dosyalar.map((d) => ({ id: d.id, ad: d.ad, soru: d.soru, ufuk: d.ufuk, ulkeler: [...new Set(d.ulkeler.flat())], surumler: son.all(d.id).map((s) => {
    const v = JSON.parse(s.icerik), yerel = yerelMi(s.yazar);
    const kararlar = yerel ? [] : yonSor.all(d.id, s.zaman, ESIK, sinir).map((x) => ({ ...x, ozet: ekranYazi(x.ozet) })), guncel = egilim(v.senaryolar, kararlar);
    return { yazar: s.yazar, yerel, zaman: s.zaman, ozet: v.ozet ?? '', yonler: kararlar, senaryolar: v.senaryolar.map((x) => ({ ...x, temel: x.olasilik, olasilik: guncel[x.sablon], aralik: aralik(guncel[x.sablon]), destek: x.destek.map(kanit).filter(Boolean), karsi: x.karsi.map(kanit).filter(Boolean), benzer: x.benzer ? kanit(x.benzer) : null })) };
  }) }));
}

// Tahmin karnesi: Claude'un yazdığı güncel senaryolar ve siber senaryolar kaydedilir. Yerel modelin denemeleri karneye girmez.
function tahminleriKaydet() {
  const l = senaryoListesi().flatMap((d) => { const v = d.surumler.find((x) => !x.yerel); return v ? [{ id: `senaryo:${d.id}:${v.zaman}`, kaynak: 'senaryo', konu: d.id, ad: d.ad, soru: d.soru, verildi: v.zaman, ufuk: d.ufuk, senaryolar: v.senaryolar }] : []; });
  const sv = new Date(`${siber.guncelleme}T12:00:00+03:00`).toISOString();
  for (const k of siber.konular) l.push({ id: `siber:${k.id}:${siber.guncelleme}`, kaynak: 'siber', konu: `siber-${k.id}`, ad: `Siber: ${k.ad}`, soru: k.soru, verildi: sv, ufuk: siber.ufuk, senaryolar: k.senaryolar });
  tahminKaydet(db, [...l, ...siyasetTahminleri()]);
}

// Mavi Vatan sekmesi: elle derlenen başlıklar, konunun senaryoları ve son yedi günün haberleri.
const mavi = JSON.parse(readFileSync(new URL('data/mavivatan.json', import.meta.url), 'utf8'));
const maviDosya = dosyalar.find((d) => d.id === 'doguakdeniz');
// Ülke eşleşmesi tek başına yetmez: türü belirsiz haber ancak denizle ilgili bir söz geçiyorsa alınır.
const DENIZ_IZI = /mavi vatan|kıta sahanlığı|münhasır ekonomik|deniz yetki|navtex|deniz park|kablo|sondaj|araştırma gemisi|fırkateyn|donanma|ege|doğu akdeniz|girit|libya/;
const maviMi = (o) => ilgiliMi(maviDosya, o) && (o.tur !== 'diger' || DENIZ_IZI.test(kucuk(`${o.ozet} ${o.yer ?? ''}`)));
function maviVerisi() {
  const haberler = olaylar(7 * 24).filter((o) => o.puan >= 35 && o.karar !== 'yanlis' && maviMi(o)).sort((a, b) => b.son.localeCompare(a.son)).slice(0, 30)
    .map((o) => ({ id: o.id, tur: o.tur, ozet: o.ozet, puan: o.puan, son: o.son, bagimsiz: o.bagimsiz, kaynak: o.haberler[0]?.kaynak, url: o.haberler[0]?.url }));
  return { ...mavi, basliklar: mavi.basliklar.map((b) => ({ ...b, kayitAd: kayitBul.get(b.kayit)?.ad })), haberler };
}

// Dünden bu yana ne değişti? Son 24 saatin yenilikleri, sekmelere göre.
const sayiYaz = (x, k = 0) => x.toLocaleString('tr-TR', { maximumFractionDigits: k });
function degisim() {
  const sinir = new Date(Date.now() - 24 * SAAT).toISOString(), l = [];
  const simdiL = senaryoListesi(), onceL = senaryoListesi(sinir);
  const enOlasi = (v) => v.senaryolar.reduce((a, s) => (s.olasilik > a.olasilik ? s : a));
  const yuzde = [], yeniYazilan = [], oncekiVar = db.prepare("SELECT 1 FROM senaryo WHERE dosya=? AND instr(yazar,':')=0 AND zaman<=?");
  for (const d of simdiL) {
    const v = d.surumler.find((x) => !x.yerel), o = onceL.find((x) => x.id === d.id)?.surumler.find((x) => !x.yerel && x.zaman === v?.zaman);
    if (!v) continue;
    if (v.zaman > sinir || !o) { yeniYazilan.push({ d, v, eski: Boolean(oncekiVar.get(d.id, sinir)) }); continue; }
    if (enOlasi(v).sablon !== enOlasi(o).sablon) { yuzde.push({ metin: `${d.ad}: en olası gidişat değişti. Artık "${enOlasi(v).baslik}" (%${enOlasi(v).olasilik}).`, konu: d.id }); continue; }
    const f = v.senaryolar.map((s) => ({ s, f: s.olasilik - (o.senaryolar.find((x) => x.sablon === s.sablon)?.olasilik ?? s.olasilik) })).sort((a, b) => Math.abs(b.f) - Math.abs(a.f))[0];
    if (f && Math.abs(f.f) >= 3) yuzde.push({ metin: `${d.ad}: "${f.s.baslik}" olasılığı ${Math.abs(f.f)} puan ${f.f > 0 ? 'arttı' : 'azaldı'}, %${f.s.olasilik - f.f} yerine %${f.s.olasilik}.`, konu: d.id });
  }
  // Çok sayıda konu birlikte yazıldıysa tek satırda söylenir; tek tek karşılaştırma ertesi gün başlar.
  if (yeniYazilan.length > 3) yuzde.unshift({ metin: `${yeniYazilan.length} konunun tahmini son 24 saatte yazıldı. Yüzde karşılaştırması bu konular için yarından itibaren yapılır.` });
  else for (const { d, v, eski } of yeniYazilan) yuzde.unshift({ metin: `${d.ad}: ${eski ? 'senaryolar yeniden yazıldı' : 'ilk tahmin yazıldı'}. En olası gidişat: ${enOlasi(v).baslik} (%${enOlasi(v).olasilik}).`, konu: d.id });
  if (yuzde.length) l.push({ bolum: 'Senaryo yüzdeleri', sekme: 'senaryolar', ogeler: yuzde });
  const yeni = db.prepare("SELECT id, ozet, puan, ulkeler, yer FROM olay WHERE ilk>=? AND puan>=60 AND tur<>'diger' ORDER BY puan DESC").all(sinir);
  if (yeni.length) l.push({ bolum: 'Haberler', sekme: 'bugun', metin: `Güven puanı 60 ve üstü ${yeni.length} yeni olay var.`, ogeler: yeni.slice(0, 3).map((o) => ({ metin: ekranYazi(o.ozet), olay: o.id, puan: o.puan })) });
  const mv = db.prepare("SELECT id, ozet, puan, ulkeler, yer, tur FROM olay WHERE ilk>=? AND puan>=45 ORDER BY puan DESC").all(sinir).map((o) => ({ ...o, ulkeler: JSON.parse(o.ulkeler) })).filter(maviMi);
  if (mv.length) l.push({ bolum: 'Mavi Vatan', sekme: 'mavivatan', metin: `Mavi Vatan ile ilgili ${mv.length} yeni olay var.`, ogeler: mv.slice(0, 3).map((o) => ({ metin: ekranYazi(o.ozet), olay: o.id, puan: o.puan })) });
  // Komşu siyaseti: önümüzdeki yedi günün tarihleri ve son günde okunan en önemli haberler.
  const sv = siyasetVerisi(db), yakin = sv.takvim.filter((t) => t.kesin && t.tarih.length === 10 && t.kalan >= 0 && t.kalan <= 7), sh = siyasetHaberleri(db, 1).filter((h) => h.okundu >= sinir).sort((a, b) => b.kaynaklar.length - a.kaynaklar.length || b.onem - a.onem);
  const ulkeAd = new Map(sv.ulkeler.map((u) => [u.id, u.ad])), herUlkeden = sh.filter((h, i) => sh.findIndex((x) => x.ulke === h.ulke) === i).slice(0, 3);
  if (sh.length || yakin.length) l.push({ bolum: 'Komşu siyaseti', sekme: 'siyaset', metin: [sh.length && `Komşu ülkelerin basınından ${sh.length} yeni siyaset haberi okundu.`, yakin.length && `Önümüzdeki yedi günde ${yakin.length} siyasi tarih var.`].filter(Boolean).join(' '),
    ogeler: [...yakin.slice(0, 2).map((t) => ({ metin: `${t.ulkeAd ? `${t.ulkeAd}, ` : ''}${t.kalan > 1 ? `${t.kalan} gün sonra` : t.kalan ? 'yarın' : 'bugün'}: ${t.metin}`, url: t.kaynak.url })), ...herUlkeden.map((h) => ({ metin: `${ulkeAd.get(h.ulke)}: ${h.ozet}`, url: h.kaynaklar[0].url }))] });
  const kayit = (bolum, ek = '') => db.prepare(`SELECT * FROM kayit WHERE bolum=? AND durum='islendi' AND eklendi>=? ${ek} ORDER BY tarih DESC`).all(bolum, sinir).map((x) => ({ ...x, b: JSON.parse(x.bilgi ?? '{}') }));
  const sb = kayit('siber').filter((x) => ['saldiri', 'casusluk'].includes(x.b.tur) && x.b.ozet), sgb = kayit('sgb').filter((x) => x.b.onemli), ac = kayit('acik');
  const siberO = [...sb.slice(0, 3).map((x) => ({ metin: ekranYazi(x.b.ozet), url: x.url })), ...sgb.slice(0, 2).map((x) => ({ metin: `Siber Güvenlik Başkanlığı: ${ekranYazi(x.baslik)}`, url: x.url }))];
  const siberM = [sb.length && `${sb.length} yeni saldırı veya casusluk haberi`, sgb.length && `${sgb.length} yeni resmî siber uyarı`, ac.length && `saldırılarda kullanılan ${ac.length} yeni açık`].filter(Boolean);
  if (siberM.length) l.push({ bolum: 'Siber', sekme: 'siber', metin: `${siberM.join(', ')}.`.replace(/^./, (c) => c.toLocaleUpperCase('tr')), ogeler: siberO });
  const ku = kayit('kurum').filter((x) => x.b.ozet), ya = kayit('yaptirim'), si = kayit('silah'), de = kayit('deniz'), ga = kayit('gazete');
  const resmiO = [...ku.slice(0, 2).map((x) => ({ metin: ekranYazi(x.b.ozet), url: x.url })), ...si.slice(0, 2).map((x) => ({ metin: `ABD silah satışı bildirimi: ${x.b.ulke}, ${x.b.urunTr || x.b.urun}${x.b.tutar ? `, en fazla ${x.b.tutar}` : ''}`, url: x.url })),
    ...de.slice(0, 2).map((x) => ({ metin: `Deniz uyarısı: ${(x.b.bolge ?? []).join(', ')}. ${x.b.tehdit ?? x.baslik}`, url: x.url })), ...ga.slice(0, 2).map((x) => ({ metin: `Resmî Gazete: ${ekranYazi(x.baslik)}`, url: x.url }))];
  const resmiM = [ku.length && `${ku.length} BM veya Atom Enerjisi Ajansı açıklaması`, ya.length && `${ya.length} yaptırım kararı`, si.length && `${si.length} silah satışı bildirimi`, de.length && `${de.length} deniz güvenliği uyarısı`, ga.length && `${ga.length} Resmî Gazete başlığı`].filter(Boolean);
  if (resmiM.length) l.push({ bolum: 'Resmî kayıtlar', sekme: 'kayitlar', metin: `Yeni: ${resmiM.join(', ')}.`, ogeler: resmiO });
  const u = ucdpVerisi(db);
  if (u && u.eklendi >= sinir) {
    const once2 = u.aylar.at(-2), top = (ay) => u.ulkeler.reduce((t, x) => { const a = x.aylar.find((z) => z.ay === ay); return t + (a ? a.kesin + a.denet : 0); }, 0), ay = (a) => new Date(`${a}-15`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
    l.push({ bolum: 'Çatışma verileri', sekme: 'kayitlar', metin: `UCDP'nin ${ay(u.son)} verisi eklendi. Bölgede ${sayiYaz(top(u.son))} can kaybı kaydedildi${once2 ? `, önceki ay ${sayiYaz(top(once2))}` : ''}.` });
  }
  const p = db.prepare('SELECT * FROM petrol ORDER BY gun DESC LIMIT 2').all();
  if (p.length === 2 && p[0].gun >= sinir.slice(0, 10) && Math.abs(p[0].fiyat / p[1].fiyat - 1) >= 0.03) {
    const f = (p[0].fiyat / p[1].fiyat - 1) * 100;
    l.push({ bolum: 'Petrol', sekme: 'kayitlar', metin: `Brent bir günde %${sayiYaz(Math.abs(f))} ${f > 0 ? 'yükseldi' : 'düştü'}: ${sayiYaz(p[0].fiyat, 2)} dolar.` });
  }
  const k = karneVerisi(db).ozet;
  if (k.bekleyen) l.push({ bolum: 'Tahmin karnesi', sekme: 'karne', metin: `${k.bekleyen} tahminin süresi doldu. Neyin gerçekleştiğini işaretle.` });
  return { sinir, maddeler: l };
}

const DOSYA = { '/': ['index.html', 'text/html'], '/uygulama.js': ['uygulama.js', 'text/javascript'], '/stil.css': ['stil.css', 'text/css'], '/harita.js': ['harita.js', 'text/javascript'], '/altlik.json': ['altlik.json', 'application/json'] };
const IZINLI = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, ...AG_ADRES.map((a) => a.slice(7))]);

async function govde(istek) {
  let s = '';
  for await (const p of istek) { s += p; if (s.length > 10_000) throw new Error('İstek çok büyük'); }
  return JSON.parse(s || '{}');
}

const sunucu = createServer(async (istek, yanit) => {
  const json = (kod, v) => { yanit.writeHead(kod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); yanit.end(JSON.stringify(v)); };
  try {
    // Başka sitelerin tarayıcı üzerinden bu sunucuya istek göndermesini engeller.
    if (!IZINLI.has(istek.headers.host)) return json(403, { hata: 'İzin yok' });
    const url = new URL(istek.url, `http://${istek.headers.host}`);
    if (kapi) {
      const k = kapi.denetle(istek, url);
      if (k.yonlendir) { yanit.writeHead(303, { location: k.yonlendir, 'set-cookie': k.cerez, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); return yanit.end(); }
      if (k.red) {
        if (url.pathname.startsWith('/api/')) return json(k.red, { hata: k.mesaj });
        yanit.writeHead(k.red, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" });
        return yanit.end(girisSayfasi(k.mesaj));
      }
    }
    if (istek.method === 'POST') {
      if (istek.headers.origin !== `http://${istek.headers.host}` || !istek.headers['content-type']?.startsWith('application/json')) return json(403, { hata: 'İzin yok' });
      if (url.pathname === '/api/topla') { guncelle({ hepsi: true }); return json(202, { durum }); }
      if (url.pathname === '/api/karne') {
        const { id, sonuc, not } = await govde(istek);
        if (typeof id !== 'string' || !(sonuc === null || typeof sonuc === 'string')) return json(400, { hata: 'Geçersiz istek' });
        return sonucYaz(db, id, sonuc, not) ? json(200, { tamam: true }) : json(400, { hata: 'Geçersiz istek' });
      }
      if (url.pathname === '/api/gorus') {
        const { olay, karar } = await govde(istek);
        if (!Number.isInteger(olay) || !['dogru', 'yanlis', 'eslesme', null].includes(karar)) return json(400, { hata: 'Geçersiz istek' });
        if (karar) db.prepare('INSERT OR REPLACE INTO gorus VALUES (?,?,?)').run(olay, karar, new Date().toISOString());
        else db.prepare('DELETE FROM gorus WHERE olay=?').run(olay);
        return json(200, { tamam: true });
      }
      return json(404, { hata: 'Bulunamadı' });
    }
    if (url.pathname === '/api/durum') return json(200, durum);
    // Telefon adresi ve erişim kodu yalnızca bu bilgisayardaki sayfaya verilir.
    if (url.pathname === '/api/ag') return buBilgisayarMi(istek.socket.remoteAddress) ? json(200, { acik: AG, adresler: AG_ADRES, kod: kapi?.kod ?? null }) : json(404, { hata: 'Bulunamadı' });
    if (url.pathname === '/api/bugun') {
      const saat = url.searchParams.get('saat') === '48' ? 48 : 24;
      const g = db.prepare('SELECT * FROM gunluk WHERE gun=?').get(yerelGun());
      const bekleyen = db.prepare("SELECT COUNT(*) n FROM haber WHERE durum='bekliyor'").get().n;
      return json(200, { durum, bekleyen, gunluk: g ? { zaman: g.zaman, maddeler: JSON.parse(g.icerik).map((x) => ({ ...x, metin: ekranYazi(x.metin) })) } : null, olaylar: olaylar(saat) });
    }
    if (url.pathname === '/api/kaynaklar') return json(200, kaynakListesi());
    if (url.pathname === '/api/ajanlar') return json(200, ajanVerisi(db, olaylar(24), sosyalVerisi(db).gazeteciler, durum.ajan));
    if (url.pathname === '/api/anlasmalar') return json(200, anlasmalar);
    if (url.pathname === '/api/harita') return json(200, haritaVerisi);
    if (url.pathname === '/api/sosyal') return json(200, sosyalVerisi(db));
    if (url.pathname === '/api/siber') return json(200, siberVerisi(db));
    if (url.pathname === '/api/kayitlar') return json(200, kayitVerisi(db));
    if (url.pathname === '/api/arz') return json(200, arzVerisi);
    if (url.pathname === '/api/senaryolar') return json(200, senaryoListesi());
    if (url.pathname === '/api/siyaset') return json(200, siyasetVerisi(db));
    if (url.pathname === '/api/mavivatan') return json(200, maviVerisi());
    if (url.pathname === '/api/karne') { tahminleriKaydet(); return json(200, karneVerisi(db)); }
    if (url.pathname === '/api/degisim') { tahminleriKaydet(); return json(200, degisim()); }
    const d = DOSYA[url.pathname];
    if (!d) return json(404, { hata: 'Bulunamadı' });
    yanit.writeHead(200, { 'content-type': `${d[1]}; charset=utf-8`, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src data:; frame-src https://t.me; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" });
    yanit.end(await readFile(new URL(`public/${d[0]}`, import.meta.url)));
  } catch (e) { console.error(e); if (!yanit.headersSent) json(500, { hata: 'Sunucu hatası' }); else yanit.end(); }
});

sunucu.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Uygulama zaten açık: http://localhost:${PORT}` : e); process.exit(1); });
sunucu.listen(PORT, AG ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`Uygulama hazır: http://localhost:${PORT}`);
  if (AG) console.log(AG_ADRES.length ? `Ağ modu açık. Telefondan: ${AG_ADRES.join(' veya ')}  Erişim kodu: ${kapi.kod}` : 'Ağ modu açık, ama bu bilgisayar bir yerel ağa bağlı görünmüyor.');
  tahminleriKaydet();
  if (process.env.OTOMATIK !== '0') {
    guncelle(); setInterval(guncelle, 60_000);
    // Ollama siteden sonra açılırsa 30 dakika beklenmez; model görülür görülmez güncelleme başlar.
    setInterval(async () => { if (!durum.calisiyor && durum.modelHazir === false && await modelHazirMi()) guncelle({ hepsi: true }); }, 10_000);
  }
});
