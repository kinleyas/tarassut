// Harita noktaları: elle derlenen konumlar ve haberlerdeki yer adlarının yaklaşık yeri.
import { readFileSync } from 'node:fs';
import { izdusum, kmBirim } from './izdusum.mjs';
import { sade } from './sozluk.mjs';
import { anlasmalar } from './db.mjs';

const oku = (ad) => JSON.parse(readFileSync(new URL(`../data/${ad}`, import.meta.url), 'utf8'));
export const konumlar = oku('konumlar.json');
export const hareketHam = oku('hareket.json');
const yuvar = (v) => Math.round(v * 10) / 10;
const cevir = ([b, e]) => izdusum(b, e).map(yuvar);

// Kısa adlar (Şam, Aden) başka sözcüklerin başında da geçebildiği için tam sözcük aranır.
const yerler = oku('yerler.json').map(([adlar, b, e]) => [new RegExp(`(?:^|[^a-z])(?:${adlar.split('|').map((a) => (a.length <= 5 ? `${a}(?![a-z])` : a)).join('|')})`), cevir([b, e])]);
// Yeri modelin yazdığı ada göre bulur. Kaynak metinleri verilirse, yer onlarda da geçmiyorsa kullanılmaz.
export function yerBul(ad, metinler) {
  const t = sade(ad ?? '');
  let en = null;
  for (const [r, n] of yerler) { const i = t.search(r); if (i >= 0 && (!en || i < en.i)) en = { i, n, r }; }
  if (!en || (metinler && !metinler.some((m) => en.r.test(sade(m))))) return null;
  return en.n;
}

const kayit = new Map(anlasmalar.kayitlar.map((k) => [k.id, k]));
// Hareket şeması: her öğe aşamasına göre sıralanır ve tarafına göre kod alır (M1 mavi, K1 kırmızı, R1 risk).
const KOD = { mavi: 'M', kirmizi: 'K', risk: 'R' };
export function hareketCevir(h) {
  const konular = {};
  for (const [konu, k] of Object.entries(h.konular)) {
    konular[konu] = { taraflar: k.taraflar, senaryolar: {} };
    for (const [sablon, s] of Object.entries(k.senaryolar)) {
      const say = {};
      const ogeler = s.ogeler.map((o, i) => ({ o, i })).sort((a, b) => a.o.asama - b.o.asama || a.i - b.i).map(({ o }) => {
        const kod = `${KOD[o.taraf]}${(say[o.taraf] = (say[o.taraf] ?? 0) + 1)}`;
        return o.tur === 'ok' ? { ...o, kod, yol: o.yol.map(cevir) } : { ...o, kod, merkez: cevir(o.merkez), r: yuvar(kmBirim(o.yaricap, o.merkez[1])) };
      });
      konular[konu].senaryolar[sablon] = { asamalar: s.asamalar, ogeler };
    }
  }
  return { guncelleme: h.guncelleme, not: h.not, konular };
}
export const haritaVerisi = {
  guncelleme: konumlar.guncelleme,
  notlar: konumlar.notlar,
  hareket: hareketCevir(hareketHam),
  hatlar: konumlar.hatlar.map((h) => ({ ...h, noktalar: h.noktalar.map(cevir) })),
  konumlar: konumlar.konumlar.map(({ konum, yaricap, dayanak = [], kaynak = [], ...k }) => {
    const [x, y] = cevir(konum);
    return { ...k, x, y, r: yaricap ? yuvar(kmBirim(yaricap, konum[1])) : 0, kaynak: [...kaynak, ...dayanak.map((d) => [kayit.get(d).ad, kayit.get(d).kaynak[0][1]])] };
  }),
};
