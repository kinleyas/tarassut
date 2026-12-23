import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hareketHam, hareketCevir } from '../lib/harita.mjs';
import { SINIR } from '../lib/izdusum.mjs';

const senaryo = JSON.parse(readFileSync(new URL('../data/senaryo-claude.json', import.meta.url), 'utf8'));
const SISTEM = ['deniz', 'hava', 'kara', 'savunma', 'fuze', 'radar'];
const icinde = ([b, e]) => b > SINIR.bati && b < SINIR.dogu && e > SINIR.guney && e < SINIR.kuzey;
// Koordinatlar bilerek kabadır: en ince adım 0,05 derece.
const kaba = (v) => Math.abs(v * 20 - Math.round(v * 20)) < 1e-9;

test('Claude\'un yazdığı her senaryonun bir hareket şeması var', () => {
  for (const [konu, d] of Object.entries(senaryo.dosyalar)) {
    for (const s of d.senaryolar) assert.ok(hareketHam.konular[konu]?.senaryolar[s.sablon], `${konu}/${s.sablon} şeması yok`);
  }
});

test('Hareket öğeleri kurallara uyar: taraf, aşama, kaba koordinat, kısa ve büyük harfle başlayan ad', () => {
  for (const [konu, k] of Object.entries(hareketHam.konular)) {
    assert.ok(k.taraflar.mavi.startsWith('Türkiye'), `${konu}: mavi taraf Türkiye olmalı`);
    for (const [sablon, s] of Object.entries(k.senaryolar)) {
      const yer = `${konu}/${sablon}`;
      assert.ok(s.asamalar.length >= 2 && s.asamalar.length <= 4, yer);
      for (let i = 1; i <= s.asamalar.length; i++) assert.ok(s.ogeler.some((o) => o.asama === i), `${yer}: ${i}. aşama boş`);
      assert.ok(s.ogeler.some((o) => o.taraf === 'mavi'), `${yer}: Türkiye'nin hareketi yok`);
      for (const o of s.ogeler) {
        assert.ok(['mavi', 'kirmizi', 'risk'].includes(o.taraf), yer);
        assert.ok(/^\p{Lu}|^\d/u.test(o.ad) && o.ad.length <= 70, `${yer}: ${o.ad}`);
        const noktalar = o.tur === 'ok' ? o.yol : [o.merkez];
        if (o.tur === 'ok') {
          assert.ok(o.yol.length === 2 || o.yol.length === 3, yer);
          assert.ok(o.sistem ? SISTEM.includes(o.sistem) : ['diplomasi', 'lojistik'].includes(o.stil), `${yer}: ${o.ad}`);
        } else {
          assert.equal(o.tur, 'alan', yer);
          assert.ok(o.yaricap > 0 && o.yaricap <= 200, yer);
          if (o.sistem) assert.ok(SISTEM.includes(o.sistem), yer);
        }
        for (const n of noktalar) { assert.ok(icinde(n), `${yer}: ${n}`); assert.ok(n.every(kaba), `${yer}: ${n} çok ince`); }
      }
    }
  }
});

test('Kodlar aşama sırasıyla verilir ve bir senaryoda tekrar etmez', () => {
  const h = hareketCevir(hareketHam);
  for (const k of Object.values(h.konular)) {
    for (const s of Object.values(k.senaryolar)) {
      const kodlar = s.ogeler.map((o) => o.kod);
      assert.equal(new Set(kodlar).size, kodlar.length);
      assert.deepEqual(s.ogeler.map((o) => o.asama), [...s.ogeler.map((o) => o.asama)].sort((a, b) => a - b));
    }
  }
  const t = h.konular.gazze.senaryolar.tirmanma.ogeler;
  assert.deepEqual(t.map((o) => o.kod), ['R1', 'K1', 'K2', 'M1']);
});
