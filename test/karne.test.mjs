import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dbAc } from '../lib/db.mjs';
import { hataPuani, esitPuan, tahminKaydet, sonucYaz, karneVerisi } from '../lib/karne.mjs';

const L = [{ sablon: 'durum', baslik: 'Sürer', olasilik: 60 }, { sablon: 'tirmanma', baslik: 'Tırmanır', olasilik: 30 }, { sablon: 'yumusama', baslik: 'Yumuşar', olasilik: 10 }];
const yakin = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('hata puanı: kusursuz 0, tamamen yanlış 2, eşit dağılım 1 - 1/n', () => {
  yakin(hataPuani([{ sablon: 'a', olasilik: 100 }, { sablon: 'b', olasilik: 0 }], 'a'), 0);
  yakin(hataPuani([{ sablon: 'a', olasilik: 100 }, { sablon: 'b', olasilik: 0 }], 'b'), 2);
  yakin(esitPuan(L, 'durum'), 2 / 3);
  // 0,4² + 0,3² + 0,1² = 0,26
  yakin(hataPuani(L, 'durum'), 0.26);
  // Hiçbiri: yalnızca verilen olasılıkların kareleri
  yakin(hataPuani(L, 'hicbiri'), 0.36 + 0.09 + 0.01);
});

const t = (id, verildi, l = L) => ({ id, kaynak: 'senaryo', konu: 'x', ad: 'Konu', soru: 'Soru?', verildi, ufuk: 30, senaryolar: l.map((s) => ({ ...s, temel: s.olasilik })) });

test('aynı gün düzeltilen tahmin yerine geçer, sonraki gün yazılan ayrı sayılır', () => {
  const db = dbAc(':memory:');
  tahminKaydet(db, [t('a', '2026-12-21T08:00:00Z')]);
  tahminKaydet(db, [t('b', '2026-12-21T10:00:00Z')]);
  assert.deepEqual(db.prepare('SELECT id FROM tahmin').all().map((x) => x.id), ['b']);
  tahminKaydet(db, [t('c', '2026-12-23T10:00:00Z')]);
  const l = db.prepare('SELECT id, yenilendi FROM tahmin ORDER BY id').all();
  assert.equal(l.length, 2);
  assert.equal(l[0].yenilendi, '2026-12-23T10:00:00Z');
  assert.equal(l[0].id, 'b');
});

test('son yüzdeler süre dolana kadar güncellenir, sonra donar', () => {
  const db = dbAc(':memory:');
  tahminKaydet(db, [t('a', '2026-12-01T08:00:00Z')], new Date('2026-12-05'));
  const yeni = L.map((s) => ({ ...s, temel: s.olasilik, olasilik: s.sablon === 'durum' ? 50 : s.sablon === 'tirmanma' ? 40 : 10 }));
  tahminKaydet(db, [{ ...t('a', '2026-12-01T08:00:00Z'), senaryolar: yeni }], new Date('2026-12-10'));
  assert.equal(JSON.parse(db.prepare('SELECT son FROM tahmin').get().son)[0].olasilik, 50);
  assert.equal(JSON.parse(db.prepare('SELECT ilk FROM tahmin').get().ilk)[0].olasilik, 60);
  tahminKaydet(db, [{ ...t('a', '2026-12-01T08:00:00Z'), senaryolar: L.map((s) => ({ ...s, temel: s.olasilik, olasilik: 5 })) }], new Date('2027-01-05'));
  assert.equal(JSON.parse(db.prepare('SELECT son FROM tahmin').get().son)[0].olasilik, 50);
});

test('sonuç yalnızca tahmindeki bir senaryo ya da "hiçbiri" olabilir; karne puanlar', () => {
  const db = dbAc(':memory:');
  tahminKaydet(db, [t('a', '2026-11-01T08:00:00Z')], new Date('2026-11-02'));
  assert.equal(sonucYaz(db, 'a', 'surpriz'), false);
  assert.equal(sonucYaz(db, 'yok', 'durum'), false);
  let k = karneVerisi(db, new Date('2026-12-21'));
  assert.equal(k.ozet.bekleyen, 1);
  assert.equal(sonucYaz(db, 'a', 'tirmanma', '  Sınır   olayı  '), true);
  k = karneVerisi(db, new Date('2026-12-21'));
  assert.equal(k.ozet.bekleyen, 0);
  assert.equal(k.ozet.isaretli, 1);
  assert.equal(k.ozet.tuttu, 0);
  // 0,6² + 0,7² + 0,1² = 0,86
  yakin(k.ozet.ilk, 0.36 + 0.49 + 0.01);
  assert.equal(k.tahminler[0].not, 'Sınır olayı');
  assert.equal(sonucYaz(db, 'a', null), true);
  assert.equal(karneVerisi(db, new Date('2026-12-21')).ozet.isaretli, 0);
});
