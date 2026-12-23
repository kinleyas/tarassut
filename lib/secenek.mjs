// Türkiye'nin seçenekleri: data/secenekler.json dosyasını arayüzün kullanacağı biçime çevirir.
import { readFileSync } from 'node:fs';
import { izdusum } from './izdusum.mjs';
import { anlasmalar } from './db.mjs';

export const secenekler = JSON.parse(readFileSync(new URL('../data/secenekler.json', import.meta.url), 'utf8'));
const kayit = new Map(anlasmalar.kayitlar.map((k) => [k.id, k]));
const dayanak = (l) => l.map((i) => ({ ad: kayit.get(i).ad, url: kayit.get(i).kaynak[0][1] }));
const { konular, ...ust } = secenekler;
export const arzVerisi = { ...ust, konular: Object.fromEntries(Object.entries(konular).map(([id, k]) => {
  const [x, y] = izdusum(...k.konum).map((v) => Math.round(v * 10) / 10);
  return [id, { ...k, konum: undefined, x, y,
    simdi: k.simdi.map(([is, kim, neden]) => ({ is, kim, neden })),
    senaryolar: Object.fromEntries(Object.entries(k.senaryolar).map(([s, v]) => [s, { ...v, dayanak: dayanak(v.dayanak), secenekler: v.secenekler.map(([ad, kazanc, risk]) => ({ ad, kazanc, risk })) }])) }];
})) };
