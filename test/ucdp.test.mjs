import test from 'node:test';
import assert from 'node:assert/strict';
import { dbAc } from '../lib/db.mjs';
import { csvCoz, dosyaBul, olayCoz, tarafAd, catismaAd, ucdpTopla, ucdpVerisi } from '../ucdp.mjs';
import { csafListe, csafCoz } from '../kayit.mjs';
import { topla, ulkeTamamla } from '../pipeline.mjs';

const BASLIK = 'id,code_status,type_of_violence,side_a,side_b,adm_1,country,date_end,best,low,high';
const dosya = (...l) => [BASLIK, ...l].join('\n');
const bag = (...l) => l.map((a) => `<a href="/downloads/candidateged/${a}">CSV</a>`).join('');

test('UCDP dosya adından kapsadığı aylar bulunur ve dosyalar sıralanır', () => {
  assert.deepEqual(dosyaBul(bag('GEDEvent_v26_0_11.csv', 'GEDEvent_v26_01_26_09.csv', 'GEDEvent_v26_0_11.csv')), [{ ad: 'GEDEvent_v26_01_26_09.csv', bas: '2026-01', bit: '2026-09' }, { ad: 'GEDEvent_v26_0_11.csv', bas: '2026-11', bit: '2026-11' }]);
});

test('CSV tırnakları çözülür, eksik satır reddedilir', () => {
  assert.deepEqual(csvCoz('\uFEFFa,b\r\n"x, ""y""\nz",2\r\n'), [{ a: 'x, "y"\nz', b: '2' }]);
  assert.throws(() => csvCoz('a,b,c\n1,2\n'));
});

test('Olay bölge dışındaysa atılır, dosyanın son ayını aşan olay son aya yazılır', () => {
  const l = olayCoz(csvCoz(dosya('1,Clear,1,Government of Syria,IS,Homs,Syria,2026-12-02,3,2,4', '2,Clear,1,A,B,,Mexico,2026-11-01,5,5,5')), { bit: '2026-11' });
  assert.equal(l.length, 1); assert.equal(l[0].ay, '2026-11'); assert.equal(l[0].kesin, 1);
  assert.throws(() => olayCoz(csvCoz(dosya('1,Clear,1,A,B,,Syria,2026-11-01,x,1,1')), { bit: '2026-11' }));
});

test('Taraf adları anlaşılır Türkçeyle yazılır', () => {
  assert.equal(tarafAd('Government of Yemen (North Yemen)'), 'Husiler');
  assert.equal(tarafAd('Government of Israel, Government of United States of America'), 'İsrail ve ABD');
  assert.equal(catismaAd({ a: 'Government of Syria', b: 'IS', ulke: 'Suriye' }), 'Suriye hükûmeti ile DEAŞ');
  assert.equal(catismaAd({ a: 'Government of Russia (Soviet Union)', b: 'Government of Ukraine', ulke: 'Ukrayna' }), 'Rusya ile Ukrayna');
  assert.equal(catismaAd({ a: 'XXX652', b: 'Civilians', ulke: 'Suriye' }), 'Kimliği belirlenemeyen silahlı kişiler: sivillere yönelik şiddet');
});

test('Yalnızca yeni dosya indirilir, aynı olay bir kez sayılır, sayfadan kalkan dosya silinir', async () => {
  const db = dbAc(':memory:'), istek = [];
  let sayfa = bag('GEDEvent_v26_0_10.csv');
  const D = {
    'GEDEvent_v26_0_10.csv': dosya('1,Clear,1,Government of Syria,IS,Homs,Syria,2026-10-05,3,2,4', '2,Check dyad,1,Government of Syria,IS,Homs,Syria,2026-10-31,1,1,1'),
    'GEDEvent_v26_0_11.csv': dosya('2,Clear,1,Government of Syria,IS,Homs,Syria,2026-11-02,6,6,6'),
    'GEDEvent_v26_01_26_12.csv': dosya('1,Clear,1,Government of Syria,IS,Homs,Syria,2026-10-05,4,4,4'),
  };
  const getir = async (u) => { istek.push(u.split('/').at(-1)); return u.endsWith('.csv') ? D[u.split('/').at(-1)] : sayfa; };
  assert.equal(await ucdpTopla(db, getir), 2);
  sayfa = bag('GEDEvent_v26_0_10.csv', 'GEDEvent_v26_0_11.csv');
  assert.equal(await ucdpTopla(db, getir), 2);
  assert.equal(istek.filter((x) => x === 'GEDEvent_v26_0_10.csv').length, 1);
  const v = ucdpVerisi(db), u = v.ulkeler.find((x) => x.ad === 'Suriye');
  assert.equal(v.son, '2026-11');
  assert.deepEqual(u.aylar, [{ ay: '2026-10', kesin: 3, denet: 0 }, { ay: '2026-11', kesin: 6, denet: 0 }]);
  assert.equal(u.yil, 9); assert.deepEqual([u.enAz, u.enCok], [8, 10]);
  assert.ok(v.sifir.includes('Türkiye')); assert.ok(u.yillar.length > 30);
  // Sayfa bozulursa eldeki veri korunur.
  sayfa = ''; await assert.rejects(ucdpTopla(db, getir)); assert.equal(ucdpVerisi(db).ulkeler.length, 1);
  sayfa = bag('GEDEvent_v26_01_26_12.csv'); assert.equal(await ucdpTopla(db, getir), 1);
  assert.deepEqual(ucdpVerisi(db).surumler, ['26.01.26.12']);
  db.close();
});

test('CISA uyarıları resmî depodan okunur', () => {
  const an = Date.parse('2026-12-20T00:00:00Z');
  const liste = csafListe('"2026/icsa-26-351-09.json","2026-12-18T00:00:00Z"\n2026/va-26-352-01.json,2026-12-19T00:00:00Z\n"2025/eski.json","2025-01-01T00:00:00Z"\n"https://baska.test/x.json","2026-12-19T00:00:00Z"', 14, an);
  assert.deepEqual(liste.map((x) => x.yol), ['2026/va-26-352-01.json', '2026/icsa-26-351-09.json']);
  const k = csafCoz({ document: { title: 'Ürün', notes: [{ category: 'summary', title: 'x', text: 'Özet.' }], references: [{ category: 'self', url: 'https://raw.githubusercontent.com/a.json' }, { category: 'self', url: 'https://www.cisa.gov/news-events/ics-advisories/icsa-1' }], tracking: { initial_release_date: '2026-12-17T06:00:00Z' } } });
  assert.equal(k.url, 'https://www.cisa.gov/news-events/ics-advisories/icsa-1'); assert.equal(k.metin, 'Özet.');
});

test('Bölge haberi, ülke adı farklı veya eksik yazıldı diye elenmez', () => {
  const o = (ulkeler, ozet, kaynak = 'trt', yer = '') => ulkeTamamla({ askeri: true, ulkeler, ozet, yer }, { kaynak }).ulkeler;
  assert.deepEqual(o(['ABD', 'Georgia'], 'Silah satışı sürüyor.', 'ocmedia'), ['ABD', 'Gürcistan']);
  assert.deepEqual(o(['Güney Kıbrıs', 'ABD'], 'Baf hava üssü genişletilecek.'), ['Kıbrıs', 'ABD']);
  assert.ok(o(['İngiltere'], 'Hürmüz Boğazı\'nda bir tanker vuruldu.').includes('İran'));
  assert.deepEqual(o([], 'Kuban\'da İHA saldırısı sonucu yedi ev hasar gördü.', 'kommersantkrasnodar'), ['Rusya']);
  // Dünya haberi yapan savunma yayınında ülke uydurulmaz; bölge dışı haber bölge dışı kalır.
  assert.deepEqual(o([], 'Eurodrone için toplantı yapıldı.', 'defenceredefined'), []);
  assert.deepEqual(o(['Belçika'], 'Belçika F-35 alımını erteledi.', 'petel'), ['Belçika']);
});

test('Bağlantı bir kez koparsa kaynak yeniden denenir, HTTP reddi yinelenmez', async () => {
  const db = dbAc(':memory:'), asil = globalThis.fetch, k = { id: 'deneme', url: 'https://ornek.test/a', dil: 'tr', tur: 'ajans' };
  const rss = '<rss><channel><item><title>Deneme haberi</title><link>https://ornek.test/1</link></item></channel></rss>';
  const sonuc = () => db.prepare("SELECT durum, hata FROM tarama WHERE kaynak='deneme'").get();
  try {
    let n = 0;
    globalThis.fetch = async () => { if (++n === 1) throw new Error('zaman aşımı'); return new Response(rss); };
    await topla(db, { liste: [k] }); assert.equal(n, 2); assert.equal(sonuc().durum, 'tamam');
    n = 0; globalThis.fetch = async () => { n++; return new Response('', { status: 403 }); };
    await topla(db, { liste: [k] }); assert.equal(n, 1); assert.equal(sonuc().hata, 'HTTP 403');
  } finally { globalThis.fetch = asil; db.close(); }
});
