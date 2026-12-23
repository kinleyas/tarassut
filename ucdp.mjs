// Uppsala Çatışma Verileri Programı (UCDP): bölgede silahlı çatışmalarda ölenlerin aylık ve yıllık sayısı.
// Veri dosyaları herkese açıktır (CC BY 4.0). Yalnızca ülke ve ay toplamı tutulur; olayın koordinatı ve haber metni saklanmaz.
// Güven puanına ve senaryo yüzdelerine girmez.
import { readFileSync } from 'node:fs';

const yillik = JSON.parse(readFileSync(new URL('./data/ucdp-yillik.json', import.meta.url), 'utf8'));
export const SAYFA = 'https://ucdp.uu.se/downloads/';

// İzlenen ülkeler: UCDP'deki adı ve ekranda yazılan adı.
export const ULKE = { Turkey: 'Türkiye', Syria: 'Suriye', Iraq: 'Irak', Iran: 'İran', Israel: 'İsrail, Gazze ve Batı Şeria', Lebanon: 'Lübnan', Jordan: 'Ürdün', Egypt: 'Mısır', Libya: 'Libya', 'Yemen (North Yemen)': 'Yemen', 'Saudi Arabia': 'Suudi Arabistan', Kuwait: 'Kuveyt', 'United Arab Emirates': 'Birleşik Arap Emirlikleri', Qatar: 'Katar', Bahrain: 'Bahreyn', Oman: 'Umman',
  Ukraine: 'Ukrayna', 'Russia (Soviet Union)': 'Rusya', Moldova: 'Moldova', Romania: 'Romanya', Bulgaria: 'Bulgaristan', Greece: 'Yunanistan', Cyprus: 'Kıbrıs', Georgia: 'Gürcistan', Armenia: 'Ermenistan', Azerbaijan: 'Azerbaycan' };

const DEVLET = { ...ULKE, Israel: 'İsrail', 'United States of America': 'ABD', 'United Kingdom': 'Birleşik Krallık', Eritrea: 'Eritre' };
// UCDP başkenti elinde tutan tarafı hükûmet sayar. Bu yüzden veride "Yemen hükûmeti" diye geçen taraf Husilerdir.
const TARAF = { 'Government of Yemen (North Yemen)': 'Husiler', 'Forces of the Presidential Leadership Council': 'Yemen hükûmet güçleri (Başkanlık Konseyi)', ASTC: 'Güney Geçiş Konseyi', Hezbollah: 'Hizbullah', Hamas: 'Hamas', PIJ: 'İslami Cihat', PRC: 'Halk Direniş Komiteleri', PNA: 'Filistin Yönetimi', 'PFLP-GC': 'FHKC Genel Komutanlığı', PFLP: 'FHKC', Fatah: 'Fetih', 'The Popular Forces': 'Halk Güçleri (Gazze)', 'Rami Halas militia': 'Rami Halas milisleri',
  SDF: 'SDG', 'National Guard': "Süveyda'daki Ulusal Muhafızlar", IS: 'DEAŞ', AQAP: 'Arap Yarımadası El Kaidesi', 'Jaish al-Adl': 'Ceyşü\'l-Adl', PJAK: 'PJAK', PKK: 'PKK', KDPI: 'İran Kürdistan Demokrat Partisi', PAK: 'Kürdistan Özgürlük Partisi (PAK)', Komalah: 'Komala', 'Kataib Hezbollah': 'Hizbullah Tugayları (Irak)', Islah: 'Islah Partisi güçleri', NRF: 'Ulusal Direniş Güçleri (Yemen)' };
const bilinmeyen = (s) => /^XXX\d+$/.test(s);
export function tarafAd(s, ulke) {
  if (TARAF[s]) return TARAF[s];
  if (bilinmeyen(s)) return 'Kimliği belirlenemeyen silahlı kişiler';
  if (!s.startsWith('Government of ')) return s;
  const l = s.split(', ').map((x) => x.replace('Government of ', '')).map((x) => DEVLET[x] ?? x);
  // Kendi ülkesinde bir örgütle çatışan yönetim "hükûmet" diye anılır; ülkeler arası çatışmada ülke adı yeterlidir.
  return l.length === 1 && l[0] === ulke && ulke !== 'Türkiye' ? `${l[0]} hükûmeti` : l.join(' ve ');
}
export function catismaAd(x) {
  const devletler = [x.a, x.b].every((s) => s.startsWith('Government of ')), a = tarafAd(x.a, devletler ? null : x.ulke);
  if (x.b === 'Civilians') return `${a}: sivillere yönelik şiddet`;
  if (bilinmeyen(x.a) && bilinmeyen(x.b)) return 'Kimliği belirlenemeyen silahlı gruplar arasında';
  return `${a} ile ${tarafAd(x.b, devletler ? null : x.ulke)}`;
}

// Tırnak içinde virgül, satır sonu ve çift tırnak bulunabilen CSV.
export function csvCoz(t) {
  const l = []; let r = [], s = '', q = false;
  for (let i = t.charCodeAt(0) === 0xFEFF ? 1 : 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c !== '"') s += c; else if (t[i + 1] === '"') { s += '"'; i++; } else q = false; } else if (c === '"') q = true;
    else if (c === ',') { r.push(s); s = ''; } else if (c === '\n') { r.push(s.replace(/\r$/, '')); l.push(r); r = []; s = ''; } else s += c;
  }
  if (s || r.length) { r.push(s); l.push(r); }
  const h = l.shift() ?? [];
  return l.filter((x) => x.length > 1).map((x) => { if (x.length !== h.length) throw new Error('UCDP dosyası eksik veya bozuk'); return Object.fromEntries(h.map((k, i) => [k, x[i]])); });
}

// Dosya adı kapsadığı ayları söyler: v26_0_11 = Kasım 2026, v26_01_26_09 = Ocak-Eylül 2026.
export function dosyaBul(html) {
  const l = new Map();
  for (const [, ad, yil, ilk, , son] of html.matchAll(/candidateged\/(GEDEvent_v(\d\d)_(\d\d?)_(?:(\d\d)_)?(\d\d?)\.csv)/gi)) {
    const ay = (n) => `20${yil}-${String(Number(n)).padStart(2, '0')}`;
    l.set(ad, { ad, bas: ay(ilk === '0' ? son : ilk), bit: ay(son) });
  }
  return [...l.values()].sort((a, b) => a.bit.localeCompare(b.bit) || a.bas.localeCompare(b.bas));
}

const say = (x) => { const n = Number(x); if (!Number.isInteger(n) || n < 0) throw new Error('UCDP dosyasında geçersiz sayı'); return n; };
export const olayCoz = (l, d) => l.filter((x) => ULKE[x.country]).map((x) => {
  // Birkaç aya yayılan olay bittiği aya yazılır; dosyanın kapsamadığı aya taşan olay son aya alınır.
  const ay = x.date_end.slice(0, 7);
  return { id: say(x.id), ulke: ULKE[x.country], ay: ay > d.bit ? d.bit : ay, tur: say(x.type_of_violence), a: x.side_a, b: x.side_b, yer: x.adm_1, kesin: x.code_status === 'Clear' ? 1 : 0, iyi: say(x.best), dusuk: say(x.low), yuksek: say(x.high) };
});

// Yalnızca yeni çıkan dosya indirilir. Sayfadan kalkan dosyanın kayıtları silinir; üç aylık toplu sürüm aylık sürümlerin yerine geçer.
export async function ucdpTopla(db, getir) {
  const liste = dosyaBul(await getir(SAYFA));
  if (!liste.length) throw new Error('Veri dosyası bağlantısı bulunamadı');
  const var_ = new Set(db.prepare('SELECT ad FROM ucdpdosya').all().map((x) => x.ad)), yeni = [];
  for (const d of liste) if (!var_.has(d.ad)) { const l = olayCoz(csvCoz(await getir(`${SAYFA}candidateged/${d.ad}`, 180_000)), d); if (!l.length) throw new Error('UCDP dosyası boş'); yeni.push([d, l]); }
  const ekle = db.prepare('INSERT OR REPLACE INTO ucdp (id,ulke,ay,tur,a,b,yer,kesin,iyi,dusuk,yuksek,dosya) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
  db.exec('BEGIN');
  try {
    for (const { ad } of db.prepare('SELECT ad FROM ucdpdosya').all()) if (!liste.some((d) => d.ad === ad)) { db.prepare('DELETE FROM ucdp WHERE dosya=?').run(ad); db.prepare('DELETE FROM ucdpdosya WHERE ad=?').run(ad); }
    for (const [d, l] of yeni) {
      for (const x of l) ekle.run(x.id, x.ulke, x.ay, x.tur, x.a, x.b, x.yer, x.kesin, x.iyi, x.dusuk, x.yuksek, d.ad);
      db.prepare('INSERT OR REPLACE INTO ucdpdosya VALUES (?,?,?,?)').run(d.ad, d.bas, d.bit, new Date().toISOString());
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return db.prepare('SELECT COUNT(*) n FROM ucdp').get().n;
}

const sonrakiAy = (a) => { const [y, m] = a.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
export function ucdpVerisi(db) {
  const d = db.prepare('SELECT * FROM ucdpdosya ORDER BY bit').all();
  if (!d.length) return null;
  const son = d.at(-1).bit, ilk = d.map((x) => x.bas).sort()[0], aylar = [];
  for (let a = ilk; a <= son; a = sonrakiAy(a)) aylar.push(a);
  aylar.splice(0, aylar.length - 12);
  const yil = son.slice(0, 4), buYil = aylar.filter((a) => a.startsWith(yil)), son3 = aylar.slice(-3), gecen = yillik.son;
  const topla = (l, f) => l.reduce((t, x) => t + x[f], 0);
  const ulkeler = Object.values(ULKE).map((ad) => {
    const l = db.prepare('SELECT * FROM ucdp WHERE ulke=? AND ay>=?').all(ad, aylar[0]), y = l.filter((x) => x.ay.startsWith(yil));
    // UCDP'nin üç tahmini olay olay verilir; toplamda en düşük ile en yüksek yer değiştirebildiği için aralık baştan kurulur.
    const uc = ['iyi', 'dusuk', 'yuksek'].map((f) => topla(y, f)), taraf = new Map();
    for (const x of l.filter((z) => son3.includes(z.ay) && z.iyi)) { const k = catismaAd(x); taraf.set(k, (taraf.get(k) ?? 0) + x.iyi); }
    const kesinsiz = topla(y.filter((x) => !x.kesin), 'iyi');
    return { ad, aylar: aylar.map((ay) => { const z = l.filter((x) => x.ay === ay); return { ay, kesin: topla(z.filter((x) => x.kesin), 'iyi'), denet: topla(z.filter((x) => !x.kesin), 'iyi') }; }),
      yil: uc[0], enAz: Math.min(...uc), enCok: Math.max(...uc), denetOran: uc[0] ? kesinsiz / uc[0] : 0, gecen: yillik.ulkeler[ad]?.[gecen] ?? 0, yillar: Object.entries(yillik.ulkeler[ad] ?? {}).map(([k, n]) => ({ yil: Number(k), sayi: n })),
      taraflar: [...taraf].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ ad: k, sayi: n })),
      bolge: ad === ULKE.Israel ? { gazze: topla(y.filter((x) => x.yer === 'Gaza Strip'), 'iyi'), bati: topla(y.filter((x) => x.yer === 'West Bank'), 'iyi') } : null };
  });
  const sonSayi = (u) => u.aylar.at(-1).kesin + u.aylar.at(-1).denet, olan = ulkeler.filter((u) => u.yil || u.aylar.some((a) => a.kesin + a.denet));
  return { son, aylar, buYil, son3, yil, gecenYil: gecen, eklendi: d.map((x) => x.zaman).sort().at(-1), surumler: d.map((x) => x.ad.replace(/^GEDEvent_v|\.csv$/gi, '').replaceAll('_', '.')), yillikSurum: yillik.surum,
    ulkeler: olan.sort((a, b) => sonSayi(b) - sonSayi(a) || b.yil - a.yil), sifir: ulkeler.filter((u) => !olan.includes(u)).map((u) => u.ad).sort((a, b) => a.localeCompare(b, 'tr')) };
}
