// Siber haberler ve resmî kayıtlar: topla -> oku (model) -> sekmelere ver.
// Yalnızca kurumların, güvenlik şirketlerinin ve basının herkese açık yayınları okunur. Hiçbir sistem taranmaz, hiçbir açık denenmez.
// Buradaki bilgiler güven puanına ve yüzdelere girmez.
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { dbAc } from './lib/db.mjs';
import { rssOku, duzMetin, guvenliUrl } from './lib/rss.mjs';
import { ekranYazi, adDuzelt, latinMi, sayilarTutuyorMu, adlarTutuyorMu, jaccard, kelimeler, kucuk } from './lib/sozluk.mjs';
import { aralik } from './senaryo.mjs';
import * as model from './lib/model.mjs';
import { ucdpTopla, ucdpVerisi, SAYFA as UCDP_SAYFA } from './ucdp.mjs';

export const siber = JSON.parse(readFileSync(new URL('./data/siber.json', import.meta.url), 'utf8'));
const SAAT = 3600_000, GUN = 24 * SAAT;
const SAKLA = { siber: 14, kurum: 30, yaptirim: 60, silah: 200, gazete: 60, acik: 30, sgb: 30, deniz: 400 }; // gün
const simdi = () => new Date().toISOString();
const once = (gun) => new Date(Date.now() - gun * GUN).toISOString();
const m = (x, n) => (typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, n) : '');

// Geçici kopmada bir kez daha denenir; sunucunun reddettiği istek yinelenmez.
const getir = (url, sure = 30_000) => tekGetir(url, sure).catch((e) => { if (/^HTTP /.test(e.message)) throw e; return tekGetir(url, sure); });
const tekGetir = async (url, sure) => {
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; OSINT-student-reader/0.1)' }, signal: AbortSignal.timeout(sure) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};

// Siber Güvenlik Başkanlığının bildirimleri (eski USOM). İlk paragraf özet olarak alınır.
export const sgbCoz = (j) => (j.models ?? []).filter((x) => /^tr-\d{2}-\d+$/.test(x.slug)).map((x) => {
  const p = [...String(x.desc).matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((y) => duzMetin(y[1])).find((y) => y.length > 30) ?? '';
  return { url: `https://siberguvenlik.gov.tr/guvenlik-bildirimleri/detay/${x.slug}`, baslik: duzMetin(x.title).replace(/^TR-\d+-\d+\s*\((.*)\)$/, '$1').trim(), metin: p.slice(0, 500),
    tarih: new Date(`${String(x.date).slice(0, 19).replace(' ', 'T')}+03:00`).toISOString(), bilgi: { cve: [...new Set(String(x.desc).match(/CVE-\d{4}-\d{4,}/g) ?? [])], onemli: /Duyuru/.test(x.title) } };
});

// Saldırılarda kullanıldığı kesinleşen açıkların ABD listesi (CISA KEV, CC0).
export const kevCoz = (j) => (j.vulnerabilities ?? []).filter((x) => /^CVE-\d{4}-\d+$/.test(x.cveID)).map((x) => ({
  url: `https://nvd.nist.gov/vuln/detail/${x.cveID}`, baslik: `${x.vendorProject} ${x.product}`, metin: m(x.shortDescription, 500), tarih: `${x.dateAdded}T12:00:00.000Z`,
  bilgi: { cve: x.cveID, uretici: m(x.vendorProject, 60), urun: m(x.product, 90), fidye: x.knownRansomwareCampaignUse === 'Known' },
}));

// CISA'nın kendi sitesi otomatik okumayı reddediyor (403). Aynı uyarılar kurumun resmî GitHub deposunda makine diliyle (CSAF) yayımlanır.
const CSAF = 'https://raw.githubusercontent.com/cisagov/CSAF/develop/csaf_files/';
export const csafListe = (csv, gun = 14, an = Date.now()) => [...csv.matchAll(/^"?(\d{4}\/[a-z0-9-]+\.json)"?,"?([\d:.TZ-]+)"?/gm)].map(([, yol, t]) => ({ yol, t: Date.parse(t) })).filter((x) => x.t > an - gun * GUN).sort((a, b) => b.t - a.t);
export function csafCoz(j) {
  const d = j.document, ozet = (d.notes ?? []).find((n) => n.category === 'summary')?.text ?? '', sektor = (d.notes ?? []).find((n) => /critical infrastructure sectors/i.test(n.title))?.text ?? '';
  const adres = (d.references ?? []).map((r) => r.url).find((u) => /^https:\/\/www\.cisa\.gov\/news-events\//.test(u)) ?? (d.references ?? []).find((r) => r.category === 'self')?.url;
  return { url: guvenliUrl(adres ?? ''), baslik: d.title, metin: [ozet, sektor && `Sectors: ${sektor}.`].filter(Boolean).join(' '), tarih: d.tracking?.initial_release_date };
}

// ABD Hazinesinin duyuru başlıkları kalıp sözlerden oluşur; model yerine sözlükle çevrilir.
const PROGRAM = [['İran', /Iran/i], ['Rusya', /Russia|Ukraine/i], ['Siber', /Cyber/i], ['Terörle mücadele', /Counter Terrorism/i], ['Suriye', /Syria/i], ['Lübnan', /Lebanon|Hizballah/i], ['Irak', /Iraq/i], ['Yemen', /Yemen/i], ['Belarus', /Belarus/i], ['Kitle imha silahları', /Non-?Proliferation/i], ['Balkanlar', /Balkan/i]];
const ISLEM = [['Listeye yeni adlar eklendi', /Designations?\b(?! (?:Removals?|Updates?))/i], ['Listeden ad çıkarıldı', /Removals?/i], ['Kayıtlar güncellendi', /Designations? Updates?|, Updates/i], ['Genel izin yayımlandı', /General Licen[cs]es?/i], ['Açıklama yayımlandı', /Frequently Asked|Guidance|Advisory|Alert/i]];
export const ofacCoz = (baslik) => ({ program: PROGRAM.filter(([, r]) => r.test(baslik)).map(([a]) => a), islem: ISLEM.filter(([, r]) => r.test(baslik)).map(([a]) => a) });

const ALICI = { israel: 'İsrail', greece: 'Yunanistan', turkey: 'Türkiye', 'türkiye': 'Türkiye', 'saudi arabia': 'Suudi Arabistan', 'united arab emirates': 'Birleşik Arap Emirlikleri', qatar: 'Katar', kuwait: 'Kuveyt', bahrain: 'Bahreyn', oman: 'Umman', iraq: 'Irak', jordan: 'Ürdün', egypt: 'Mısır', lebanon: 'Lübnan', cyprus: 'Güney Kıbrıs', romania: 'Romanya', bulgaria: 'Bulgaristan', poland: 'Polonya', ukraine: 'Ukrayna', pakistan: 'Pakistan', india: 'Hindistan', azerbaijan: 'Azerbaycan', armenia: 'Ermenistan', georgia: 'Gürcistan', germany: 'Almanya', france: 'Fransa', italy: 'İtalya', morocco: 'Fas', moldova: 'Moldova' };
export function silahCoz(metin) {
  const t = metin.replace(/<[^>]+>/g, ' ');
  const alici = m(t.match(/Prospective Purchaser:\s*([^\n]+)/)?.[1] ?? '', 80).replace(/^(The )?(Government|Republic|State|Kingdom|Hashemite Kingdom|Arab Republic) of (the )?/i, '').replace(/[.;,]$/, '');
  const [, tutar, birim] = t.match(/TOTAL[\s.*]*\$\s*([\d.,]+)\s*(million|billion)/i) ?? [];
  const urun = m(t.match(/POLICY JUSTIFICATION\s+[^\n]*?(?:--|—|–)([\s\S]{3,160}?)\n\s*\n?\s*(?:The |This )/i)?.[1] ?? '', 160);
  const ulke = Object.entries(ALICI).find(([k]) => alici.toLowerCase().includes(k))?.[1] ?? null;
  return { ulke, urun: urun.replace(/\s*--\s*/g, ': '), tutar: tutar ? `${Number(tutar.replace(/,/g, '')).toLocaleString('tr-TR')} ${/b/i.test(birim) ? 'milyar' : 'milyon'} dolar` : '' };
}

const BOLGE_AD = [['Red Sea', 'Kızıldeniz'], ['Bab el Mandeb Strait', 'Babülmendep Boğazı'], ['Gulf of Aden', 'Aden Körfezi'], ['Arabian Sea', 'Umman Denizi'], ['Somali Basin', 'Somali açıkları'], ['Black Sea', 'Karadeniz'], ['Sea of Azov', 'Azak Denizi'], ['Persian Gulf', 'Basra Körfezi'], ['Strait of Hormuz', 'Hürmüz Boğazı'], ['Gulf of Oman', 'Umman Körfezi'], ['Mediterranean', 'Akdeniz'], ['Indian Ocean', 'Hint Okyanusu']];
const TEHDIT = [[/Houthi Attacks/i, 'Husilerin ticari gemilere saldırıları'], [/Military Combat/i, 'Askerî çatışma'], [/Iranian Attacks/i, "İran'ın ticari gemilere saldırıları"], [/Iranian Illegal/i, "İran'ın gemi durdurması ve el koyması"], [/Piracy/i, 'Korsanlık, silahlı soygun ve fidye için adam kaçırma'], [/GPS|GNSS/i, 'GPS bozulması'], [/Mine/i, 'Deniz mayını tehlikesi']];
export const denizCoz = (html) => [...html.matchAll(/<tr>\s*<td[\s\S]*?<\/tr>/g)].map(([r]) => {
  const [baslik, durum, bas, son] = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => duzMetin(x[1])), yol = r.match(/href="(\/msci\/[^"]+)"/)?.[1];
  const gun = (s) => { const g = s?.match(/^(\d\d)\/(\d\d)\/(\d{4})/); return g ? `${g[3]}-${g[1]}-${g[2]}` : null; };
  const bolge = BOLGE_AD.filter(([e]) => baslik.includes(e)).map(([, t]) => t);
  return { etkin: durum === 'Active', url: yol && guvenliUrl(`https://www.maritime.dot.gov${yol}`), baslik, bolge, tehdit: TEHDIT.find(([k]) => k.test(baslik))?.[1] ?? null, bas: gun(bas), son: gun(son) };
}).filter((x) => x.etkin && x.url && x.bas && x.bolge.length);

const AY = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
// EIA'nın haftalık tablosu: her satır pazartesiden cumaya beş fiyat içerir.
export function petrolCoz(html) {
  const l = [];
  for (const [, s] of html.matchAll(/<tr>([\s\S]*?)<\/tr>/gi)) {
    const h = [...s.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => duzMetin(x[1])), t = h[0]?.match(/^(\d{4}) (\w{3})-\s*(\d+) to/);
    if (t && h.length >= 6) h.slice(1, 6).forEach((f, i) => { if (/^\d+\.\d+$/.test(f)) l.push({ gun: new Date(Date.UTC(t[1], AY[t[2]], Number(t[3]) + i)).toISOString().slice(0, 10), fiyat: Number(f) }); });
  }
  return l;
}

const GAZETE = /milletlerarası|andlaşma|mutabakat|savunma|asker[iî]|silahlı|\bsilah|siber|sınır güven|hudut|milli güvenlik|millî güvenlik|nükleer|kıta sahanlığı|deniz yetki|yaptırım|tezkere|jandarma|sahil güvenlik|terör|mühimmat|büyükelçi|(cumhuriyeti|krallığı|devleti) hükümeti|(cumhuriyeti|krallığı|devleti) hükûmeti/;
const GAZETE_DISI = /vekâlet et|vekalet et|para ceza|sosyal güvenlik|iş sağlığı|gıda güven|özel güvenlik|finansman anlaşması|üniversite/;
export function gazeteCoz(html) {
  const l = []; let bolum = '';
  for (const x of html.matchAll(/class="html-subtitle"[^>]*>([\s\S]*?)<\/div>|class="fihrist-item[^>]*>\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    if (x[1] !== undefined) { bolum = duzMetin(x[1]); continue; }
    const baslik = duzMetin(x[3]).replace(/^[–\-\s]+/, ''), k = kucuk(baslik), url = guvenliUrl(x[2]);
    if (url && !GAZETE_DISI.test(k) && (GAZETE.test(k) || /ANDLAŞMA|BÜYÜK MİLLET MECLİSİ|TBMM/.test(bolum))) l.push({ url, baslik, bolum });
  }
  return l;
}

// Kurum açıklamaları modele gitmeden önce bölgeye göre süzülür; haftalık derlemeler ve günlük basın toplantıları alınmaz.
const BOLGE = /Ukrain|Russia|Crimea|Black Sea|Zaporizh|Türkiye|Turkey|Turkish|Cyprus|UNFICYP|Aegean|Greece|Syria|Golan|UNDOF|Leban|UNIFIL|Israel|Gaza|Palestin|West Bank|Middle East|Iran|Iraq|Yemen|Houthi|Taiz|Hudaydah|Red Sea|Hormuz|Armenia|Azerbaijan|Georgia\b|NATO|Libya|Bushehr/;
const DERLEME = /Daily Press Briefing|News in Brief|Threat Intelligence Report|Recap:|Weekly|Threat Source newsletter|Young People|Cancer/i;
export const alinirMi = (x, kurum) => !DERLEME.test(x.baslik) && (!kurum || BOLGE.test(`${x.baslik} ${x.metin ?? ''}`));
const UAEA_ULKE = { Ukraine: "Ukrayna'daki", Iran: "İran'daki", Syria: "Suriye'deki" };
// Ajansın numaralı açıklamalarının başlığı hep aynı kalıptadır, model gerekmez.
export const uaeaKalip = (baslik) => { const b = baslik.match(/^Update (\d+)\s*[–-]\s*IAEA Director General Statement on Situation in (\w+)/); return b && UAEA_ULKE[b[2]] ? `UAEA Başkanı, ${UAEA_ULKE[b[2]]} duruma ilişkin ${b[1]} numaralı açıklamasını yayımladı.` : null; };

const KURUM_AKIS = [
  ['bm', 'Birleşmiş Milletler', 'kurum', 'https://press.un.org/en/rss.xml'], ['bmhaber', 'BM Haber Merkezi', 'kurum', 'https://news.un.org/feed/subscribe/en/news/topic/peace-and-security/feed/rss.xml'],
  ['uaea', 'Uluslararası Atom Enerjisi Ajansı', 'kurum', 'https://www.iaea.org/feeds/topnews'], ['konsey', 'AB Konseyi', 'yaptirim', 'https://www.consilium.europa.eu/en/rss/pressreleases.ashx'],
];
const DIGER = [['sgb', 'Siber Güvenlik Başkanlığı', 'https://siberguvenlik.gov.tr/guvenlik-bildirimleri'], ['kev', 'CISA, kullanılan açıklar listesi', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog'], ['ofac', 'ABD Hazine Bakanlığı (OFAC)', 'https://ofac.treasury.gov/recent-actions'], ['silah', 'ABD Resmî Gazetesi (Federal Register)', 'https://www.federalregister.gov/'], ['deniz', 'ABD Denizcilik İdaresi (MARAD)', 'https://www.maritime.dot.gov/msci-advisories'], ['petrol', 'ABD Enerji Bilgi İdaresi (EIA)', 'https://www.eia.gov/dnav/pet/hist/RBRTED.htm'], ['gazete', 'T.C. Resmî Gazete', 'https://www.resmigazete.gov.tr/'], ['ucdp', 'Uppsala Çatışma Verileri Programı (UCDP)', UCDP_SAYFA]];
const AD = new Map([...siber.kaynaklar.map((k) => [k.id, k.ad]), ...KURUM_AKIS.map(([i, a]) => [i, a]), ...DIGER.map(([i, a]) => [i, a])]);

export async function topla(db) {
  const ekle = db.prepare('INSERT OR IGNORE INTO kayit (bolum,kaynak,url,baslik,metin,tarih,durum,bilgi,eklendi) VALUES (?,?,?,?,?,?,?,?,?)');
  const tarama = db.prepare('INSERT OR REPLACE INTO tarama VALUES (?,?,?,?,?)'), bak = db.prepare('SELECT * FROM tarama WHERE kaynak=?');
  for (const [b, g] of Object.entries(SAKLA)) db.prepare('DELETE FROM kayit WHERE bolum=? AND tarih<?').run(b, once(g));
  const yaz = (bolum, kaynak, l, durum) => { for (const x of l) { const t = Date.parse(x.tarih); if (x.url && x.baslik && t > Date.now() - SAKLA[bolum] * GUN) ekle.run(bolum, kaynak, x.url, m(x.baslik, 400), m(x.metin, 900), new Date(Math.min(t, Date.now())).toISOString(), durum ?? 'bekliyor', x.bilgi ? JSON.stringify(x.bilgi) : null, x.eklendi ?? simdi()); } return l.length; };
  // Büyük dosyalar sık sık indirilmez: son başarılı okumadan bu yana yeterli süre geçmediyse kaynak atlanır.
  const dene = (id, saat, is) => async () => {
    const e = bak.get(`k:${id}`);
    if (e?.durum === 'tamam' && Date.parse(e.zaman) > Date.now() - saat * SAAT) return;
    try { tarama.run(`k:${id}`, simdi(), 'tamam', await is(), null); } catch (h) { tarama.run(`k:${id}`, simdi(), 'hata', 0, String(h.cause?.code || h.message).slice(0, 200)); }
  };
  const isler = [
    dene('cisa', 6, async () => {
      const listeler = await Promise.all(['OT', 'IT'].map(async (t) => csafListe(await getir(`${CSAF}${t}/white/changes.csv`)).slice(0, 8).map((x) => `${CSAF}${t}/white/${x.yol}`)));
      const l = (await Promise.all(listeler.flat().map(async (u) => csafCoz(JSON.parse(await getir(u)))))).filter((x) => x.url && x.tarih);
      yaz('siber', 'cisa', l);
      return l.length;
    }),
    ...siber.kaynaklar.filter((k) => k.id !== 'cisa').map((k) => dene(k.id, 2, async () => { const l = rssOku(await getir(k.adres)); if (!l.length) throw new Error('Akış boş'); yaz('siber', k.id, l.slice(0, 15).map((x) => ({ ...x, metin: x.ozet })).filter((x) => alinirMi(x))); return l.length; })),
    ...KURUM_AKIS.map(([id, , bolum, adres]) => dene(id, 3, async () => {
      let l = rssOku((await getir(adres)).replace(/a10:updated/g, 'updated')).map((x) => ({ ...x, metin: x.ozet, tarih: x.tarih })).filter((x) => x.tarih);
      if (id === 'konsey') l = l.filter((x) => /sanction|restrictive measure/i.test(x.baslik));
      if (bolum === 'kurum') l = l.filter((x) => alinirMi(x, true));
      const n = l.length, hazir = l.filter((x) => uaeaKalip(x.baslik));
      yaz(bolum, id, hazir.map((x) => ({ ...x, bilgi: { ozet: uaeaKalip(x.baslik), kalip: true } })), 'islendi');
      yaz(bolum, id, l.filter((x) => !hazir.includes(x)));
      return n;
    })),
    dene('sgb', 2, async () => { let n = 0; for (const s of [1, 2, 3, 4]) n += yaz('sgb', 'sgb', sgbCoz(JSON.parse(await getir(`https://siberguvenlik.gov.tr/api/incident/index?language=tr&page=${s}`))), 'islendi'); return n; }),
    dene('kev', 6, async () => yaz('acik', 'kev', kevCoz(JSON.parse(await getir('https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json', 60_000))), 'islendi')),
    dene('ofac', 6, async () => yaz('yaptirim', 'ofac', rssOku((await getir('https://ofac.treasury.gov/recent-actions/index.xml', 60_000)).slice(0, 900_000)).map((x) => ({ ...x, metin: '', bilgi: ofacCoz(x.baslik) })).filter((x) => x.bilgi.program.length && x.bilgi.islem.length), 'islendi')),
    dene('silah', 12, async () => {
      const j = JSON.parse(await getir(`https://www.federalregister.gov/api/v1/documents.json?conditions%5Bterm%5D=%22Arms+Sales+Notification%22&conditions%5Bagencies%5D%5B%5D=defense-department&conditions%5Bpublication_date%5D%5Bgte%5D=${once(180).slice(0, 10)}&order=newest&per_page=100&fields%5B%5D=title&fields%5B%5D=publication_date&fields%5B%5D=html_url&fields%5B%5D=raw_text_url`));
      const var_ = db.prepare('SELECT 1 FROM kayit WHERE url=?'), yeni = (j.results ?? []).filter((x) => /^Arms Sales/i.test(x.title) && !var_.get(x.html_url)).slice(0, 60);
      // Bölge dışındaki satış da "elendi" olarak yazılır ki metni bir daha indirilmesin.
      await Promise.all(Array.from({ length: 5 }, async () => { while (yeni.length) { const x = yeni.shift(), b = silahCoz(await getir(x.raw_text_url)); yaz('silah', 'silah', [{ url: x.html_url, baslik: b.urun || x.title, tarih: `${x.publication_date}T12:00:00Z`, bilgi: b }], b.ulke && b.urun ? 'bekliyor' : 'elendi'); } }));
      return j.results?.length ?? 0;
    }),
    dene('deniz', 6, async () => {
      const l = denizCoz(await getir('https://www.maritime.dot.gov/msci-advisories'));
      if (!l.length) throw new Error('Uyarı listesi okunamadı');
      // Liste her seferinde baştan yazılır; daha önce görülen uyarı "yeni" sayılmasın diye ilk görülme zamanı korunur.
      const gorulen = new Map(db.prepare("SELECT url, eklendi FROM kayit WHERE bolum='deniz'").all().map((x) => [x.url, x.eklendi]));
      db.prepare("DELETE FROM kayit WHERE bolum='deniz'").run();
      return yaz('deniz', 'deniz', l.map((x) => ({ url: x.url, baslik: x.baslik, tarih: `${x.bas}T12:00:00Z`, bilgi: x, eklendi: gorulen.get(x.url) })), 'islendi');
    }),
    dene('petrol', 12, async () => {
      const l = petrolCoz(await getir('https://www.eia.gov/dnav/pet/hist/RBRTED.htm')).slice(-130), p = db.prepare('INSERT OR REPLACE INTO petrol VALUES (?,?)');
      if (!l.length) throw new Error('Fiyat tablosu okunamadı');
      for (const x of l) p.run(x.gun, x.fiyat);
      return l.length;
    }),
    dene('ucdp', 12, () => ucdpTopla(db, getir)),
    dene('gazete', 3, async () => {
      let n = 0;
      for (let i = 0; i < 21; i++) {
        const gun = new Date(Date.now() + 3 * SAAT - i * GUN).toISOString().slice(0, 10);
        if (i > 1 && bak.get(`rg:${gun}`)) continue;
        const l = gazeteCoz(await getir(`https://www.resmigazete.gov.tr/fihrist?tarih=${gun}`));
        n += yaz('gazete', 'gazete', l.map((x) => ({ url: x.url, baslik: x.baslik, tarih: `${gun}T00:00:00+03:00`, bilgi: { bolum: x.bolum } })), 'islendi');
        tarama.run(`rg:${gun}`, simdi(), 'tamam', l.length, null);
      }
      return n;
    }),
  ];
  await Promise.all(Array.from({ length: 6 }, async () => { while (isler.length) await isler.shift()(); }));
}

const SIBER_TUR = ['saldiri', 'casusluk', 'suc', 'acik', 'onlem', 'politika'];
// Model çıktısı da güvenilmez: kaynakta olmayan sayı veya ülke içeren özet kullanılmaz.
// Çevrilmeden kalan genel İngilizce sözcük varsa özet yenilenir. Kurum ve ürün adları bu listede yoktur.
const INGILIZCE = /\b(hackers?|researchers?|cybersecurity|malware|wiper|kernel|the|with|from|and|aid|firm|zero-click|use-after-free|pull request)\b/i;
// Haberde İran veya Rusya izi yoksa modelin o konuya bağlaması kabul edilmez.
const KONU_IZI = { iran: /Iran|IRGC|Tehran|İran/, rusya: /Russia|\bFSB\b|\bGRU\b|\bSVR\b|Kremlin|Moscow|Ukrain|Blizzard|Sandworm|APT28|APT29|Росі|Украї|російськ/ };
export function kayitTemizle(b, x) {
  const kaynak = `${x.baslik} ${x.metin ?? ''}`, harf = kaynak.match(/\p{L}/gu) ?? [], latin = harf.filter((h) => /\p{Script=Latin}/u.test(h)).length / (harf.length || 1) > 0.7;
  const ozet = adDuzelt(m(b?.ozet, 320));
  const gecerli = ozet.length > 15 && !/buçuk|[bcçdgğhjlpvfy]\.$|[dt][iıuü]k\.$/.test(ozet) && !INGILIZCE.test(ozet) && !/^(Metin|Metinde|Bu metin)\b/.test(ozet) && latinMi(ozet) && sayilarTutuyorMu(ozet, kaynak) && (!latin || adlarTutuyorMu(ozet, kaynak));
  return { ilgili: b?.ilgili === true, tur: SIBER_TUR.includes(b?.tur) ? b.tur : null, konu: siber.konular.some((k) => k.id === b?.konu) && (KONU_IZI[b.konu]?.test(kaynak) ?? true) ? b.konu : null, ozet: gecerli ? ozet : '' };
}

export async function oku(db, { azami = Number(process.env.KAYIT_AZAMI) || 90, ilerleme = () => {}, okuyucu = model.kayitOku, cevir = model.cevir, urunCevir = model.urunCevir } = {}) {
  const l = db.prepare("SELECT * FROM kayit WHERE durum='bekliyor' ORDER BY tarih DESC LIMIT ?").all(azami), yaz = db.prepare('UPDATE kayit SET durum=?, bilgi=? WHERE id=?');
  for (const [i, x] of l.entries()) {
    ilerleme(i + 1, l.length);
    try {
      if (x.bolum === 'silah') {
        const b = JSON.parse(x.bilgi), t = adDuzelt(m(await urunCevir(b.urun), 160)).replace(/\.$/, '');
        yaz.run('islendi', JSON.stringify({ ...b, urunTr: t && latinMi(t) && sayilarTutuyorMu(t, b.urun) ? t : '' }), x.id);
        continue;
      }
      const kaynakAd = AD.get(x.kaynak) ?? x.kaynak;
      const b = kayitTemizle(await okuyucu({ bolum: x.bolum === 'siber' ? 'siber' : 'kurum', kaynakAd, baslik: x.baslik, metin: x.metin, konular: siber.konular }), x);
      // Özet denetimden kalırsa yalnızca çeviri için bir kez daha sorulur.
      if (b.ilgili && !b.ozet) b.ozet = kayitTemizle({ ozet: await cevir({ kaynakAd, baslik: x.baslik, ozet: x.metin }) }, x).ozet;
      yaz.run(b.ilgili ? 'islendi' : 'elendi', JSON.stringify(b), x.id);
    } catch (e) {
      if (e.cause?.code === 'ECONNREFUSED') throw e;
      yaz.run('hata', null, x.id); console.error(`Kayıt okunamadı (${x.id}): ${e.message}`);
    }
  }
  return l.length;
}

// Aynı olayı yazan kaynaklar tek maddede toplanır.
const CVE = /CVE-\d{4}-\d{4,}/g;
export function haberKumele(l) {
  const k = [];
  for (const x of l) {
    const s = kelimeler(x.ozet || x.ozgun), cve = new Set(x.ozgun.match(CVE) ?? []);
    const e = k.find((y) => (y.kaynaklar.every((z) => z.url !== x.url)) && (jaccard(y.s, s) >= 0.42 || [...cve].some((c) => y.cve.has(c))));
    const kaynak = { ad: x.kaynak, tur: x.kaynakTur, url: x.url };
    if (e) { if (!e.kaynaklar.some((z) => z.ad === kaynak.ad)) e.kaynaklar.push(kaynak); e.konu ??= x.konu; } else k.push({ ...x, s, cve, kaynaklar: [kaynak] });
  }
  return k.map(({ s, cve, url, kaynak, kaynakTur, ...x }) => x);
}

const urunYaz = (s) => s.replace(/^Multiple Products$/, '(birden çok ürün)').replace(/^Multiple Firewalls$/, '(birden çok güvenlik duvarı)').replace(/ and /g, ' ve ');
const taramaBul = (db) => { const t = new Map(db.prepare("SELECT * FROM tarama WHERE kaynak LIKE 'k:%'").all().map((x) => [x.kaynak.slice(2), x])); return (id) => t.get(id) ?? null; };
const yaptirimlar = (db) => db.prepare("SELECT * FROM kayit WHERE bolum='yaptirim' AND durum='islendi' ORDER BY tarih DESC").all().map((x) => { const b = x.kaynak === 'ofac' ? ofacCoz(x.baslik) : JSON.parse(x.bilgi); return { kaynak: AD.get(x.kaynak), url: x.url, tarih: x.tarih, ozgun: x.baslik, ...(x.kaynak === 'ofac' ? { program: b.program, islem: b.islem } : { ozet: ekranYazi(b.ozet) }), siber: x.kaynak === 'ofac' ? b.program.includes('Siber') : /cyber/i.test(x.baslik) }; });

export function siberVerisi(db) {
  const t = taramaBul(db), kanit = ([id, neden]) => ({ ...siber.kanitlar[id], neden }), kay = new Map(siber.kaynaklar.map((k) => [k.id, k]));
  const haberler = haberKumele(db.prepare("SELECT * FROM kayit WHERE bolum='siber' AND durum='islendi' AND tarih>=? ORDER BY tarih DESC").all(once(7)).map((x) => { const b = JSON.parse(x.bilgi); return { ozet: ekranYazi(b.ozet), ozgun: x.baslik, tur: b.tur, konu: b.konu, tarih: x.tarih, url: x.url, kaynak: AD.get(x.kaynak), kaynakTur: kay.get(x.kaynak)?.tur }; }));
  const sgb = db.prepare("SELECT * FROM kayit WHERE bolum='sgb' ORDER BY tarih DESC").all().map((x) => ({ ...x, b: JSON.parse(x.bilgi) }));
  const acik = new Map();
  for (const x of db.prepare("SELECT * FROM kayit WHERE bolum='acik' AND tarih>=? ORDER BY tarih DESC").all(once(14))) {
    const b = JSON.parse(x.bilgi), a = x.baslik.toLowerCase();
    if (!acik.has(a)) acik.set(a, { uretici: b.uretici, urun: urunYaz(b.urun), tarih: x.tarih, fidye: false, cve: [], duyuru: null });
    const k = acik.get(a), d = sgb.find((s) => s.b.cve.includes(b.cve));
    k.cve.push({ ad: b.cve, url: x.url }); k.fidye ||= b.fidye;
    if (d) k.duyuru ??= { ad: d.baslik, url: d.url };
  }
  return {
    yazar: siber.yazar, guncelleme: siber.guncelleme, ufuk: siber.ufuk,
    konular: siber.konular.map((k) => ({ ...k, senaryolar: k.senaryolar.map((s) => ({ ...s, aralik: aralik(s.olasilik), destek: s.destek.map(kanit), karsi: s.karsi.map(kanit) })), secenekler: k.secenekler.map(([ad, kazanc, risk]) => ({ ad, kazanc, risk })), simdi: k.simdi.map(([is, kim, neden]) => ({ is, kim, neden })) })),
    aktorler: siber.aktorler.map((a) => ({ ...a, kanit: a.kanit.map((i) => siber.kanitlar[i]) })), haberler, aciklar: [...acik.values()],
    sgb: { hafta: sgb.filter((x) => x.tarih >= once(7)).length, onemli: sgb.filter((x) => x.b.onemli && x.tarih >= once(14)).map((x) => ({ baslik: ekranYazi(x.baslik), metin: ekranYazi(x.metin), url: x.url, tarih: x.tarih })) },
    yaptirimlar: yaptirimlar(db).filter((x) => x.siber), bekleyen: db.prepare("SELECT COUNT(*) n FROM kayit WHERE durum='bekliyor' AND bolum='siber'").get().n,
    zaman: siber.kaynaklar.map((k) => t(k.id)?.zaman).filter(Boolean).sort().at(-1) ?? null,
    kaynaklar: [...siber.kaynaklar.map((k) => ({ ad: k.ad, ulke: k.ulke, tur: k.tur, sayfa: new URL(k.adres).origin, tarama: t(k.id) })), ...DIGER.slice(0, 2).map(([id, ad, sayfa], i) => ({ ad, ulke: i ? 'ABD' : 'Türkiye', tur: 'Kurum', sayfa, tarama: t(id) }))],
  };
}

export function kayitVerisi(db) {
  const t = taramaBul(db), sec = (b) => db.prepare("SELECT * FROM kayit WHERE bolum=? AND durum='islendi' ORDER BY tarih DESC").all(b).map((x) => ({ ...x, b: JSON.parse(x.bilgi ?? '{}') }));
  const p = db.prepare('SELECT * FROM petrol ORDER BY gun').all(), son = p.at(-1), geri = (g) => son && p.filter((x) => x.gun <= new Date(Date.parse(son.gun) - g * GUN).toISOString().slice(0, 10)).at(-1);
  const yil = p.filter((x) => son && x.gun >= new Date(Date.parse(son.gun) - 90 * GUN).toISOString().slice(0, 10));
  const uc = (f) => (yil.length ? yil.reduce((a, b) => (f(b.fiyat, a.fiyat) ? b : a)) : null);
  return {
    kurum: haberKumele(sec('kurum').filter((x) => x.tarih >= once(14)).map((x) => ({ ozet: ekranYazi(x.b.ozet), ozgun: x.baslik, tarih: x.tarih, url: x.url, kaynak: AD.get(x.kaynak), konu: null, kalip: Boolean(x.b.kalip) }))),
    yaptirim: yaptirimlar(db).filter((x) => x.tarih >= once(45)),
    // Düzeltme bildirimi aynı satışı ikinci kez göstermesin.
    silah: sec('silah').filter((x, i, l) => l.findIndex((z) => z.b.ulke === x.b.ulke && z.b.urun === x.b.urun) === i).map((x) => ({ ulke: x.b.ulke, urun: x.b.urunTr || x.b.urun, ceviri: Boolean(x.b.urunTr), ozgun: x.b.urun, tutar: x.b.tutar, url: x.url, tarih: x.tarih })),
    deniz: sec('deniz').map((x) => ({ bolge: x.b.bolge, tehdit: x.b.tehdit ?? x.baslik, bas: x.b.bas, son: x.b.son, url: x.url })),
    petrol: son ? { son, hafta: geri(7), ay: geri(30), ucay: geri(90), yuksek: uc((a, b) => a > b), dusuk: uc((a, b) => a < b) } : null,
    ucdp: ucdpVerisi(db),
    gazete: sec('gazete').map((x) => ({ baslik: ekranYazi(x.baslik), bolum: x.b.bolum, url: x.url, tarih: x.tarih })),
    kaynaklar: [...KURUM_AKIS.map(([id, ad, , adres]) => ({ ad, sayfa: new URL(adres).origin, tarama: t(id) })), ...DIGER.slice(2).map(([id, ad, sayfa]) => ({ ad, sayfa, tarama: t(id) }))],
  };
}

export async function kayitGuncelle(db, { bildir = () => {}, modelVar = true } = {}) {
  bildir('Siber ve resmî kaynaklar taranıyor');
  await topla(db);
  if (modelVar) await oku(db, { ilerleme: (n, t) => bildir(`Siber haberler ve resmî kayıtlar okunuyor: ${n}/${t}`) });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const db = dbAc();
  await kayitGuncelle(db, { bildir: (s) => console.log(s), modelVar: process.argv[2] !== 'topla' && await model.modelHazirMi() });
  db.close();
}
