import test from 'node:test';
import assert from 'node:assert/strict';
import { dbAc, kaynaklar } from '../lib/db.mjs';
import { ajanlar } from '../ajan.mjs';
import { siyaset, SIYASET_TUR, siyasetPuani, adaylar, siyasetTemizle, siyasetOku, siyasetVerisi, siyasetTahminleri, kisilerTutuyorMu, haberUlkesi } from '../siyaset.mjs';

const kaynak = (ajan, dil) => ajanlar.find((a) => a.id === ajan).kaynaklar.find((k) => k.dil === dil).id;
const ekle = (db, id, k, baslik, ozet = '') => db.prepare("INSERT INTO haber (id,kaynak,url,baslik,ozet,tarih,alindi,durum) VALUES (?,?,?,?,?,?,?,'elendi')").run(id, k, `https://ornek.test/${id}`, baslik, ozet, new Date().toISOString(), new Date().toISOString());

test('Siyaset dosyası tutarlı: yüzdeler 100, kanıtlar var, etiketler büyük harfle başlıyor', () => {
  const buyuk = (s) => assert.ok(/^[\p{Lu}\d"%]/u.test(s), `Küçük harfle başlıyor: ${s}`), kanit = (id) => assert.ok(siyaset.kanitlar[id], id), idler = new Set(siyaset.ulkeler.map((u) => u.id));
  assert.equal(siyaset.ulkeler.length, 14);
  for (const u of siyaset.ulkeler) {
    assert.ok(ajanlar.some((a) => a.id === u.ajan), u.ajan);
    assert.equal(u.senaryolar.reduce((t, s) => t + s.olasilik, 0), 100, u.id);
    assert.equal(new Set(u.senaryolar.map((s) => s.id)).size, u.senaryolar.length);
    assert.ok(['saglam', 'baski', 'kirilgan'].includes(u.durum) && ['iyi', 'karisik', 'gergin'].includes(u.iliski) && ['iyilesiyor', 'ayni', 'kotulesiyor'].includes(u.yon));
    for (const l of [u.ic, u.dis, u.turkiye]) { assert.ok(l.length, u.id); for (const [metin, ids] of l) { buyuk(metin); assert.ok(ids.length); ids.forEach(kanit); } }
    for (const s of u.senaryolar) { assert.ok(s.destek.length && s.karsi.length && s.gosterge.length, `${u.id} ${s.id}`); for (const [id, neden] of [...s.destek, ...s.karsi]) { kanit(id); buyuk(neden); } [s.baslik, s.anlatim, s.etki, ...s.gosterge].forEach(buyuk); }
    [u.ad, u.yonetim, u.durumNeden, u.iliskiNeden, u.ozet, u.etki, u.oneri, u.soru, u.secim.ad, u.secim.metin].forEach(buyuk);
    assert.ok(u.bitis > siyaset.guncelleme);
    if (u.grafik) { kanit(u.grafik.kaynak); assert.ok(['yuzde', 'sandalye'].includes(u.grafik.birim)); if (u.grafik.birim === 'yuzde') assert.ok(u.grafik.satir.reduce((t, [, n]) => t + n, 0) <= 100.5, u.id); }
  }
  for (const t of siyaset.takvim) { kanit(t.kaynak); buyuk(t.metin); assert.match(t.tarih, /^\d{4}-\d{2}(-\d{2})?$/); if (t.ulke) assert.ok(idler.has(t.ulke), t.ulke); }
  for (const b of siyaset.bakis) b.ulkeler.forEach((id) => assert.ok(idler.has(id), id));
  for (const k of Object.values(siyaset.kanitlar)) { assert.ok(k.url.startsWith('https://')); buyuk(k.ad); }
});

test('Siyaset süzgeci: ülkenin siyaseti alınır; spor, kutlama ve uzak ülke seçimi alınmaz', () => {
  const p = (ajan, dil, baslik, ozet = '') => siyasetPuani({ kaynak: kaynak(ajan, dil), baslik, ozet }, ajanlar.find((a) => a.id === ajan).ulkeler);
  assert.ok(p('yunanistan', 'el', 'Δημοσκόπηση: Πρωτιά ΝΔ, μάχη για τη δεύτερη θέση') >= 5);
  assert.ok(p('lubnan', 'ar', 'الرئيس عون: تعديل الدستور غير وارد') >= 3);
  assert.ok(p('ukrayna', 'uk', 'Найближчим часом виборів не буде') >= 5);
  assert.equal(p('romanya', 'ro', 'Opoziția din Italia vrea alegeri. Ce arată sondajele'), 0);
  assert.equal(p('ermenistan', 'ru', 'Трамп заявил о фальсификации выборов в Конгресс'), 0);
  assert.equal(p('azerbaycan', 'en', 'Azerbaijani Parliament congratulates President Ilham Aliyev on his birthday'), 0);
  assert.equal(p('ermenistan', 'ru', 'Выборы нового главы ФФА'), 0);
  assert.equal(p('bulgaristan', 'bg', 'Времето утре: слънчево'), 0);
});

test('Çeviri denetimi: kişi adı karışırsa, yabancı sözcük kalırsa kabul edilmez', () => {
  const h = { kaynak: kaynak('azerbaycan', 'en'), baslik: 'Seyidov met Georgian Parliament Speaker Shalva Papuashvili', ozet: '' };
  assert.equal(kisilerTutuyorMu('Seyidov, Şalva Paşinyan ile görüştü', h), false);
  assert.equal(kisilerTutuyorMu('Seyidov, Şalva Papuaşvili ile görüştü', h), true);
  assert.equal(siyasetTemizle({ ilgili: true, tur: 'dis', ozet: 'Prezident, Gürcistan Meclis Başkanı ile görüştü.' }, h).ozet, '');
  assert.equal(siyasetTemizle({ ilgili: true, tur: 'dis', ozet: 'Seyidov, Gürcistan Meclis Başkanı Şalva Papuaşvili ile görüştü.' }, h).ozet, 'Seyidov, Gürcistan Meclis Başkanı Şalva Papuaşvili ile görüştü');
  assert.equal(siyasetTemizle({ ilgili: true, tur: 'dis', ozet: 'Gürcistan Meclis Başkanı Papuaşvili tarafına yönelik' }, h).ozet, '');
  assert.equal(siyasetTemizle({ ilgili: true, tur: 'dis', ozet: 'Bir kişi, meclis görüşmelerinin önemini vurguladı.' }, h).ozet, '');
  assert.equal(siyasetTemizle({ ilgili: true, tur: 'uydurma', ozet: '' }, h).tur, 'ic');
});

test('Kıbrıs haberi sözünü ettiği tarafa yazılır', () => {
  assert.equal(haberUlkesi('kibris', "Erhürman, hükûmeti kurma görevini İncirli'ye verdi", 'Kıbrıs (GKRY)'), 'kktc');
  assert.equal(haberUlkesi('kibris', 'AKEL adayını açıklayacak', 'KKTC'), 'gkry');
  assert.equal(haberUlkesi('kibris', 'Yeni görüşme yapılacak', 'KKTC'), 'kktc');
  assert.equal(haberUlkesi('irak', 'Meclis toplandı', 'Irak'), 'irak');
});

test('Ajan siyaset haberini bir kez okur; denetimden iki kez kalan haber sayfaya çıkmaz', async () => {
  const db = dbAc(':memory:'), a = ajanlar.find((x) => x.id === 'yunanistan'), en = kaynak('yunanistan', 'en');
  ekle(db, 1, en, 'Greek parliament debates electoral law before election'); ekle(db, 2, en, 'Government of Greece loses poll lead, opposition says'); ekle(db, 3, en, 'Greek football league results');
  assert.deepEqual(adaylar(db, a).map((x) => x.id).sort(), [1, 2]);
  let ceviri = 0;
  const secenek = { okuyucu: async ({ baslik }) => ({ ilgili: true, tur: 'ic', ozet: baslik.includes('debates') ? 'Yunanistan Meclisi seçim yasasını görüştü.' : 'Yunanistan hükûmeti anketlerde üstünlüğünü yitirdi.' }), cevir: async () => { ceviri++; return { baslik: 'Yunanistan hükûmeti anketlerde geride kaldı' }; }, denetle: async ({ cumle }) => ({ dogru: cumle.includes('yasasını') }) };
  assert.equal(await siyasetOku(db, a, secenek), 2);
  assert.equal(ceviri, 1);
  assert.equal(await siyasetOku(db, a, secenek), 0);
  const u = siyasetVerisi(db).ulkeler.find((x) => x.id === 'yunanistan');
  assert.deepEqual(u.haberler.map((x) => [x.ozet, x.tur]), [['Yunanistan Meclisi seçim yasasını görüştü', 'secim']]);
  assert.equal(db.prepare('SELECT durum FROM siyaset WHERE haber=2').get().durum, 'cevrilemedi');
  // Türkiye ve dünya ajanı komşu siyaseti okumaz.
  assert.equal(await siyasetOku(db, { ...a, id: 'dunya', ulkeler: null }, secenek), 0);
});

test('Takvim: geçmiş tarih düşer, kalan gün yerel güne göre hesaplanır; tahminler kendi süresiyle kaydedilir', () => {
  const db = dbAc(':memory:'), v = siyasetVerisi(db, new Date('2027-01-04T23:30:00+03:00'));
  assert.ok(v.takvim.every((t) => t.tarih >= '2027-01'));
  assert.equal(v.takvim.find((t) => t.tarih === '2027-01-05')?.kalan, 1);
  const t = siyasetTahminleri();
  assert.equal(t.length, 14);
  for (const x of t) { const u = siyaset.ulkeler.find((y) => `siyaset-${y.id}` === x.konu); assert.equal(new Date(Date.parse(x.verildi) + x.ufuk * 864e5).toISOString().slice(0, 10), u.bitis); assert.ok(x.senaryolar.every((s) => s.sablon)); }
  assert.deepEqual(SIYASET_TUR, ['ic', 'dis', 'secim']);
  assert.ok(kaynaklar.length);
});
