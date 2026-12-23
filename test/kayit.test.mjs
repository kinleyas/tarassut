import test from 'node:test';
import assert from 'node:assert/strict';
import { rssOku } from '../lib/rss.mjs';
import { dbAc } from '../lib/db.mjs';
import { yazimDuzelt } from '../lib/sozluk.mjs';
import { siber, sgbCoz, kevCoz, ofacCoz, silahCoz, denizCoz, petrolCoz, gazeteCoz, alinirMi, uaeaKalip, kayitTemizle, haberKumele, oku, siberVerisi, kayitVerisi } from '../kayit.mjs';

test('Siber senaryolar tutarlı: yüzdeler 100, kanıtlar var, etiketler büyük harfle başlıyor', () => {
  const buyuk = (s) => assert.ok(/^[\p{Lu}\d"%]/u.test(s), `Küçük harfle başlıyor: ${s}`);
  for (const k of siber.konular) {
    assert.equal(k.senaryolar.reduce((t, s) => t + s.olasilik, 0), 100, k.id);
    assert.deepEqual(k.senaryolar.map((s) => s.sablon).sort(), ['durum', 'sinirli', 'tirmanma', 'yumusama']);
    for (const s of k.senaryolar) { assert.ok(s.destek.length && s.karsi.length && s.gosterge.length); for (const [id, neden] of [...s.destek, ...s.karsi]) { assert.ok(siber.kanitlar[id], id); buyuk(neden); } [s.baslik, s.anlatim, ...s.gosterge].forEach(buyuk); }
    assert.ok(k.secenekler[k.oneri]); k.secenekler.flat().forEach(buyuk); k.simdi.flat().forEach(buyuk); [k.ad, k.soru, k.ozet, k.tetik].forEach(buyuk);
    assert.ok(!/\.$/.test(k.tetik));
  }
  for (const a of siber.aktorler) { a.kanit.forEach((i) => assert.ok(siber.kanitlar[i])); [a.ad, a.bagli, a.hedef, a.turkiye].forEach(buyuk); }
  for (const k of Object.values(siber.kanitlar)) { assert.ok(k.url.startsWith('https://')); buyuk(k.ad); buyuk(k.durum); }
});

test('Siber Güvenlik Başkanlığı ve CISA kayıtları okunur', () => {
  const [a] = sgbCoz({ models: [{ slug: 'tr-26-1', title: 'TR-26-1 (Örnek Güvenlik Duyurusu)', desc: '<p>Kısa</p><p>Örnek üründe bir güvenlik zafiyeti giderilmiştir CVE-2026-12345.</p>', date: '2026-12-21 10:00:00' }, { slug: '../x', title: 'x', desc: '', date: '2026-12-21 10:00:00' }] });
  assert.equal(a.baslik, 'Örnek Güvenlik Duyurusu'); assert.deepEqual(a.bilgi, { cve: ['CVE-2026-12345'], onemli: true }); assert.equal(a.tarih, '2026-12-21T07:00:00.000Z');
  const [k] = kevCoz({ vulnerabilities: [{ cveID: 'CVE-2026-1', vendorProject: 'A', product: 'B', shortDescription: '', dateAdded: '2026-12-20', knownRansomwareCampaignUse: 'Known' }] });
  assert.equal(k.bilgi.fidye, true); assert.equal(k.baslik, 'A B');
});

test('OFAC başlığı program ve işleme ayrılır', () => {
  assert.deepEqual(ofacCoz('Iran-related Designations; Counter Terrorism Designation Removal'), { program: ['İran', 'Terörle mücadele'], islem: ['Listeye yeni adlar eklendi', 'Listeden ad çıkarıldı'] });
  assert.deepEqual(ofacCoz('Cyber-related Designations'), { program: ['Siber'], islem: ['Listeye yeni adlar eklendi'] });
  assert.deepEqual(ofacCoz('Counter Narcotics Designations').program, []);
});

test('Silah satışı bildiriminden alıcı, ürün ve tutar alınır', () => {
  const b = silahCoz('(i) Prospective Purchaser: Government of Israel\n(ii) Total Estimated Value:\nMajor Defense Equipment * .. $200 million\nOther .. $100 million\nTOTAL .. $300 million\n\nPOLICY JUSTIFICATION\n\nIsrael--Munitions Guidance Kits\n\n    The Government of Israel has requested');
  assert.deepEqual(b, { ulke: 'İsrail', urun: 'Munitions Guidance Kits', tutar: '300 milyon dolar' });
  assert.equal(silahCoz('(i) Prospective Purchaser: Government of Japan\n').ulke, null);
});

test('Deniz uyarısı, petrol fiyatı ve Resmî Gazete sayfası çözülür', () => {
  const s = (ad, d) => `<tr> <td><a href="/msci/x">${ad}</a></td><td>${d}</td><td>09/23/2026</td><td>03/22/2027</td></tr>`;
  const l = denizCoz(s('2026-013-Red Sea-Houthi Attacks on Commercial Vessels', 'Active') + s('2026-001-Red Sea', 'Cancelled') + s('2026-014-Worldwide', 'Active'));
  assert.equal(l.length, 1); assert.deepEqual(l[0].bolge, ['Kızıldeniz']); assert.equal(l[0].bas, '2026-09-23'); assert.match(l[0].tehdit, /^Husilerin/);
  assert.deepEqual(petrolCoz('<tr><td>2026 Dec- 7 to Dec-11</td><td>100.10</td><td>101.36</td><td></td><td>99.00</td><td>98.00</td></tr>').map((x) => x.gun), ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-11']);
  const g = (x) => `<div class="fihrist-item mb-1"><a href="https://www.resmigazete.gov.tr/eskiler/a.htm">–– ${x}</a></div>`;
  assert.deepEqual(gazeteCoz(`<div class="html-subtitle">YÖNETMELİK</div>${g('Savunma Sanayii Güvenliği Yönetmeliği')}${g('Sosyal Güvenlik Kurumu Yönetmeliği')}${g('Cumhurbaşkanlığına Vekâlet Etme Tezkeresi')}`).map((x) => x.baslik), ['Savunma Sanayii Güvenliği Yönetmeliği']);
});

test('Atom Enerjisi Ajansının tarih biçimi okunur', () => {
  assert.equal(rssOku('<rss><channel><item><title>Başlık</title><link>https://a.b/c</link><pubDate>\n26-12-20  09:00\n</pubDate></item></channel></rss>')[0].tarih, '2026-12-20T08:00:00.000Z');
});

test('Bölge dışı açıklama ve haftalık derleme alınmaz', () => {
  assert.ok(alinirMi({ baslik: 'Security Council LIVE: Ukraine under fire' }, true));
  assert.ok(!alinirMi({ baslik: 'Over 30,000 displaced in Haiti', metin: '' }, true));
  assert.ok(!alinirMi({ baslik: '21st December– Threat Intelligence Report' }));
  assert.match(uaeaKalip('Update 380 – IAEA Director General Statement on Situation in Ukraine'), /^UAEA Başkanı, Ukrayna'daki duruma ilişkin 380 numaralı/);
});

test('Kaynakta olmayan sayı veya çevrilmemiş sözcük içeren özet kullanılmaz', () => {
  const x = { baslik: 'Russian hackers hit energy firm', metin: 'Attack on 3 sites in Poland.' }, b = (ozet) => kayitTemizle({ ilgili: true, tur: 'saldiri', konu: 'rusya', ozet }, x).ozet;
  assert.ok(b('Rus bilgisayar korsanları, Polonya\'da 3 enerji noktasına saldırdı.'));
  assert.equal(b('Rus bilgisayar korsanları, Polonya\'da 30 enerji noktasına saldırdı.'), '');
  assert.equal(b('Hackers, Polonya\'da 3 enerji noktasına saldırdı.'), '');
  assert.equal(b('Rus bilgisayar korsanları iki buçuk milyon kaydı çaldı.'), '');
  assert.equal(kayitTemizle({ ilgili: true, tur: 'suc', konu: 'iran', ozet: '' }, { baslik: 'North Korea-linked group steals crypto' }).konu, null);
  assert.equal(b('Metinde özetlenecek bilgi bulunmamaktadır.'), '');
  assert.equal(yazimDuzelt('Dört barış gücü askeri öldü'), 'Dört barış gücü askeri öldü');
});

test('Aynı olayın haberleri tek maddede toplanır, sayfa verisi boş veritabanında da kurulur', async () => {
  const h = (ozet, kaynak, ozgun = '') => ({ ozet, ozgun, kaynak, kaynakTur: 'Basın', url: `https://a.b/${kaynak}`, tarih: '2026-12-21', konu: null });
  // Türkçe özeti üretilemeyen kayıt sayfayı düşürmez; özgün başlığıyla kümelenir.
  assert.deepEqual(haberKumele([h('', 'A', 'IIS servers under siege'), h('Bambaşka cümle', 'B', 'y')]).map((x) => x.ozgun), ['IIS servers under siege', 'y']);
  assert.deepEqual(haberKumele([h('Birinci olay oldu', 'A', 'x CVE-2026-12345'), h('Bambaşka cümle', 'B', 'CVE-2026-12345 y'), h('İlgisiz üçüncü haber', 'C')]).map((x) => x.kaynaklar.length), [2, 1]);
  const db = dbAc(':memory:');
  assert.equal(siberVerisi(db).haberler.length, 0); assert.equal(kayitVerisi(db).petrol, null);
  db.prepare("INSERT INTO kayit (bolum,kaynak,url,baslik,metin,tarih,durum) VALUES ('siber','thn','https://a.b/1','Hackers hit bank','',?,'bekliyor')").run(new Date().toISOString());
  await oku(db, { okuyucu: async () => ({ ilgili: true, tur: 'suc', konu: 'yok', ozet: 'Hackers bankaya saldırdı.' }), cevir: async () => 'Bilgisayar korsanları bir bankaya saldırdı.' });
  assert.equal(siberVerisi(db).haberler[0].ozet, 'Bilgisayar korsanları bir bankaya saldırdı.');
  db.close();
});
