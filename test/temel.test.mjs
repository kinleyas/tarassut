import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rssOku, duzMetin } from '../lib/rss.mjs';
import { ingilizceMi, yazimDuzelt, askeriMi, ulkeleriBul, alintiAjans, sayilarTutuyorMu, adliMi, ilgiliMi, adlarTutuyorMu, olumTutuyorMu } from '../lib/sozluk.mjs';
import { denetle, aralik, egilim } from '../senaryo.mjs';
import { secenekler } from '../lib/secenek.mjs';
import { puanla } from '../lib/puan.mjs';
import { konumlar, haritaVerisi, yerBul } from '../lib/harita.mjs';
import { SINIR } from '../lib/izdusum.mjs';
import { dbAc, anlasmalar, dosyalar } from '../lib/db.mjs';
import { yonDuzelt, ayikla, eslestir, degerlendir, gunluk, temizle, kisalt, ceviriTutuyorMu } from '../pipeline.mjs';
import { DIL_ADI, TERIM, yabanciMi } from '../lib/diller.mjs';
import { kaynaklar } from '../lib/db.mjs';
import { ajanlar, siradakiler, sonraki, raporYaz, ajanVerisi, bekleyenSay, tamCumleMi, cumleTutuyorMu } from '../ajan.mjs';
import { hesaplar as tumHesaplar } from '../sosyal.mjs';
import { dbAc as ajanDb, kaynaklar as tumKaynaklar } from '../lib/db.mjs';
import { rssOku as akisOku, akisMetni } from '../lib/rss.mjs';
import { yabanciAskeriMi } from '../lib/diller.mjs';
import { readFileSync as dosyaOku } from 'node:fs';

test('RSS ve Atom okunur, tehlikeli bağlantı ve HTML atılır', () => {
  const x = rssOku(`<rss><item><title><![CDATA[A &amp; B]]></title><link>https://a.com/1</link><description>&lt;p&gt;Metin&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;</description><pubDate>Mon, 21 Dec 2026 15:00:00 +0300</pubDate></item>
    <item><title>Kötü</title><link>javascript:alert(1)</link></item></rss>`);
  assert.equal(x.length, 1);
  assert.deepEqual(x[0], { baslik: 'A & B', url: 'https://a.com/1', ozet: 'Metin', tarih: '2026-12-21T12:00:00.000Z' });
  assert.equal(rssOku('<feed><entry><title>T</title><link rel="alternate" href="https://b.com/2"/><updated>2026-12-21T11:22:54Z</updated></entry></feed>')[0].url, 'https://b.com/2');
  assert.equal(duzMetin('Türk&#8217;ün'), 'Türk’ün');
});

test('Ön eleme Türkçe ve İngilizce askeri haberi yakalar', () => {
  assert.ok(askeriMi('İHA saldırısı düzenlendi'));
  assert.ok(askeriMi('Russians attack Kherson with drones'));
  assert.ok(askeriMi('Türk Ordusu tatbikata başladı'));
  assert.ok(!askeriMi('Greece ranks fifth in economic performance'));
  assert.ok(!askeriMi('Belediye ihale sonucu açıklandı'));
  assert.deepEqual(ulkeleriBul('Israel strikes Lebanon'), ['İsrail', 'Lübnan']);
  assert.deepEqual(ulkeleriBul('IRAK ve İRAN sınırı'), ['Irak', 'İran']);
  assert.equal(alintiAjans('officials told Reuters'), 'Reuters');
});

const B = { grup: 'BBC', not: 'B', ulke: 'İngiltere', tur: 'özel', kesinlik: 'dogrudan' };
test('Aynı grup veya aynı ajans tek kaynak sayılır', () => {
  assert.equal(puanla([B, B, B]).puan, puanla([B]).puan);
  const kopya = [1, 2, 3].map((i) => ({ ...B, grup: `g${i}`, alinti: 'Reuters' }));
  assert.equal(puanla(kopya).bagimsiz, 1);
  assert.ok(puanla([B, { ...B, grup: 'DW', ulke: 'Almanya' }]).puan > puanla([B]).puan);
});

test('Çelişki, iddia ve tek taraflı kaynak puanı düşürür; tavan aşılmaz', () => {
  const iki = [B, { ...B, grup: 'DW', ulke: 'Almanya' }];
  assert.ok(puanla(iki, { celiski: true }).puan < puanla(iki).puan);
  assert.ok(puanla([{ ...B, kesinlik: 'iddia' }]).puan < puanla([B]).puan);
  const t = { grup: 'TASS', not: 'D', ulke: 'Rusya', tur: 'devlet ajansı', kesinlik: 'dogrudan' };
  assert.ok(puanla([t], { taraflar: ['Rusya', 'Ukrayna'] }).puan < puanla([t]).puan);
  assert.ok(puanla(Array.from({ length: 12 }, (_, i) => ({ ...B, grup: `g${i}`, not: 'A', tur: 'resmî', ulke: `u${i}` }))).puan <= 95);
  assert.equal(puanla([]).bilgiNotu, 6);
});

test('Tek tarafın açıklamasını çok kaynak aktarsa da olay teyit edilmiş sayılmaz', () => {
  const l = (kesinlik) => Array.from({ length: 12 }, (_, i) => ({ ...B, grup: `g${i}`, ulke: `u${i}`, kesinlik }));
  assert.ok(puanla(l('iddia')).puan <= 74 && puanla(l('iddia')).bilgiNotu === 2);
  assert.equal(puanla(l('dogrudan')).bilgiNotu, 1);
});

test('Tek kaynaklı haber asla "teyit edildi" olmaz', () => {
  for (const not of 'ABCDEF') assert.ok(puanla([{ ...B, not, tur: 'resmî' }]).bilgiNotu >= 2 + 1);
});

test('Model çıktısı beklenen biçime zorlanır', () => {
  const h = { baslik: 'Israel strikes Lebanon', ozet: '' };
  const t = temizle({ askeri: 'evet', tur: 'uydurma', ozet: 5, ulkeler: 'x', kesinlik: 'kesin' }, h);
  assert.deepEqual([t.askeri, t.tur, t.ozet, t.kesinlik, t.ulkeler], [false, 'diger', h.baslik, 'iddia', ['İsrail', 'Lübnan']]);
  assert.deepEqual(temizle({ askeri: true, ulkeler: ['israil', 'İSRAİL'] }, h).ulkeler, ['İsrail']);
});

test('Kaynakta olmayan sayı içeren özet kullanılmaz', () => {
  assert.ok(sayilarTutuyorMu('5210 saldırıda 13 çocuk yaralandı', 'after 5,210 strikes 13 children'));
  assert.ok(sayilarTutuyorMu('2 tanker patladı', 'Two oil tankers exploded'));
  assert.ok(sayilarTutuyorMu('7 bin paralı asker', 'about 7,000 mercenaries'));
  assert.ok(!sayilarTutuyorMu('8 kişi öldü', 'Three people were killed'));
  const h = { baslik: 'Israel strikes Lebanon, three dead', ozet: '' };
  assert.equal(temizle({ ozet: 'Saldırıda 8 kişi öldü' }, h).ozet, h.baslik);
  const t = temizle({ ozet: 'Bakan yardımın engellenmesini istedi' }, { kaynak: 'trt', baslik: 'Katil İsrail\'in saldırısında 3 kişi öldü', ozet: '' });
  assert.deepEqual([t.ozet, t.ceviri], ['İsrail\'in saldırısında 3 kişi öldü', false]);
  assert.equal(temizle({ ozet: 'Saldırıda导弹 kullanıldı' }, h).ozet, h.baslik);
});

test('Aynı olayın haberleri birleşir, farklı olay ayrı kalır, uydurma sayılı özet kullanılmaz', async () => {
  const db = dbAc(':memory:');
  const ekle = (kaynak, url, ozet, ulkeler, yer) => db.prepare("INSERT INTO haber (kaynak,url,baslik,ozet,tarih,alindi,durum,bilgi) VALUES (?,?,?,'',?,?,'islendi',?)")
    .run(kaynak, url, `EN ${ozet}`, new Date().toISOString(), new Date().toISOString(), JSON.stringify({ askeri: true, tur: 'saldiri', ozet, ulkeler, yer, silahlar: [], kesinlik: 'dogrudan', konusan: '', soz: '' }));
  ekle('bbc-world', 'https://a/1', 'Rusya, Kherson kentine İHA saldırısı düzenledi, beş kişi yaralandı', ['Rusya', 'Ukrayna'], 'Kherson');
  ekle('dw-en', 'https://a/2', 'Rusya Kherson kentine İHA ile saldırdı, beş yaralı var', ['Rusya', 'Ukrayna'], 'Kherson');
  ekle('jpost', 'https://a/3', 'İsrail Lübnan güneyinde Hizbullah deposunu vurdu', ['İsrail', 'Lübnan'], 'Güney Lübnan');
  const d = await eslestir(db, { ayniMi: async () => true });
  assert.equal(d.length, 2);
  await degerlendir(db, d, { celiskiBul: async () => ({ tur: 'yok', aciklama: '' }) });
  const [ilk] = db.prepare('SELECT * FROM olay ORDER BY puan DESC').all();
  assert.equal(JSON.parse(ilk.puanlama).bagimsiz, 2);
  db.prepare('UPDATE olay SET puan=50').run();
  const g = await gunluk(db, { ozetle: async (ad) => (ad.startsWith('Gazze') ? 'Saldırıda 40 kişi öldü.' : 'Rusya Herson kentine saldırdı.') });
  const metin = Object.fromEntries(g.map((m) => [m.baslik.split(' ')[0], m.metin]));
  assert.equal(metin['Rusya-Ukrayna'], 'Rusya Herson kentine saldırdı.');
  assert.equal(metin['Gazze,'], 'İsrail Lübnan güneyinde Hizbullah deposunu vurdu'); // Uydurma sayı içeren özet yerine olayın kendisi.
  db.prepare("UPDATE olay SET ozet='EN ' || ozet").run();
  assert.equal(await gunluk(db, { ozetle: async () => 'x' }), null); // Çevrilememiş İngilizce başlık Türkçe özete girmez.
});

test('Yalnızca yalanlama ve fail farkı çelişki sayılır', async () => {
  const db = dbAc(':memory:');
  const zaman = new Date().toISOString();
  db.prepare("INSERT INTO olay (id,tur,ozet,ulkeler,bolgede,ilk,son) VALUES (1,'saldiri','x','[\"İsrail\"]',1,?,?)").run(zaman, zaman);
  for (const n of [1, 2]) db.prepare("INSERT INTO haber (kaynak,url,baslik,ozet,tarih,alindi,durum,bilgi,olay) VALUES ('dw-en',?,'x','',?,?,'islendi',?,1)").run(`https://a/${n}`, zaman, zaman, JSON.stringify({ ozet: 'x', kesinlik: 'dogrudan' }));
  await degerlendir(db, [1], { celiskiBul: async () => ({ tur: 'sayi', aciklama: 'Sayılar farklı' }) });
  assert.equal(db.prepare('SELECT celiski FROM olay').get().celiski, null);
  db.prepare('UPDATE olay SET celiski_adet=0').run();
  await degerlendir(db, [1], { celiskiBul: async () => ({ tur: 'yalanlama', aciklama: 'Biri olayı reddediyor' }) });
  assert.equal(db.prepare('SELECT celiski FROM olay').get().celiski, 'Biri olayı reddediyor');
});

test('Adli haber elenir, sözcük içi eşleşme konu sayılmaz', () => {
  assert.ok(adliMi('Probe into Beirut blast arrests former military officials'));
  assert.ok(!adliMi('Israeli forces arrest 76 Palestinians'));
  const suriye = dosyalar.find((d) => d.id === 'suriye');
  assert.ok(!ilgiliMi(suriye, { ozet: 'Somali federal kuvvetleri', yer: '', ulkeler: ['Somali'] }));
  assert.ok(ilgiliMi(suriye, { ozet: "İsrail Dera'ya girdi", yer: '', ulkeler: ['İsrail'] }));
});

test('Senaryo denetimi: dayanaksız atılır, olasılıklar 100 olur, aralık verilir', () => {
  const s = (sablon, olasilik, ref = 'K1') => ({ sablon, baslik: 'b', anlatim: 'a', olasilik, destek: [{ ref, neden: 'n' }], karsi: [{ ref: 'A1', neden: 'n' }], benzer: 'A20', gosterge: ['g'] });
  const olayBul = (r) => (r === 'H1' ? 7 : undefined);
  const y = denetle([s('durum', 60), s('tirmanma', 30, 'H1'), s('yumusama', 30), s('sinirli', 40, 'H99'), s('durum', 10)], { olayBul });
  assert.deepEqual(y.map((x) => x.sablon), ['durum', 'tirmanma', 'yumusama']);
  assert.equal(y.reduce((t, x) => t + x.olasilik, 0), 100);
  assert.equal(y[1].destek[0].olay, 7);
  assert.equal(denetle([s('durum', 60), s('tirmanma', 40)], { olayBul }), null);
  assert.equal(denetle([{ ...s('durum', 50), anlatim: 'Konum 36.1234, 37.5678' }, s('tirmanma', 20), s('yumusama', 30)], { olayBul }), null);
  assert.deepEqual(aralik(50), [40, 65]); assert.deepEqual(aralik(3), [1, 5]);
});

test('Anlaşma kayıtları tutarlı: kimlik tek, kaynak var, dosyalar var olan kayda bağlı', () => {
  const id = new Set(anlasmalar.kayitlar.map((k) => k.id));
  assert.equal(id.size, anlasmalar.kayitlar.length);
  for (const k of anlasmalar.kayitlar) assert.ok(k.kaynak.length && k.kaynak.every(([, u]) => u.startsWith('https://')) && k.taraflar.length, k.id);
  for (const d of dosyalar) for (const k of d.kayitlar) assert.ok(id.has(k), `${d.id}: ${k}`);
});

test('Ülkeyi veya denizi karıştıran çeviri kullanılmaz', () => {
  assert.ok(!adlarTutuyorMu("Kanada, Kızıldeniz'de Rusya'nın saldırılarını eleştirdi", "Canadian FM condemns Russia's attacks in Black Sea"));
  assert.ok(!adlarTutuyorMu("İran'ın Basra limanında tanker vuruldu", 'Agency reports attack on tanker off Iraq, near Basra'));
  assert.ok(adlarTutuyorMu("Husiler, Suudi Arabistan'ın Cizan limanına saldırdı", 'Houthis attack pier in port of Saudi city of Jazan'));
  assert.ok(adlarTutuyorMu("Ukrayna, Kırım Köprüsü'nü vurdu", 'Ukraine hits Crimean Bridge'));
});

test('Günlük özet en fazla üç cümledir', () => {
  assert.equal(kisalt('Bir oldu.\nİki oldu\nÜç oldu. Dört oldu.'), 'Bir oldu. İki oldu. Üç oldu.');
});

test('Ölümü hafifleten çeviri kullanılmaz', () => {
  assert.ok(!olumTutuyorMu("İsrail, Gazze'de 11 kişiye zarar veren saldırılar düzenledi", 'At least 11 Palestinians killed in Israeli attacks on Gaza'));
  assert.ok(olumTutuyorMu("Gazze'de 11 kişi hayatını kaybetti", 'At least 11 Palestinians killed in Israeli attacks on Gaza'));
});

test('Harita noktaları yaklaşık, kaynaklı ve var olan senaryolara bağlı', () => {
  const kayit = new Set(anlasmalar.kayitlar.map((k) => k.id)), id = new Set();
  const senaryo = JSON.parse(readFileSync(new URL('../data/senaryo-claude.json', import.meta.url), 'utf8')).dosyalar;
  for (const k of konumlar.konumlar) {
    assert.ok(!id.has(k.id), k.id); id.add(k.id);
    const [b, e] = k.konum;
    assert.ok(b > SINIR.bati && b < SINIR.dogu && e > SINIR.guney && e < SINIR.kuzey, k.id);
    // Koordinatlar bilerek kaba tutulur: en ince adım 0,05 derece, yaklaşık 5 km.
    for (const v of k.konum) assert.ok(Math.abs(v * 20 - Math.round(v * 20)) < 1e-6, `${k.id}: konum fazla ayrıntılı`);
    assert.ok(['bilinen', 'iddia', 'tahmin'].includes(k.kanit) && ['savunma', 'fuze', 'hava', 'deniz', 'kara', 'radar'].includes(k.tur), k.id);
    assert.ok((k.kaynak ?? []).every(([, u]) => u.startsWith('https://')) && (k.dayanak ?? []).every((d) => kayit.has(d)), k.id);
    assert.ok(k.kaynak?.length || (k.kanit === 'tahmin' && k.dayanak?.length), k.id);
    for (const [d, l] of Object.entries(k.konular)) for (const t of l) assert.ok(senaryo[d]?.senaryolar.some((x) => x.sablon === t), `${k.id}: ${d}/${t}`);
  }
  assert.equal(haritaVerisi.konumlar.length, konumlar.konumlar.length);
});

test('Yer adı yanlış yere bağlanmaz', () => {
  assert.deepEqual(yerBul('Kırım Köprüsü'), yerBul('Kerç Köprüsü'));
  assert.notDeepEqual(yerBul('Cizan limanı'), yerBul('Cidde'));
  assert.equal(yerBul('Şampiyonluk'), null);
  assert.equal(yerBul(''), null);
  assert.equal(yerBul('Kızıldeniz', ["Canadian FM condemns Russia's attacks in Black Sea"]), null);
  assert.deepEqual(yerBul('Harkiv Region', ['Russian troops in the Kharkov Region']), yerBul('Harkiv'));
});

test('Her senaryonun Türkiye için seçenekleri, riski ve dayanağı var', () => {
  const kayit = new Set(anlasmalar.kayitlar.map((k) => k.id));
  const senaryo = JSON.parse(readFileSync(new URL('../data/senaryo-claude.json', import.meta.url), 'utf8')).dosyalar;
  assert.deepEqual([...secenekler.sira].sort(), dosyalar.map((d) => d.id).sort());
  for (const k of secenekler.kararlar) assert.ok(secenekler.konular[k.konu], k.baslik);
  for (const [id, v] of Object.entries(senaryo)) {
    const k = secenekler.konular[id];
    assert.ok(k.simdi.length === 3 && k.kacin.length && k.senaryolar[k.tehlike], id);
    assert.deepEqual(Object.keys(k.senaryolar).sort(), v.senaryolar.map((x) => x.sablon).sort(), id);
    for (const [ad, x] of Object.entries(k.senaryolar)) {
      assert.ok(x.secenekler.length >= 2 && x.secenekler[x.oneri] && x.tetik, `${id}/${ad}`);
      assert.ok(x.secenekler.every((o) => o.length === 3 && o.every(Boolean)) && x.dayanak.length && x.dayanak.every((d) => kayit.has(d)), `${id}/${ad}`);
    }
  }
});

test('Haberler senaryo yüzdesini yalnızca sınırlı ölçüde değiştirir', () => {
  const s = [['durum', 50], ['tirmanma', 30], ['yumusama', 20]].map(([sablon, olasilik]) => ({ sablon, olasilik }));
  assert.deepEqual(egilim(s, []), { durum: 50, tirmanma: 30, yumusama: 20 });
  assert.deepEqual(egilim(s, [{ secim: 'yok', puan: 90 }]), { durum: 50, tirmanma: 30, yumusama: 20 });
  const cok = egilim(s, Array.from({ length: 500 }, () => ({ secim: 'tirmanma', puan: 90 })));
  assert.deepEqual(cok, { durum: 35, tirmanma: 51, yumusama: 14 });
});

test('Çevirilerdeki yazım hataları TDK yazımına çevrilir', () => {
  for (const [a, b] of [['resmi hükümet', 'resmî hükûmet'], ['Rus askeri tesisine', 'Rus askerî tesisine'], ["5000'den fazla Rus askeri etkisiz hale geldi", "5000'den fazla Rus askeri etkisiz hâle geldi"],
    ["Hizbullah'nın demiryolu", "Hizbullah'ın demir yolu"], ["Bakanlığı'nın açıklaması", 'Bakanlığının açıklaması'], ["Halep'e giden güzergah", "Halep'e giden güzergâh"], ['7.8 milyar dolar', '7,8 milyar dolar']]) {
    assert.equal(yazimDuzelt(a), b); assert.equal(yazimDuzelt(b), b);
  }
});

test('Komşu dillerdeki askerî haber ve ülke adı tanınır', () => {
  for (const [m, u] of [['Ελληνικά μαχητικά πάνω από το Αιγαίο, αντίδραση από Τουρκία', ['Türkiye', 'Yunanistan']], ['Израелски удари в Газа', ['İsrail', 'Filistin']], ['Минобороны РФ: сбиты БПЛА над Крымом', ['Rusya', 'Ukrayna']],
    ['غارة إسرائيلية على جنوب لبنان', ['İsrail', 'Lübnan']], ['حمله موشکی سپاه به پایگاه آمریکا در عراق', ['Irak', 'İran']], ['Rumıniya üzərində Rusiya dronu, hərbi təyyarələr havaya qalxıb', ['Rusya', 'Romanya']], ['Atac cu drone asupra Ucrainei', ['Ukrayna']]]) {
    assert.ok(askeriMi(m, true), m); assert.deepEqual(ulkeleriBul(m, true), u, m);
  }
  assert.ok(!askeriMi('Времето днес: дъжд в Бургас', true));
  assert.ok(!askeriMi('Токов удар в банята уби ученичка', true));
});

test('Yabancı dildeki haberin çevirisi özgün metne göre denetlenir', () => {
  const h = (kaynak, baslik, ozet = '') => ({ kaynak, baslik, ozet });
  assert.ok(ceviriTutuyorMu("Romanya üzerinde Rus İHA'sı vuruldu", h('oxu', 'Rumıniya üzərində Rusiya dronu vurulub')));
  assert.ok(!ceviriTutuyorMu("Rus İHA'sı Rumeli'de vuruldu", h('oxu', 'Rumıniya üzərində Rusiya dronu vurulub'))); // Ülke kaybolmuş.
  assert.ok(!ceviriTutuyorMu("Şanlıurfa'nın kuzeyindeki Halep'te patlamada 4 kişi yaralandı", h('northpress', 'إصابة 4 أشخاص بانفجار مخلف حرب في حلب'))); // Şehir uydurulmuş.
  assert.ok(!ceviriTutuyorMu("ABD, İran'ın Basra kentine saldırdı", h('khabaronline', 'حمله آمریکا به جاسک ایران')));
  assert.ok(!ceviriTutuyorMu("Gazze'de İsrail saldırılarında 7 kişi yaralandı", h('chasa24', 'Седем души загинаха при израелски удари в Газа'))); // Ölüm yaralanmaya dönmüş.
  assert.ok(ceviriTutuyorMu("Gazze'de İsrail saldırılarında 7 kişi öldü", h('chasa24', 'Седем души загинаха при израелски удари в Газа')));
  assert.ok(ceviriTutuyorMu("Devrim Muhafızları, Kuveyt'e füze saldırısı düzenlediğini duyurdu", h('bbc-fa', 'سپاه پاسداران از حمله موشکی به کویت خبر داد')));
  assert.ok(ceviriTutuyorMu("Dendias'ın katılımıyla Kuzey Meriç'te yeni askerî konutlar açıldı", h('xronos', 'Παρουσία Δένδια εγκαινιάστηκαν οι νέες στρατιωτικές κατοικίες στον Βόρειο Έβρο')));
  assert.ok(!ceviriTutuyorMu('Ucraina anunță blocarea podului', h('digi24', 'Ucraina anunță blocarea podului'))); // Çevrilmemiş.
});

test('Türkçe kaynağın akışındaki İngilizce başlık ayırt edilir', () => {
  for (const s of ['South Cyprus to upgrade military bases', 'President Erhürman entrusts İncirli with the task of forming a new government']) assert.ok(ingilizceMi(s), s);
  for (const s of ['The New York Times: ABD askerleri Irak\'tan çekiliyor', 'Emekli Başmüzakereci Olgun: Stratejik planlama şart', 'İran ordusu iki İHA düşürdü']) assert.ok(!ingilizceMi(s), s);
});

test('Kaynak listesi tutarlı: kimlik ve adres tek, dil tanımlı, komşu ülkelerin hepsinden kaynak var', () => {
  assert.equal(new Set(kaynaklar.map((k) => k.id)).size, kaynaklar.length);
  assert.equal(new Set(kaynaklar.map((k) => k.url)).size, kaynaklar.length);
  for (const k of kaynaklar) assert.ok(k.ad && k.grup && k.ulke && k.tur && 'ABCDEF'.includes(k.not) && DIL_ADI[k.dil] && (!yabanciMi(k.dil) || TERIM[k.dil]), k.id);
  for (const u of ['Yunanistan', 'Bulgaristan', 'Gürcistan', 'Ermenistan', 'Azerbaycan', 'İran', 'Irak', 'Suriye', 'KKTC', 'Kıbrıs (GKRY)']) assert.ok(kaynaklar.filter((k) => k.ulke === u).length >= 2, u);
});

test('Ülke ajanları: her kaynak ve gazeteci tam olarak bir ajanda, her ülkenin sayfası ve menüsü var', () => {
  assert.equal(ajanlar.flatMap((a) => a.kaynaklar).length, tumKaynaklar.length);
  assert.equal(new Set(ajanlar.flatMap((a) => a.kaynaklar.map((k) => k.id))).size, tumKaynaklar.length);
  assert.equal(new Set(tumKaynaklar.map((k) => k.ad)).size, tumKaynaklar.length, 'kaynak adları tek olmalı');
  assert.equal(ajanlar.flatMap((a) => a.gazeteciler).length, tumHesaplar.filter((h) => h.tur === 'gazeteci').length);
  const html = dosyaOku(new URL('../public/index.html', import.meta.url), 'utf8'), js = dosyaOku(new URL('../public/uygulama.js', import.meta.url), 'utf8');
  for (const a of ajanlar) {
    assert.ok(a.kaynaklar.length, a.id); assert.ok(a.dakika >= 30, a.id);
    if (a.ulkeler) assert.ok(html.includes(`id="j-${a.id}"`) && js.includes(`['j-${a.id}', '${a.ad}']`), a.id);
  }
});

test('Gazeteci hesapları: ad, yayın, konu ve adres var; X yalnızca bağlantıdır', () => {
  const g = tumHesaplar.filter((h) => h.tur === 'gazeteci');
  assert.equal(new Set(tumHesaplar.map((h) => h.id)).size, tumHesaplar.length);
  for (const h of g) {
    assert.ok(h.id.startsWith('g-') && h.ad && h.yayin && h.konu && h.adres, h.id);
    assert.ok(['bluesky', 'youtube', 'site'].includes(h.platform), h.id);
    assert.ok(!h.x || /^\w{1,15}$/.test(h.x), h.id);
  }
});

test('Ülke ajanı zamanı gelince sıraya girer, okunmamış haberi kalan erken döner', () => {
  const db = ajanDb(':memory:'), an = Date.now(), a = ajanlar[0];
  assert.equal(siradakiler(db, an).length, ajanlar.length);
  const yaz = (son, bekleyen, model = 1) => db.prepare('INSERT OR REPLACE INTO ajan VALUES (?,?,?,?,?,?,?,?)').run(a.id, new Date(son).toISOString(), 1, 0, 0, bekleyen, model, 1);
  yaz(an, 0); assert.ok(!siradakiler(db, an + 60_000).includes(a)); assert.ok(siradakiler(db, an + a.dakika * 60_000).includes(a));
  yaz(an, 12); assert.ok(siradakiler(db, an + 5 * 60_000).includes(a));
  yaz(an, 12, 0); assert.ok(!siradakiler(db, an + 5 * 60_000).includes(a), 'model kapalıyken erken dönmez');
  assert.equal(sonraki(null, a), 0); assert.equal(bekleyenSay(db, a), 0); db.close();
});

test('Ülke raporunda kaynakta olmayan sayı veya ülke geçen cümle kullanılmaz', async () => {
  const db = ajanDb(':memory:'), a = ajanlar.find((x) => x.id === 'yunanistan'), an = new Date().toISOString();
  assert.ok(tamCumleMi('Yunan ordusu Meriç bölgesinde tatbikat yaptı.') && !tamCumleMi('Yunan Basını Türk Uçaklarını Küçümsemeye Başladı!') && !tamCumleMi('İran: Kuveyt üssüne saldırı düzenlendi'));
  ['Yunanistan: Türkiye ile Ege görüşmeleri ocakta sürecek', 'Yunan ordusu Meriç bölgesinde tatbikatta'].forEach((ozet, i) => {
    db.prepare('INSERT INTO olay (id,tur,ozet,yer,ulkeler,bolgede,ilk,son,puan,puanlama) VALUES (?,?,?,?,?,1,?,?,40,?)').run(i + 1, 'diplomasi', ozet, '', '["Yunanistan"]', an, an, '{}');
    db.prepare('INSERT INTO haber (kaynak,url,baslik,ozet,tarih,alindi,durum,bilgi,olay) VALUES (?,?,?,?,?,?,?,?,?)').run('ert', `https://ornek.test/${i}`, 'x', '', an, an, 'islendi', JSON.stringify({ ozet, ceviri: true }), i + 1);
  });
  // İkinci cümleye sayı uydurulunca o haber atlanır; her cümle özgün haberine bağlıdır.
  const r = await raporYaz(db, a, { yaz: async (o) => (o.includes('Meriç') ? 'Yunan ordusu Meriç bölgesinde 4500 askerle tatbikatta.' : 'Yunanistan, Türkiye ile Ege görüşmelerinin ocakta süreceğini bildirdi.') });
  assert.deepEqual(r.cumleler.map((c) => c.metin), ['Yunanistan, Türkiye ile Ege görüşmelerinin ocakta süreceğini bildirdi.']);
  assert.ok(r.cumleler[0].url.startsWith('https://ornek.test/') && r.cumleler[0].kaynak);
  assert.equal(await raporYaz(db, a, { yaz: async () => assert.fail('girdi değişmeden yeniden sorulmaz') }), null);
  assert.equal(ajanVerisi(db, [], []).length, ajanlar.length); db.close();
});

test('Ukraynaca haber tanınır, eski Kiril kodlaması çözülür', async () => {
  assert.ok(yabanciAskeriMi('Росіяни обстріляли Херсон, є поранені: обстріл тривав годину'));
  assert.deepEqual(ulkeleriBul('Туреччина та Україна підписали угоду', true).sort(), ['Türkiye', 'Ukrayna']);
  const g = [...'Война'].map((c) => c.charCodeAt(0) - 0x410 + 0xc0);
  assert.ok((await akisMetni(new Response(new Uint8Array([...Buffer.from('<?xml version="1.0" encoding="windows-1251"?>'), ...g])))).endsWith('Война'));
});

test('Bağlantısı boş haberde kimlik alanı kullanılır', () => {
  const x = (g) => akisOku(`<rss><item><title>Haber</title><link></link><guid isPermaLink="false">${g}</guid></item></rss>`);
  assert.equal(x('https://ornek.com/?p=1')[0].url, 'https://ornek.com/?p=1');
  assert.equal(x('48144').length, 0);
});

test('Kesmeden sonraki yanlış ek düzeltilir, kısaltmalara dokunulmaz', () => {
  assert.equal(yazimDuzelt("Kürdistan'nın Hürmüz'da BM'nin AB'nin Rusya'nın Hizbullah'nin"), "Kürdistan'ın Hürmüz'de BM'nin AB'nin Rusya'nın Hizbullah'ın");
});

test('Kuyrukta Türkiye haberi önce okunur', async () => {
  const db = ajanDb(':memory:'), a = ajanlar.find((x) => x.id === 'yunanistan'), sira = [];
  [['Ο στρατός της Γαλλίας', '2026-12-22T09:00:00Z'], ['Η Τουρκία και ο στρατός', '2026-12-22T07:00:00Z']].forEach(([b, t], i) => db.prepare("INSERT INTO haber (kaynak,url,baslik,ozet,tarih,alindi,durum) VALUES ('ert',?,?,'',?,?,'bekliyor')").run(`https://ornek.test/${i}`, b, t, t));
  await ayikla(db, { azami: 1, liste: a.kaynaklar, oku: async (h) => { sira.push(h.baslik); return { askeri: false, ulkeler: [], ozet: '' }; } });
  assert.deepEqual(sira, ['Η Τουρκία και ο στρατός']); db.close();
});

test('Kıbrıs\'ın güneyi ile Güney Kıbrıs, vurulan Patriot ile vuran Patriot karıştırılmaz', () => {
  const h = { kaynak: 'ert', baslik: 'Εκτεταμένη αεροπορική άσκηση νοτίως της Κύπρου', ozet: '' };
  assert.equal(yonDuzelt("Türkiye'nin Güney Kıbrıs'taki tatbikatı", h), "Türkiye'nin Kıbrıs'ın güneyindeki tatbikatı");
  assert.equal(yonDuzelt("Güney Kıbrıs'ta seçim", { ...h, baslik: 'Εκλογές στην Κύπρο' }), "Güney Kıbrıs'ta seçim");
  const p = { kaynak: 'ert', baslik: 'Φρουροί της Επανάστασης του Ιράν: «Στοχοποιήσαμε Patriot σε βάση των ΗΠΑ στο Κουβέιτ»', ozet: '' };
  assert.ok(!ceviriTutuyorMu("İran Devrim Muhafızları: Kuveyt'teki ABD üssünü Patriot ile hedef aldık", p));
  assert.ok(!ceviriTutuyorMu("İran Devrim Muhafızları, Kuveyt'teki ABD üssünü Patriot sistemiyle hedef aldığını duyurdu", p));
  assert.ok(ceviriTutuyorMu("İran Devrim Muhafızları, Kuveyt'teki ABD üssünde Patriot sistemini füzeleriyle hedef aldığını duyurdu", p));
  assert.ok(ceviriTutuyorMu("İran Devrim Muhafızları, Kuveyt'teki ABD üssünde Patriot sistemini hedef aldığını duyurdu", p));
});

test('Özne ve konuşan değişmez: Batı ile Batı Ermenistan, uydurulan "bildirdi"', () => {
  const h = { kaynak: 'interfax', baslik: 'Запад нацелился на Армению и хочет, чтобы она повторила судьбу Украины - Нарышкин', ozet: '' };
  assert.equal(yonDuzelt("Narışkin, Batı Ermenistan'ın Ukrayna'nın kaderini tekrarlamasını istediğini bildirdi", h), "Narışkin, Batı'nın Ermenistan'ın Ukrayna'nın kaderini tekrarlamasını istediğini bildirdi");
  assert.equal(yonDuzelt("Batı Ermenistan'ı hedef aldı", h), "Batı, Ermenistan'ı hedef aldı");
  assert.equal(yonDuzelt("misyonun konuşulmasını istedi", { baslik: 'ماكرون يدعو إلى نشر بعثة', ozet: '' }), 'misyonun konuşlandırılmasını istedi');
  assert.equal(yonDuzelt("NATO müttefikleri Romanya'ya İHA savar sistemleri konuşuldu", { baslik: 'Aliații NATO au dislocat echipamente antidronă în România', ozet: '' }), "NATO müttefikleri Romanya'ya İHA savar sistemleri konuşlandırdı");
  assert.equal(yonDuzelt("Trump'ın Türkiye'den F-35 uçakları tedarik etme konusundaki olumlu tutumu", h), "Trump'ın Türkiye'ye F-35 uçakları tedarik etme konusundaki olumlu tutumu");
  assert.equal(yonDuzelt('Toplantıda yeni misyon konuşuldu', { baslik: 'Ministers discussed a new mission', ozet: '' }), 'Toplantıda yeni misyon konuşuldu');
  assert.ok(!cumleTutuyorMu("Pentagon, kontrollü F-35'lerin Türkiye'ye uygun olmadığını ve bunun tarihî bir hata olduğunu bildirdi.", "“Pentagon kontrollü F-35'ler Türkiye'ye uygun değil, bu tarihi bir hata”"));
});

test('RSS yoksa haber haritası okunur', () => {
  const [h] = akisOku('<urlset><url><loc>https://ornek.test/a</loc><news:news><news:publication_date>2026-12-22T08:00:00Z</news:publication_date><news:title><![CDATA[Sınırda tatbikat]]></news:title></news:news></url></urlset>');
  assert.deepEqual([h.baslik, h.url, h.tarih], ['Sınırda tatbikat', 'https://ornek.test/a', '2026-12-22T08:00:00.000Z']);
});
