// Sosyal medya akışı: topla -> oku (model) -> haberlerle eşleştir (kod + model) -> söylemi karşılaştır (model)
// Yalnızca data/sosyal.json içindeki kurum hesapları, tanınmış gazetecilerin mesleki hesapları ve konu etiketleri okunur.
// Kişisel asker hesabı aranmaz, birlik yeri çıkarılmaz. Gazetecileri ülke ajanları tarar (ajan.mjs).
// Buradaki hiçbir bilgi güven puanına veya senaryo yüzdelerine girmez.
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { dbAc, dosyalar, kaynakBul } from './lib/db.mjs';
import { rssOku, akisMetni, duzMetin, guvenliUrl } from './lib/rss.mjs';
import { yabanciAskeriMi } from './lib/diller.mjs';
import { ekranYazi, askeriMi, ulkeleriBul, adDuzelt, latinMi, sayilarTutuyorMu, adlarTutuyorMu, ilgiliMi, jaccard, kelimeler } from './lib/sozluk.mjs';
import { benzerlik } from './pipeline.mjs';
import * as model from './lib/model.mjs';

export const { hesaplar, konular, telegram } = JSON.parse(readFileSync(new URL('./data/sosyal.json', import.meta.url), 'utf8'));
export const hesapBul = new Map(hesaplar.map((h) => [h.id, h]));
const SAAT = 3600_000, GUN = 24 * SAAT;
export const PENCERE = 72 * SAAT; // Sayfada son üç gün gösterilir.
const SAKLA = 7 * GUN; // İletiler bir hafta sonra silinir.
const AZ_PAYLASIM = 3; // Etiket iletisi en az bu kadar paylaşıldıysa "yayılan iddia" adayıdır.
const DOGRULANDI = 55; // Bu puandaki olay, iddiayı doğrulanmış sayar.
const simdi = () => new Date().toISOString();
const once = (ms) => new Date(Date.now() - ms).toISOString();
const m = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');

const getir = async (url) => {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; OSINT-student-reader/0.1)' }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
};

// YouTube'un her kanal için yayımladığı RSS akışı okunur; video indirilmez.
export async function youtubeOku(h) {
  const xml = await (await getir(`https://www.youtube.com/feeds/videos.xml?channel_id=${h.adres}`)).text();
  const aciklama = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((x) => duzMetin(x[1].match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? ''));
  return rssOku(xml).map((x, i) => ({ url: x.url, metin: `${x.baslik}. ${(aciklama[i] ?? '').slice(0, 300)}`, tarih: x.tarih, paylasim: 0 }));
}
export function blueskyCoz(j, adres) {
  // Başkasının iletisini paylaşması kurumun kendi sözü değildir, alınmaz.
  return (j.feed ?? []).filter((x) => !x.reason && x.post?.author?.handle === adres).map(({ post }) => ({
    url: guvenliUrl(`https://bsky.app/profile/${adres}/post/${post.uri.split('/').pop()}`), metin: duzMetin(post.record?.text ?? ''), tarih: post.record?.createdAt, paylasim: post.repostCount ?? 0,
  }));
}
const blueskyOku = async (h) => blueskyCoz(await (await getir(`https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(h.adres)}&limit=30&filter=posts_no_replies`)).json(), h.adres);
// Yazanın adı alınmaz; bağlantı da bu yüzden kullanıcı adıyla değil ileti numarasıyla kurulur.
const KONUM = /\d{1,3}[.,]\d{3,}\s*°?\s*[NSEW]?\s*[,/ ]\s*-?\d{1,3}[.,]\d{3,}|\d{1,3}°\s*\d{1,2}['′]/;
// Birliklerin yerini anlık bildiren ihbar akışları hiç kaydedilmez.
const IHBAR = /\b(raids?|airstrikes?|operations?|movements?|arrests?|clash\w*|convoys?|troops?|drones?|checkpoints?)\b[^.\n]{0,30}\bdetected\b|\bongoing (IDF )?raids?\b|\breinforcements during\b/i;
export const mastodonCoz = (j) => (Array.isArray(j) ? j : []).filter((x) => x.visibility === 'public' && !x.sensitive && x.reblogs_count >= AZ_PAYLASIM)
  .map((x) => ({ url: /^\d+$/.test(x.id) ? `https://mastodon.social/statuses/${x.id}` : null, metin: duzMetin(x.content).replace(/@[\w.-]+(@[\w.-]+)?/g, '').replace(/#(\w+)/g, '$1').replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim(), tarih: x.created_at, paylasim: x.reblogs_count })).filter((x) => !IHBAR.test(x.metin) && !KONUM.test(x.metin));

// Kurumun kendi sitesindeki haber akışı. Bazı siteler bağlantıda iç sunucusunun adını bırakıyor; adres akışın geldiği siteye çevrilir.
export function siteCoz(xml, adres) {
  const { host: ev, protocol } = new URL(adres), kok = (h) => h.split('.').slice(-3).join('.').replace(/^www\./, '');
  return rssOku(xml).slice(0, 12).map((x) => { const u = new URL(x.url); u.protocol = protocol; if (kok(u.host) !== kok(ev)) u.host = ev; return { url: u.href, metin: `${x.baslik}. ${x.ozet.slice(0, 400)}`, tarih: x.tarih, paylasim: 0 }; });
}
const siteOku = async (h) => siteCoz(await akisMetni(await getir(h.adres)), h.adres);

// X yalnızca ücretli resmî arayüzünden okunur. Anahtar x-anahtar.txt dosyasındadır; dosya yoksa X'e hiç bağlanılmaz.
// Yalnızca listedeki kurum hesapları okunur: X'in koşulları gözetim ve kullanıcı izlemeyi yasaklar, bu yüzden arama yapılmaz.
const X_DOSYA = new URL('./x-anahtar.txt', import.meta.url);
export const X_SINIR = 100; // Bir günde en çok okunacak ileti. İleti başı 0,005 dolar: en çok 0,50 dolar.
const X_ARA = 6 * SAAT;
export const xAnahtar = () => { const s = existsSync(X_DOSYA) ? readFileSync(X_DOSYA, 'utf8').replace(/^\uFEFF/, '').trim() : ''; return /^[\w%.~+/=-]{30,}$/.test(s) ? s : null; };
export const xCoz = (j, ad) => (j.data ?? []).filter((x) => /^\d+$/.test(x.id)).map((x) => ({ url: `https://x.com/${ad}/status/${x.id}`, metin: duzMetin(x.note_post?.text ?? x.text ?? '').replace(/https?:\S+/g, '').trim(), tarih: x.created_at, paylasim: x.public_metrics?.repost_count ?? 0 }));
export async function xTopla(db, { anahtar, yaz, dene, cek = fetch }) {
  const l = hesaplar.filter((h) => h.platform === 'x'), gun = simdi().slice(0, 10);
  const okunan = () => db.prepare('SELECT okunan FROM xsayac WHERE gun=?').get(gun)?.okunan ?? 0;
  const sor = async (yol) => {
    const r = await cek(`https://api.x.com/2/${yol}`, { headers: { authorization: `Bearer ${anahtar}` }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error({ 401: 'X anahtarı geçersiz', 402: 'X hesabında bakiye yok', 403: 'X bu isteğe izin vermedi', 429: 'X istek sınırı doldu' }[r.status] ?? `HTTP ${r.status}`);
    return r.json();
  };
  const bul = db.prepare('SELECT * FROM xhesap WHERE ad=?');
  const eksik = l.filter((h) => !bul.get(h.adres));
  if (eksik.length) {
    let j;
    try { j = await sor(`users/by?usernames=${eksik.map((h) => h.adres).join(',')}`); } catch (e) { for (const h of eksik) await dene(h.id, async () => { throw e; }); return; }
    // Bulunamayan hesap için de satır yazılır ki her turda yeniden ücret ödenmesin.
    for (const h of eksik) db.prepare('INSERT INTO xhesap (ad,id) VALUES (?,?)').run(h.adres, (j.data ?? []).find((u) => u.username.toLowerCase() === h.adres.toLowerCase())?.id ?? '');
  }
  for (const h of l) {
    const k = bul.get(h.adres);
    if (k.bakildi > once(X_ARA) || X_SINIR - okunan() < 5) continue;
    await dene(h.id, async () => {
      if (!k.id) throw new Error('Hesap X\'te bulunamadı');
      // Yalnızca son bakıştan sonraki iletiler istenir; aynı iletiye iki kez ücret ödenmez.
      const bas = [k.bakildi, once(PENCERE)].filter(Boolean).sort().at(-1).replace(/\.\d+Z$/, 'Z'), bakis = simdi();
      const j = await sor(`users/${k.id}/tweets?max_results=5&exclude=replies,retweets&post.fields=created_at,public_metrics,note_post&start_time=${bas}`);
      db.prepare('INSERT INTO xsayac VALUES (?,?) ON CONFLICT(gun) DO UPDATE SET okunan=okunan+excluded.okunan').run(gun, j.data?.length ?? 0);
      db.prepare('UPDATE xhesap SET bakildi=? WHERE ad=?').run(bakis, h.adres);
      return yaz(h.id, xCoz(j, h.adres), () => true);
    });
  }
}

// liste verilirse yalnızca o hesaplar okunur (ülke ajanı); verilmezse kurumlar, uzmanlar ve konu etiketleri okunur.
export async function topla(db, { liste: okunacak = null } = {}) {
  const ekle = db.prepare('INSERT INTO ileti (hesap,url,metin,tarih,paylasim,durum) VALUES (?,?,?,?,?,?) ON CONFLICT(url) DO UPDATE SET paylasim=max(paylasim,excluded.paylasim)');
  const tarama = db.prepare('INSERT OR REPLACE INTO tarama VALUES (?,?,?,?,?)');
  db.prepare('DELETE FROM ileti WHERE tarih<?').run(once(SAKLA));
  // X iletileri üç günden uzun tutulmaz.
  db.prepare("DELETE FROM ileti WHERE hesap LIKE 'x-%' AND tarih<?").run(once(PENCERE));
  const dene = async (id, is) => { try { tarama.run(`s:${id}`, simdi(), 'tamam', await is(), null); } catch (e) { tarama.run(`s:${id}`, simdi(), 'hata', 0, String(e.cause?.code || e.message).slice(0, 200)); } };
  const yaz = (hesap, liste, suz) => {
    let n = 0;
    for (const x of liste) {
      const t = Date.parse(x.tarih);
      if (!x.url || !x.metin || !(t > Date.now() - PENCERE)) continue;
      // Elenen kullanıcı iletisinin metni tutulmaz; satır yalnızca aynı ileti yeniden okunmasın diye kalır.
      const uygun = suz(x.metin);
      ekle.run(hesap, x.url, uygun || (hesap !== 'mastodon' && hesapBul.get(hesap)?.tur !== 'gazeteci') ? x.metin.slice(0, 900) : '', new Date(Math.min(t, Date.now())).toISOString(), x.paylasim, uygun ? 'bekliyor' : 'elendi'); n++;
    }
    return n;
  };
  const bolgesel = (s) => askeriMi(s) && ulkeleriBul(s).length > 0;
  // Gazeteci kendi dilinde yazar; konum bildiren veya anlık birlik hareketi veren ileti alınmaz.
  const gazeteciSuz = (s) => (bolgesel(s) || (yabanciAskeriMi(s) && ulkeleriBul(s, true).length > 0)) && !KONUM.test(s) && !IHBAR.test(s);
  const etiketler = okunacak ? [] : [...new Set(Object.values(konular).flatMap((k) => k.etiketler))];
  const gunYaz = db.prepare('INSERT OR REPLACE INTO gundem VALUES (?,?,?,?)');
  const isler = [
    ...(okunacak ?? hesaplar.filter((h) => h.tur !== 'gazeteci')).filter((h) => h.platform !== 'x').map((h) => () => dene(h.id, async () => yaz(h.id, await { youtube: youtubeOku, bluesky: blueskyOku, site: siteOku }[h.platform](h), h.tur === 'resmi' ? () => true : h.tur === 'gazeteci' ? gazeteciSuz : bolgesel))),
    ...etiketler.map((e) => () => dene(`#${e}`, async () => {
      const t = await (await getir(`https://mastodon.social/api/v1/tags/${encodeURIComponent(e)}`)).json();
      for (const g of t.history ?? []) gunYaz.run(e, new Date(Number(g.day) * 1000).toISOString().slice(0, 10), Number(g.accounts) || 0, Number(g.uses) || 0);
      return yaz('mastodon', mastodonCoz(await (await getir(`https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(e)}?limit=40`)).json()), bolgesel);
    })),
  ];
  // Sunuculara yüklenmemek için aynı anda en çok altı istek yapılır.
  await Promise.all(Array.from({ length: 6 }, async () => { while (isler.length) await isler.shift()(); }));
  const anahtar = okunacak ? null : xAnahtar();
  if (anahtar) await xTopla(db, { anahtar, yaz, dene });
}

const latinHarf = (s) => { const h = s.match(/\p{L}/gu) ?? []; return h.length > 0 && h.filter((x) => /\p{Script=Latin}/u.test(x)).length / h.length > 0.7; };
// Model çıktısı beklenen biçime zorlanır. Kaynakta olmayan sayı veya ülke içeren özet kullanılmaz.
export function iletiTemizle(b, metin) {
  const ozet = adDuzelt(m(b?.ozet, 300));
  const ulkeTutuyor = !latinHarf(metin) || adlarTutuyorMu(ozet, metin);
  // Kayıp haberinde kaybeden taraf açıkça yazılmalıdır; belirsiz cümle ters anlaşılır.
  const kayipAcik = !/\d.*(asker|kişi|personel).*kayb/iu.test(ozet) || /(rus|ukrayna|israil|iran|abd|suudi|husi)\p{L}*(['’]\p{L}+)?( işgal| işgalci)? (ordusunun|ordusu|güçlerinin|kuvvetlerinin|birliklerinin|silahlı kuvvetlerinin)[^,]{0,40}\d[^,]{0,30}(asker|kişi|personel)/iu.test(ozet);
  const gecerli = kayipAcik && ozet.length > 12 && latinMi(ozet) && sayilarTutuyorMu(ozet, metin) && ulkeTutuyor;
  return { ilgili: b?.ilgili === true && b?.birlikYeri !== true && !KONUM.test(metin), konu: konular[b?.konu] ? b.konu : null, tur: ['olay', 'aciklama', 'yorum'].includes(b?.tur) ? b.tur : 'aciklama', ozet: gecerli ? ozet : '' };
}

export async function oku(db, { azami = 120, liste: okunacak = null, ilerleme = () => {}, okuyucu = model.iletiOku } = {}) {
  const secili = okunacak ? new Set(okunacak.map((h) => h.id)) : null;
  const liste = db.prepare("SELECT * FROM ileti WHERE durum='bekliyor' ORDER BY tarih DESC").all().filter((x) => (secili ? secili.has(x.hesap) : hesapBul.get(x.hesap)?.tur !== 'gazeteci')).slice(0, azami);
  const yaz = db.prepare('UPDATE ileti SET durum=?, bilgi=? WHERE id=?');
  for (const [i, x] of liste.entries()) {
    ilerleme(i + 1, liste.length);
    try {
      const b = iletiTemizle(await okuyucu({ hesap: hesapBul.get(x.hesap)?.ad ?? 'belirtilmedi', metin: x.metin, konular: dosyalar }), x.metin);
      const sil = !b.ilgili && (x.hesap === 'mastodon' || hesapBul.get(x.hesap)?.tur === 'gazeteci');
      yaz.run(b.ilgili ? 'islendi' : 'elendi', sil ? null : JSON.stringify(b), x.id);
      if (sil) db.prepare("UPDATE ileti SET metin='' WHERE id=?").run(x.id);
    } catch (e) {
      if (e.cause?.code === 'ECONNREFUSED') throw e;
      yaz.run('hata', null, x.id); console.error(`İleti okunamadı (${x.id}): ${e.message}`);
    }
  }
  return liste.length;
}

// Resmî açıklamalar ve etiket iddiaları haberlerle karşılaştırılır. Uzman ve gazeteci yorumu olay sayılmaz, eşleştirilmez.
// Yalnızca olayın başlığına değil, olaydaki bütün haberlere bakılır; kararı model verir.
const YAKIN = 0.17;
export async function eslestir(db, { ayniMi = model.haberKarsiliyorMu } = {}) {
  const adaylar = db.prepare('SELECT * FROM olay WHERE son>=? AND puan IS NOT NULL').all(once(PENCERE + 12 * SAAT)).map((o) => ({ ...o, ulkeler: JSON.parse(o.ulkeler), satirlar: [o.ozet] }));
  const bul = new Map(adaylar.map((o) => [o.id, o]));
  for (const h of db.prepare('SELECT olay, bilgi FROM haber WHERE olay IS NOT NULL').all()) bul.get(h.olay)?.satirlar.push(JSON.parse(h.bilgi).ozet);
  for (const x of db.prepare("SELECT * FROM ileti WHERE durum='islendi' AND olay IS NULL AND tarih>=?").all(once(PENCERE))) {
    if (['uzman', 'gazeteci'].includes(hesapBul.get(x.hesap)?.tur)) continue;
    const b = JSON.parse(x.bilgi), bakilan = new Set(JSON.parse(x.bakilan ?? '[]'));
    if (!b.ozet) continue;
    const a = { ozet: b.ozet, ulkeler: ulkeleriBul(b.ozet), yer: '', tur: '' }, k = kelimeler(b.ozet);
    const l = adaylar.filter((o) => !bakilan.has(o.id)).map((o) => ({ o, s: Math.max(benzerlik(a, o), ...o.satirlar.map((t) => jaccard(k, kelimeler(t)))) })).filter((y) => y.s >= YAKIN).sort((p, q) => q.s - p.s).slice(0, 4);
    for (const { o } of l) {
      bakilan.add(o.id);
      // Modele iletiye en yakın altı haber verilir.
      const satirlar = [...new Set(o.satirlar.filter(Boolean))].sort((p, q) => jaccard(k, kelimeler(q)) - jaccard(k, kelimeler(p))).slice(0, 6);
      if (await ayniMi(b.ozet, satirlar)) { db.prepare('UPDATE ileti SET olay=? WHERE id=?').run(o.id, x.id); break; }
    }
    if (l.length) db.prepare('UPDATE ileti SET bakilan=? WHERE id=?').run(JSON.stringify([...bakilan]), x.id);
  }
}

const DEVLET = new Set(['devlet ajansı', 'devlet bağlantılı', 'devlet yayıncısı', 'resmî']);
// Bir söz hangi tarafa ait? Önce haberin adını verdiği konuşana, o belirsizse cümlenin öznesine bakılır.
// "İsrail Gazze'yi vurdu: 10 ölü" gibi başlıklar söz değildir; eski yetkililer ve uzmanlar taraf adına konuşmaz.
const UNVAN = "(?:'\\p{L}+|\\p{L}*(?:ordusu|Ordusu|donanması|hükûmeti|Genelkurmayı|Savunma|Dışişleri|İçişleri|Bakanlığı|Bakanı|Başbakanı|Cumhurbaşkanı|Devlet|Başkanı|Devrim|Muhafızları|Koalisyonu|Sözcüsü|sözcüsü|Kuvvetleri|resmî|kaynaklar))";
const TARAFSIZ = /(^|\s)(eski|uzman|uzmanlar|analist|kaynakları|gelecekteki)(\s|$)/iu;
const SOZ = /(belirt|duyur|açıkla|söyle|vurgula|uyar|iddia|eleştir|reddet|bildir|savun(du|uyor)|iste(di|yor)|şart koş|öne sür|ifade et|itiraz|çağrı|kına|suçla|müjdele|beklediklerini)/iu;
const MAKAM = /ordu|bakan|sözcü|muhafız|genelkurmay|başkan|hükûmet|donanma|yetkili|temsilci|milletvekili|büyükelçi|komutan|general|tugay|rejim/iu;
export function tarafBul(taraflar, { ozet, konusan }) {
  const k = konusan ?? '';
  const baslik = taraflar.findIndex((t) => new RegExp(`^(?:${t.kalip})\\p{L}*(?: ${UNVAN})*:`, 'u').test(ozet));
  if (baslik >= 0) return baslik;
  if (!SOZ.test(ozet)) return -1;
  if (TARAFSIZ.test(k) || /^(eski|bir uzman|uzman)/iu.test(ozet)) return -1;
  const sozde = taraflar.findIndex((t) => new RegExp(`(?:^|\\s)(?:${t.kalip})`, 'u').test(k));
  if (sozde >= 0) return sozde;
  // Konuşanın adı tanınmıyorsa cümlenin öznesi ya ülkenin kendisi ya da bir makam olmalıdır.
  const ozne = ozet.match(/^([^,]{2,90}),/)?.[1] ?? '';
  return taraflar.findIndex((t) => new RegExp(`^(?:${t.kalip})`, 'u').test(ozne) && (t.ad.includes(ozne) || MAKAM.test(ozne)));
}

// "Paşinyan, ..." gibi kısa bir özne konuşandır; "Ermenistan'a gelen heyet, ..." değildir.
const kisaOzne = (s) => s.match(/^([^,'’]{2,45}),/)?.[1] ?? '';

export function sozler(db, d) {
  const taraflar = konular[d.id].taraflar;
  const haber = db.prepare('SELECT h.*, o.ozet oozet, o.yer oyer, o.ulkeler oulkeler FROM haber h JOIN olay o ON o.id=h.olay WHERE h.tarih>=?').all(once(PENCERE))
    .filter((h) => ilgiliMi(d, { ozet: h.oozet, yer: h.oyer, ulkeler: JSON.parse(h.oulkeler) }))
    .map((h) => { const k = kaynakBul.get(h.kaynak), b = JSON.parse(h.bilgi); return { cevrilmedi: k?.dil !== 'tr' && !b.ceviri, taraf: tarafBul(taraflar, b), ozet: b.ozet, kaynak: k?.ad ?? h.kaynak, url: h.url, tarih: h.tarih, ulke: k?.ulke, devlet: DEVLET.has(k?.tur) }; })
    .filter((s) => s.taraf >= 0 && !s.cevrilmedi);
  const ileti = db.prepare("SELECT * FROM ileti WHERE durum='islendi' AND tarih>=?").all(once(PENCERE)).map((x) => ({ x, b: JSON.parse(x.bilgi), h: hesapBul.get(x.hesap) }))
    .filter(({ b, h }) => h?.tur === 'resmi' && b.konu === d.id && b.ozet)
    // Devlet ajansı başkalarının sözünü de aktarır; tarafı cümleden bulunur. Kurumun kendi paylaşımı kendi sözüdür.
    .map(({ x, b, h }) => ({ taraf: h.ajans ? tarafBul(taraflar, { ozet: b.ozet, konusan: kisaOzne(b.ozet) }) : taraflar.findIndex((t) => t.ulke === h.ulke), ozet: b.ozet, kaynak: h.ad, url: x.url, tarih: x.tarih, ulke: h.ulke, devlet: h.ajans, resmi: !h.ajans })).filter((s) => s.taraf >= 0);
  return taraflar.map((t, i) => {
    const l = [];
    // Aynı şeyi söyleyen ikinci haber listeye eklenmez.
    for (const s of [...ileti, ...haber].filter((s) => s.taraf === i).sort((a, b) => b.tarih.localeCompare(a.tarih))) if (l.length < 8 && !l.some((y) => jaccard(kelimeler(y.ozet), kelimeler(s.ozet)) > 0.5)) l.push(s);
    return { ad: t.ad, sozler: l.map((s) => ({ ozet: s.ozet, kaynak: s.kaynak, url: s.url, tarih: s.tarih, bicim: s.resmi ? 'Resmî hesap' : s.devlet && s.ulke === t.ulke ? 'Kendi devlet kaynağı' : 'Basın aktardı' })) };
  });
}

// İki tarafın da sözü varsa yerel model karşılaştırır. Girdi değişmedikçe yeniden sorulmaz.
export async function soylem(db, { karsilastir = model.soylemKarsilastir, bildir = () => {} } = {}) {
  const eski = db.prepare('SELECT * FROM soylem WHERE dosya=?'), yaz = db.prepare('INSERT OR REPLACE INTO soylem VALUES (?,?,?)');
  for (const d of dosyalar) {
    const t = sozler(db, d), e = eski.get(d.id), anahtar = t.map((x) => x.sozler.map((s) => s.ozet).join('|')).join('||');
    if (e && JSON.parse(e.icerik).anahtar === anahtar) continue;
    let y = null;
    if (t.every((x) => x.sozler.length)) {
      bildir(`Söylemler karşılaştırılıyor: ${d.ad}`);
      try {
        const c = await karsilastir(d.ad, t.map((x) => ({ ad: x.ad, satirlar: x.sozler.map((s) => s.ozet) })));
        const a = t[0].sozler[c.birinci - 1], b = t[1].sozler[c.ikinci - 1], fark = adDuzelt(m(c.fark, 320));
        // Sözler kaynaktaki hâliyle gösterilir; modelden yalnızca seçim ve fark cümlesi alınır.
        const girdi = `${t.map((x) => x.ad).join(' ')} ${a?.ozet} ${b?.ozet}`;
        // "Bu konuda sözü yok" diyen model aslında çift bulamamıştır.
        if (c.ayniOlay === true && a && b && !/(söz|açıklama|bilgi)\p{L}*\s+(bulunma|yok|yer alma)/iu.test(fark)) y = { a: c.birinci - 1, b: c.ikinci - 1, fark: fark && latinMi(fark) && sayilarTutuyorMu(fark, girdi) && adlarTutuyorMu(fark, girdi) ? fark : '' };
      } catch (h) { console.error(`Söylem karşılaştırılamadı (${d.id}): ${h.message}`); }
    }
    yaz.run(d.id, simdi(), JSON.stringify({ anahtar, taraflar: t, sonuc: y }));
  }
}

// Etiketi kullanan hesap sayısı, önceki günlerin ortalamasıyla karşılaştırılır. Gün henüz bitmediyse yalnızca dünü aştığında kullanılır.
export function gundemHesapla(satirlar, bugun = simdi().slice(0, 10)) {
  const gunler = new Map();
  for (const s of satirlar) gunler.set(s.gun, (gunler.get(s.gun) ?? 0) + s.hesap);
  const seri = [...gunler].map(([gun, hesap]) => ({ gun, hesap })).sort((a, b) => a.gun.localeCompare(b.gun)).slice(-8);
  const biten = seri.filter((s) => s.gun < bugun), son = seri.find((s) => s.gun === bugun), dun = biten.at(-1);
  if (biten.length < 4) return null;
  const secilen = son && son.hesap > dun.hesap ? son : dun, once_ = seri.filter((s) => s.gun < secilen.gun);
  const ortalama = once_.reduce((t, s) => t + s.hesap, 0) / once_.length;
  const oran = ortalama ? secilen.hesap / ortalama : 1;
  return { seri, gun: secilen.gun, bugunMu: secilen.gun === bugun, hesap: secilen.hesap, ortalama: Math.round(ortalama), oran, artis: secilen.hesap >= 20 && oran >= 1.5 };
}

export function iddiaKumele(liste) {
  const k = [];
  for (const x of liste) {
    const e = k.find((y) => (x.olayId && y.olayId === x.olayId) || (y.konu === x.konu && jaccard(kelimeler(y.ozet), kelimeler(x.ozet)) >= 0.45));
    if (e) { e.adet++; e.paylasim += x.paylasim; if (x.olayId && !e.olayId) { e.olayId = x.olayId; e.puan = x.puan; e.olayOzet = x.olayOzet; } } else k.push({ ...x, adet: 1 });
  }
  return k.sort((a, b) => b.paylasim - a.paylasim);
}

// Aynı hesabın aynı içeriği (işaret dili sürümü, ikinci kez yüklenen video) bir kez gösterilir.
const tekrarsiz = (l) => l.filter((x, i) => !x.ozet || !l.slice(0, i).some((y) => y.ad === x.ad && jaccard(kelimeler(y.ozet), kelimeler(x.ozet)) >= 0.45));

export function sosyalVerisi(db) {
  const olaySor = db.prepare('SELECT id, ozet, puan, son FROM olay WHERE id=?');
  const hepsi = db.prepare("SELECT * FROM ileti WHERE durum='islendi' AND tarih>=? ORDER BY tarih DESC").all(once(PENCERE)).map((x) => {
    const b = JSON.parse(x.bilgi), h = hesapBul.get(x.hesap), o = x.olay ? olaySor.get(x.olay) : null;
    return { hesapTur: h?.tur ?? 'etiket', ad: h?.ad, yayin: h?.yayin, ulke: h?.ulke, platform: h?.platform ?? 'mastodon', turkce: h?.dil === 'tr', konu: b.konu, tur: b.tur, ozet: ekranYazi(b.ozet), ozgun: x.metin, url: x.url, tarih: x.tarih, paylasim: x.paylasim, olayId: o?.id ?? null, olayOzet: ekranYazi(o?.ozet) ?? null, puan: o?.puan ?? null };
  });
  const t = new Map(db.prepare("SELECT * FROM tarama WHERE kaynak LIKE 's:%'").all().map((x) => [x.kaynak.slice(2), x]));
  const gundem = db.prepare(`SELECT * FROM gundem WHERE etiket IN (SELECT value FROM json_each(?))`);
  return {
    zaman: [...t.values()].map((x) => x.zaman).sort().at(-1) ?? null, bekleyen: db.prepare("SELECT COUNT(*) n FROM ileti WHERE durum='bekliyor'").get().n,
    konular: dosyalar.map((d) => {
      const s = db.prepare('SELECT * FROM soylem WHERE dosya=?').get(d.id), v = s ? JSON.parse(s.icerik) : null;
      return { id: d.id, ad: d.ad, soylem: v ? { zaman: s.zaman, taraflar: v.taraflar.map((x) => ({ ...x, sozler: x.sozler.map((z) => ({ ...z, ozet: ekranYazi(z.ozet) })) })), sonuc: v.sonuc && { ...v.sonuc, fark: ekranYazi(v.sonuc.fark) } } : null, etiketler: konular[d.id].etiketler, gundem: gundemHesapla(gundem.all(JSON.stringify(konular[d.id].etiketler))) };
    }),
    resmi: tekrarsiz(hepsi.filter((x) => x.hesapTur === 'resmi')),
    iddialar: iddiaKumele(hepsi.filter((x) => x.hesapTur === 'etiket' && x.tur === 'olay' && x.konu && x.ozet)).map((x) => ({ ...x, dogrulandi: (x.puan ?? 0) >= DOGRULANDI })),
    yorumlar: hepsi.filter((x) => x.hesapTur === 'uzman' && x.konu),
    gazeteciler: tekrarsiz(hepsi.filter((x) => x.hesapTur === 'gazeteci')),
    telegram, x: { acik: Boolean(xAnahtar()), okunan: db.prepare('SELECT okunan FROM xsayac WHERE gun=?').get(simdi().slice(0, 10))?.okunan ?? 0, sinir: X_SINIR },
    hesaplar: hesaplar.map((h) => ({ ad: h.ad, ulke: h.ulke, tur: h.tur, platform: h.platform, sayfa: { youtube: `https://www.youtube.com/channel/${h.adres}`, bluesky: `https://bsky.app/profile/${h.adres}`, x: `https://x.com/${h.adres}` }[h.platform] ?? new URL(h.adres).origin, tarama: t.get(h.id) ?? null })),
  };
}

export async function sosyalGuncelle(db, { bildir = () => {}, modelVar = true } = {}) {
  bildir('Sosyal medya taranıyor');
  await topla(db);
  if (!modelVar) return;
  await oku(db, { ilerleme: (n, t) => bildir(`Sosyal medya okunuyor: ${n}/${t}`) });
  bildir('Paylaşımlar haberlerle karşılaştırılıyor');
  await eslestir(db);
  await soylem(db, { bildir });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = dbAc();
  await sosyalGuncelle(db, { bildir: (s) => console.log(s), modelVar: process.argv[2] !== 'topla' && await model.modelHazirMi() });
  db.close();
}
