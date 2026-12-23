// UCDP'nin yıllık ülke toplamlarından data/ucdp-yillik.json dosyasını üretir. Yeni sürüm yılda bir kez, haziranda çıkar.
// Kullanım: node arac/ucdp-yillik.mjs OrganizedViolenceCYDataSet26_1.csv
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const hedef = new URL('../data/ucdp-yillik.json', import.meta.url);
if (!existsSync(hedef)) writeFileSync(hedef, '{"son":0,"ulkeler":{}}');
const { csvCoz, ULKE } = await import('../ucdp.mjs');
const l = csvCoz(readFileSync(process.argv[2], 'utf8')), ulkeler = {};
for (const x of l) if (ULKE[x.country]) (ulkeler[ULKE[x.country]] ??= {})[x.year] = Number(x.cumulative_total_deaths_in_orgvio_best);
const yillar = [...new Set(l.map((x) => Number(x.year)))], eksik = Object.values(ULKE).filter((u) => !ulkeler[u]);
if (eksik.length) throw new Error(`Veride bulunamayan ülke: ${eksik.join(', ')}`);
writeFileSync(hedef, JSON.stringify({ surum: l[0].Version, ilk: Math.min(...yillar), son: Math.max(...yillar), ulkeler }));
console.log(Object.keys(ulkeler).length, 'ülke,', Math.min(...yillar), '-', Math.max(...yillar));
