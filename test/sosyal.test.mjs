import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ekranYazi } from '../lib/sozluk.mjs';
import { dbAc, dosyalar } from '../lib/db.mjs';
import { hesaplar, konular, blueskyCoz, mastodonCoz, iletiTemizle, tarafBul, gundemHesapla, iddiaKumele, oku, eslestir, soylem, sosyalVerisi, siteCoz, xCoz, xTopla, X_SINIR } from '../sosyal.mjs';

const simdi = () => new Date().toISOString();
const ileti = (db, hesap, url, metin, durum = 'bekliyor', paylasim = 0) => db.prepare('INSERT INTO ileti (hesap,url,metin,tarih,paylasim,durum) VALUES (?,?,?,?,?,?)').run(hesap, url, metin, simdi(), paylasim, durum);

test('Hesap listesi tutarlı: kimlik tek, her konunun etiketi ve iki tarafı var', () => {
  assert.equal(new Set(hesaplar.map((h) => h.id)).size, hesaplar.length);
  assert.ok(hesaplar.every((h) => ['resmi', 'uzman', 'gazeteci'].includes(h.tur) && ['youtube', 'bluesky', 'site', 'x'].includes(h.platform)));
  for (const d of dosyalar) { assert.ok(konular[d.id]?.etiketler.length, d.id); assert.equal(konular[d.id].taraflar.length, 2); }
});

test('Başkasının iletisini paylaşmak kurumun sözü sayılmaz', () => {
  const p = (handle, extra = {}) => ({ post: { uri: 'at://x/app/abc', author: { handle }, record: { text: 'Metin', createdAt: simdi() } }, ...extra });
  assert.equal(blueskyCoz({ feed: [p('a.org'), p('b.org'), p('a.org', { reason: {} })] }, 'a.org').length, 1);
});

test('Etiket iletilerinde yazanın adı saklanmaz, az paylaşılan ileti alınmaz', () => {
  const x = (n) => ({ visibility: 'public', sensitive: false, reblogs_count: n, id: '42', url: 'https://mastodon.social/@ali/1', content: '<p>@veli@site.org Port hit #Yemen https://a.b/c</p>', created_at: simdi(), account: { acct: 'ali', display_name: 'Ali' } });
  const [i, ...diger] = mastodonCoz([x(5), x(1), { ...x(9), visibility: 'unlisted' }]);
  assert.equal(diger.length, 0);
  assert.equal(i.metin, 'Port hit Yemen');
  assert.ok(!/ali|veli/i.test(JSON.stringify(i)));
  assert.deepEqual(Object.keys(i).sort(), ['metin', 'paylasim', 'tarih', 'url']);
});

test('Birlik yeri veya koordinat içeren ileti atılır', () => {
  const b = { ilgili: true, birlikYeri: false, konu: 'karadeniz', tur: 'olay', ozet: 'Ukrayna, Kırım Köprüsü\'nü vurdu.' };
  assert.equal(iletiTemizle(b, 'Ukraine struck the Crimea bridge').ilgili, true);
  assert.equal(iletiTemizle({ ...b, birlikYeri: true }, 'Ukraine struck the Crimea bridge').ilgili, false);
  assert.equal(iletiTemizle(b, 'Ukraine unit seen at 45.3086, 36.5063').ilgili, false);
});

test('Birlik yerini anlık bildiren ihbar akışı kaydedilmez', () => {
  const x = (content) => ({ visibility: 'public', sensitive: false, reblogs_count: 9, id: '1', content, created_at: simdi() });
  assert.equal(mastodonCoz([x('⚠️ IDF raid detected in #westbank Reinforcements during raid'), x('Airstrike detected: Kfar Tebnit'), x('Troops seen at 45.3086, 36.5063')]).length, 0);
  assert.equal(mastodonCoz([x('Israeli airstrike kills three in Gaza')]).length, 1);
});

test('Kaynakta olmayan sayı veya ülke içeren özet gösterilmez, bilinmeyen konu boş kalır', () => {
  const b = { ilgili: true, konu: 'uydurma', tur: 'olay', ozet: 'Ukrayna, köprüye 40 füze attı.' };
  const c = iletiTemizle(b, 'Ukraine struck the bridge');
  assert.equal(c.ozet, ''); assert.equal(c.konu, null);
  assert.equal(iletiTemizle({ ...b, ozet: 'İran, köprüye saldırı düzenledi.' }, 'Ukraine struck the bridge').ozet, '');
});

test('Kaybeden tarafı belirsiz kayıp haberi gösterilmez', () => {
  const o = (ozet) => iletiTemizle({ ilgili: true, konu: 'karadeniz', tur: 'olay', ozet }, 'Втрати 1950 осіб').ozet;
  assert.equal(o('Ukrayna Genelkurmayı, Rusya\'nın saldırıları sonucu bir günde 1950 asker kaybettiğini bildirdi.'), '');
  assert.notEqual(o('Ukrayna Genelkurmayı, Rus ordusunun bir günde 1950 asker kaybettiğini bildirdi.'), '');
});

test('Söz doğru tarafa bağlanır, söz olmayan başlık alınmaz', () => {
  const kd = konular.karadeniz.taraflar, gz = konular.gazze.taraflar, hu = konular.husi.taraflar;
  assert.equal(tarafBul(kd, { ozet: 'Rusya: Ukrayna, köprüye saldırdı', konusan: '' }), 1);
  assert.equal(tarafBul(kd, { ozet: 'Ukrayna ordusu: Kırım Köprüsü\'nü vurduk', konusan: '' }), 0);
  assert.equal(tarafBul(kd, { ozet: 'Köprünün açık olduğu belirtildi.', konusan: 'Dmitry Peskov' }), 1);
  assert.equal(tarafBul(kd, { ozet: 'Ukrayna silahlı kuvvetlerinin konvoylara saldırdığını Rosatom CEO\'su belirtti.', konusan: 'Alexey Likhachev' }), -1, 'Cümle Ukrayna ile başlasa da söz Ukrayna\'nın değildir');
  assert.equal(tarafBul(kd, { ozet: 'Rus bir general, köprünün önemli olduğunu belirtti.', konusan: 'Sergey Lipovoy' }), 1);
  assert.equal(tarafBul(kd, { ozet: 'Ukrayna, köprüyü vurdu.', konusan: '' }), -1, 'Konuşan yoksa haber cümlesi söz sayılmaz');
  assert.equal(tarafBul(kd, { ozet: 'Eski savunma bakanı, terminallerin engellendiğini belirtti.', konusan: 'Eski savunma bakanı' }), -1);
  assert.equal(tarafBul(gz, { ozet: 'İsrail yine ateşkesi tanımadı: Gazze\'de 3 kişi öldü', konusan: '' }), -1);
  assert.equal(tarafBul(gz, { ozet: 'İsrail Gazze\'yi vurdu: 10 kişi öldü', konusan: '' }), -1);
  assert.equal(tarafBul(hu, { ozet: 'Husiler bir iskeleye saldırdı; koalisyon sözcüsü yanıt vereceklerini belirtti.', konusan: 'Turki al-Maliki' }), 0);
  assert.equal(tarafBul(hu, { ozet: 'Husiler: Hava saldırısında 3 kişi öldü', konusan: '' }), 1);
});

test('Söylem karşılaştırması sözleri olduğu gibi gösterir, konular kopuksa göstermez', async () => {
  const db = dbAc(':memory:');
  const ekle = (hesap, url, ozet) => { ileti(db, hesap, url, 'x', 'islendi'); db.prepare('UPDATE ileti SET bilgi=? WHERE url=?').run(JSON.stringify({ ilgili: true, konu: 'karadeniz', tur: 'aciklama', ozet }), url); };
  ekle('yt-ukraynagk', 'https://a/1', 'Ukrayna Genelkurmayı, köprüyü vurduklarını duyurdu.'); ekle('yt-kremlin', 'https://a/2', 'Kremlin, köprünün açık olduğunu belirtti.');
  const sonuc = async (c) => { db.exec('DELETE FROM soylem'); await soylem(db, { karsilastir: async () => c }); return sosyalVerisi(db).konular.find((x) => x.id === 'karadeniz').soylem.sonuc; };
  assert.deepEqual(await sonuc({ birinci: 1, ikinci: 1, ayniOlay: true, fark: 'Ukrayna köprünün vurulduğunu, Rusya ise açık olduğunu söylüyor.' }), { a: 0, b: 0, fark: 'Ukrayna köprünün vurulduğunu, Rusya ise açık olduğunu söylüyor.' });
  assert.equal((await sonuc({ birinci: 1, ikinci: 1, ayniOlay: true, fark: 'Ukrayna 40 füze attığını söylüyor.' })).fark, '', 'Sözlerde olmayan sayı');
  assert.equal(await sonuc({ birinci: 1, ikinci: 1, ayniOlay: false, fark: '' }), null);
  assert.equal(await sonuc({ birinci: 1, ikinci: 1, ayniOlay: true, fark: 'Ukrayna köprüyü vurduğunu duyurdu, Rusya bu konudaki bir sözü bulunmamaktadır.' }), null);
  assert.equal(await sonuc({ birinci: 9, ikinci: 1, ayniOlay: true, fark: '' }), null);
});

test('Gündem artışı kendi ortalamasına göre bulunur, geçmiş azsa hesap yapılmaz', () => {
  const s = (l) => l.map((hesap, i) => ({ etiket: 'x', gun: `2026-12-1${i}`, hesap }));
  assert.equal(gundemHesapla(s([10, 10, 50]), '2026-12-13'), null);
  assert.equal(gundemHesapla(s([20, 20, 20, 20, 60]), '2026-12-15').artis, true);
  assert.equal(gundemHesapla(s([20, 20, 20, 20, 22]), '2026-12-15').artis, false);
  assert.equal(gundemHesapla(s([2, 2, 2, 2, 8]), '2026-12-15').artis, false, 'Çok küçük sayılarda uyarı verilmez');
  assert.equal(gundemHesapla(s([20, 20, 20, 20, 20, 3]), '2026-12-15').bugunMu, false, 'Bitmemiş gün düşüş gibi gösterilmez');
});

test('Aynı iddia tek satırda toplanır', () => {
  const x = (ozet, paylasim) => ({ konu: 'husi', ozet, paylasim, olayId: null });
  const k = iddiaKumele([x('Husiler Cidde limanındaki petrol deposunu vurdu.', 5), x('Husiler Cidde limanındaki petrol deposunu vurduğunu açıkladı.', 9), x('Sana havaalanı kapatıldı.', 3)]);
  assert.equal(k.length, 2); assert.equal(k[0].paylasim, 14); assert.equal(k[0].adet, 2);
});

test('Uçtan uca: resmî açıklama habere bağlanır, uzman yorumu bağlanmaz, sosyal medya puanı değiştirmez', async () => {
  const db = dbAc(':memory:');
  db.prepare('INSERT INTO olay (id,tur,ozet,yer,ulkeler,bolgede,ilk,son,puan,celiski_adet) VALUES (1,?,?,?,?,1,?,?,30,0)').run('saldiri', 'Ukrayna, Kırım Köprüsü\'ne füze saldırısı düzenledi.', 'Kırım', '["Ukrayna","Rusya"]', simdi(), simdi());
  const metin = 'Ukraine struck the Crimea bridge with missiles';
  ileti(db, 'yt-ukraynagk', 'https://a/1', metin); ileti(db, 'bs-isw', 'https://a/2', metin); ileti(db, 'mastodon', 'https://a/3', metin, 'bekliyor', 12);
  ileti(db, 'yt-msb', 'https://a/4', 'Bayram kutlaması');
  const okuyucu = async ({ hesap, metin: m }) => ({ ilgili: m === metin, birlikYeri: false, konu: 'karadeniz', tur: hesap.startsWith('ISW') ? 'yorum' : 'olay', ozet: 'Ukrayna, Kırım Köprüsü\'ne füze saldırısı düzenledi.' });
  await oku(db, { okuyucu }); await eslestir(db, { ayniMi: async () => true });
  const v = sosyalVerisi(db);
  assert.equal(v.resmi.length, 1); assert.equal(v.resmi[0].olayId, 1);
  assert.equal(v.yorumlar.length, 1); assert.equal(v.yorumlar[0].olayId, null);
  assert.equal(v.iddialar.length, 1); assert.equal(v.iddialar[0].dogrulandi, false, 'Puanı düşük olay iddiayı doğrulamaz');
  assert.equal(db.prepare('SELECT puan FROM olay').get().puan, 30);
  db.prepare('UPDATE olay SET puan=70').run();
  assert.equal(sosyalVerisi(db).iddialar[0].dogrulandi, true);
});

test('Elenen kullanıcı iletisinin metni silinir', async () => {
  const db = dbAc(':memory:');
  ileti(db, 'mastodon', 'https://a/1', 'gizlenecek metin'); ileti(db, 'yt-msb', 'https://a/2', 'Bayram kutlaması');
  await oku(db, { okuyucu: async () => ({ ilgili: false }) });
  assert.deepEqual(db.prepare('SELECT metin FROM ileti ORDER BY id').all().map((x) => x.metin), ['', 'Bayram kutlaması']);
});

test('Kurum, makam ve bölge adları büyük harfle başlar, kaynak başlığının yazımı düzeltilir', () => {
  for (const [a, b] of [
    ['Yemen dışişleri bakanı, kuşatmayı kınadı.', 'Yemen Dışişleri Bakanı, kuşatmayı kınadı.'],
    ["İran'ın dışişleri bakan yardımcısı Garibabadi konuştu.", "İran'ın Dışişleri Bakan Yardımcısı Garibabadi konuştu."],
    ['Ukrayna silahlı kuvvetlerinin saldırısı', 'Ukrayna Silahlı Kuvvetlerinin saldırısı'],
    ['Kerç köprüsündeki trafik durdu.', 'Kerç Köprüsündeki trafik durdu.'],
    ["İsrail, güney Lübnan'dan çekiliyor.", "İsrail, Güney Lübnan'dan çekiliyor."],
    ["Rusya'nın güneyindeki rafineri", "Rusya'nın güneyindeki rafineri"],
    ["İsrail'in eski savunma bakanı", "İsrail'in eski savunma bakanı"],
    ['Ukrayna savunma bakanlarının toplantısı', 'Ukrayna savunma bakanlarının toplantısı'],
    ['Köprünün demiryolu kısmını vurduk, kullanılamaz hale geldi', 'Köprünün demir yolu kısmını vurduk, kullanılamaz hâle geldi'],
    ['İttifak milli güvenliğimiz için önemli', 'İttifak millî güvenliğimiz için önemli'],
    ['Türkiye’nin arabuluculuk faaliyeti', "Türkiye'nin ara buluculuk faaliyeti"],
    ['Tarihi bir adım', 'Tarihî bir adım'], ['Gayri resmi zirve', 'Gayriresmî zirve'], ['Anlaşmanın tarihi belli oldu', 'Anlaşmanın tarihi belli oldu'],
  ]) { assert.equal(ekranYazi(a), b); assert.equal(ekranYazi(b), b); }
});

test('Ekrandaki sabit etiketler küçük harfle başlamaz', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const [, x] of html.matchAll(/<\/b> ([^<]+)<\/li>|<(?:h2|th[^>]*|button[^>]*)>([^<]+)</g).map((m) => [0, m[1] ?? m[2]])) assert.ok(!/^\p{Ll}/u.test(x.trim()), x);
});

test('Resmî site akışı: iç sunucu adresi siteye çevrilir', () => {
  const x = (u) => `<rss><item><title>Statement</title><link>${u}</link><pubDate>Mon, 21 Dec 2026 10:00:00 +0000</pubDate></item></rss>`;
  assert.equal(siteCoz(x('http://dev.modwp55.mil.gr/en/a/'), 'https://www.mod.mil.gr/en/feed/')[0].url, 'https://www.mod.mil.gr/en/a/');
  assert.equal(siteCoz(x('http://mid.ru/en/1/'), 'https://mid.ru/en/rss.php')[0].url, 'https://mid.ru/en/1/');
  assert.equal(siteCoz(x('http://en.kremlin.ru/a'), 'http://en.kremlin.ru/events/all/feed')[0].url, 'http://en.kremlin.ru/a');
});

test('X: hesap bir kez sorulur, günlük sınır aşılmaz, altı saatten sık bakılmaz', async () => {
  const db = dbAc(':memory:'), istek = [], yazilan = [];
  const cek = async (u, o) => { istek.push(u); assert.equal(o.headers.authorization, 'Bearer gizli'); return { ok: true, json: async () => u.includes('users/by') ? { data: hesaplar.filter((h) => h.platform === 'x').map((h, i) => ({ id: String(i + 1), username: h.adres.toUpperCase() })) } : { data: Array.from({ length: 5 }, (_, i) => ({ id: String(i + 1), text: 'Metin https://t.co/a', created_at: simdi(), public_metrics: { repost_count: 2 } })) } }; };
  const tur = () => xTopla(db, { anahtar: 'gizli', cek, dene: async (id, is) => is(), yaz: (h, l) => { yazilan.push(...l); return l.length; } });
  await tur();
  const n = istek.length;
  assert.equal(istek.filter((u) => u.includes('users/by')).length, 1);
  await tur(); assert.equal(istek.length, n, 'Altı saat dolmadan yeni istek yok');
  for (let i = 0; i < 5; i++) { db.exec("UPDATE xhesap SET bakildi='2020-01-01T00:00:00.000Z'"); await tur(); }
  assert.ok(db.prepare('SELECT okunan FROM xsayac').get().okunan <= X_SINIR);
  assert.equal(yazilan[0].metin, 'Metin'); assert.match(yazilan[0].url, /^https:\/\/x\.com\/\w+\/status\/1$/);
  assert.equal(xCoz({}, 'a').length, 0);
});

test('X anahtarı geçersizse hata her hesaba yazılır, anahtar hata metnine girmez', async () => {
  const db = dbAc(':memory:'), hata = [];
  await xTopla(db, { anahtar: 'gizli', cek: async () => ({ ok: false, status: 401 }), yaz: () => 0, dene: async (id, is) => { try { await is(); } catch (e) { hata.push(e.message); } } });
  assert.equal(hata.length, hesaplar.filter((h) => h.platform === 'x').length); assert.equal(hata[0], 'X anahtarı geçersiz');
});

test('Devlet ajansının aktardığı başka ülkenin sözü o ülkeye yazılmaz', async () => {
  const db = dbAc(':memory:');
  ileti(db, 'st-armenpress', 'https://a/1', 'x', 'islendi');
  db.prepare('UPDATE ileti SET bilgi=?').run(JSON.stringify({ ilgili: true, konu: 'kafkasya', tur: 'aciklama', ozet: 'Aliyev, sınır anlaşmasının tamamlandığını belirtti.' }));
  await soylem(db, { karsilastir: async () => ({}) });
  const t = sosyalVerisi(db).konular.find((x) => x.id === 'kafkasya').soylem.taraflar;
  assert.equal(t[1].sozler.length, 0); assert.equal(t[0].sozler.length, 1);
});

test('Tek tarafın sözü varken karşılaştırma uydurulmaz', async () => {
  const db = dbAc(':memory:'); let soruldu = 0;
  ileti(db, 'yt-ukraynagk', 'https://a/1', 'x', 'islendi');
  db.prepare('UPDATE ileti SET bilgi=?').run(JSON.stringify({ ilgili: true, konu: 'karadeniz', tur: 'aciklama', ozet: 'Ukrayna Genelkurmayı, köprünün kapandığını duyurdu.' }));
  await soylem(db, { karsilastir: async () => { soruldu++; return {}; } });
  const k = sosyalVerisi(db).konular.find((x) => x.id === 'karadeniz').soylem;
  assert.equal(soruldu, 0); assert.equal(k.sonuc, null); assert.equal(k.taraflar[0].sozler.length, 1); assert.equal(k.taraflar[1].sozler.length, 0);
});

test('Menüdeki her sayfa ve alt başlık index.html içinde vardır', () => {
  const oku = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8'), html = oku('index.html');
  const blok = oku('uygulama.js').match(/const BOLUM = \{[\s\S]*?\n\};/)[0];
  const idler = [...blok.matchAll(/\['([a-z-]+)', '/g)].map((m) => m[1]);
  assert.ok(idler.length > 25);
  for (const id of idler) assert.ok(html.includes(`id="${id}"`), id);
  for (const [, ad] of html.matchAll(/id="t-([a-z]+)"/g)) assert.ok(html.includes(`id="${ad}"`), ad);
});

test('Veri dosyalarındaki metinler yazım kurallarına uyar', () => {
  const gez = (x, yer) => {
    if (typeof x === 'string') { if (/ /.test(x) && !/^https?:/.test(x) && x !== x.toLocaleLowerCase('tr')) assert.equal(ekranYazi(x), x, yer); } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) gez(v, `${yer}/${k}`);
  };
  for (const f of ['anlasmalar', 'senaryo-claude', 'hareket', 'mavivatan', 'konumlar', 'secenekler', 'siber']) gez(JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8')), f);
});

test('Her Claude senaryosunda oranın gerekçesi ve gerçekleşme koşulu yazılıdır, yüzdeler 100 eder', () => {
  for (const [k, d] of Object.entries(JSON.parse(readFileSync(new URL('../data/senaryo-claude.json', import.meta.url), 'utf8')).dosyalar)) {
    assert.equal(d.senaryolar.reduce((a, s) => a + s.olasilik, 0), 100, k);
    for (const s of d.senaryolar) assert.ok(s.gerekce && s.kosul.length >= 1 && s.kosul.length <= 3, `${k}/${s.sablon}`);
  }
});
