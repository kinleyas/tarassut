import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const KOK = new URL('../data/', import.meta.url);
export const kaynaklar = JSON.parse(readFileSync(new URL('kaynaklar.json', KOK), 'utf8'));
export const kaynakBul = new Map(kaynaklar.map((k) => [k.id, k]));

export const anlasmalar = JSON.parse(readFileSync(new URL('anlasmalar.json', KOK), 'utf8'));
export const dosyalar = JSON.parse(readFileSync(new URL('dosyalar.json', KOK), 'utf8'));

export function dbAc(yol = new URL('haberler.db', KOK)) {
  const db = new DatabaseSync(yol);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS haber (
      id INTEGER PRIMARY KEY, kaynak TEXT NOT NULL, url TEXT NOT NULL UNIQUE, baslik TEXT NOT NULL, ozet TEXT,
      tarih TEXT NOT NULL, alindi TEXT NOT NULL, alinti TEXT,
      durum TEXT NOT NULL,            -- elendi | bekliyor | islendi | hata
      deneme INTEGER NOT NULL DEFAULT 0,
      bilgi TEXT,                     -- ayıklayıcı ajanın JSON çıktısı
      olay INTEGER REFERENCES olay(id)
    );
    CREATE INDEX IF NOT EXISTS haber_durum ON haber(durum, tarih);
    CREATE INDEX IF NOT EXISTS haber_olay ON haber(olay);
    CREATE INDEX IF NOT EXISTS haber_kaynak ON haber(kaynak, alindi);
    CREATE TABLE IF NOT EXISTS olay (
      id INTEGER PRIMARY KEY, tur TEXT NOT NULL, ozet TEXT NOT NULL, yer TEXT, ulkeler TEXT NOT NULL, bolgede INTEGER NOT NULL,
      ilk TEXT NOT NULL, son TEXT NOT NULL, puan INTEGER, puanlama TEXT, celiski TEXT, celiski_adet INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS olay_son ON olay(son);
    CREATE TABLE IF NOT EXISTS tarama (kaynak TEXT PRIMARY KEY, zaman TEXT, durum TEXT, adet INTEGER, hata TEXT);
    -- Art arda yanıt vermeyen kaynak; yanıt verince satır silinir.
    CREATE TABLE IF NOT EXISTS aksama (kaynak TEXT PRIMARY KEY, adet INTEGER NOT NULL, ilk TEXT NOT NULL);
    -- Ülke ajanları: son tur, kaç tur çalıştığı, bulduğu yeni haber, okuduğu haber, sırada kalan, model açık mıydı, süre (saniye).
    CREATE TABLE IF NOT EXISTS ajan (id TEXT PRIMARY KEY, son TEXT NOT NULL, tur INTEGER NOT NULL, yeni INTEGER NOT NULL, okunan INTEGER NOT NULL, bekleyen INTEGER NOT NULL, model INTEGER NOT NULL, sure INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ajanrapor (ajan TEXT PRIMARY KEY, zaman TEXT NOT NULL, icerik TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gorus (olay INTEGER PRIMARY KEY, karar TEXT NOT NULL, zaman TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gunluk (gun TEXT PRIMARY KEY, zaman TEXT NOT NULL, icerik TEXT NOT NULL);
    -- Eski senaryolar silinmez; ileride gerçekleşenle karşılaştırılacak.
    CREATE TABLE IF NOT EXISTS senaryo (dosya TEXT NOT NULL, yazar TEXT NOT NULL, gun TEXT NOT NULL, zaman TEXT NOT NULL, icerik TEXT NOT NULL, PRIMARY KEY (dosya, yazar, gun));
    -- Yerel modelin kararı: olay, konunun hangi senaryosunu güçlendiriyor? surum, kararın verildiği senaryo metninin zamanıdır.
    CREATE TABLE IF NOT EXISTS yon (olay INTEGER NOT NULL, dosya TEXT NOT NULL, surum TEXT NOT NULL, secim TEXT NOT NULL, gerekce TEXT, model TEXT NOT NULL, zaman TEXT NOT NULL, PRIMARY KEY (olay, dosya, surum));
    -- Sosyal medya iletileri bir hafta sonra silinir. hesap: data/sosyal.json kimliği ya da 'mastodon'; yazanın adı saklanmaz.
    CREATE TABLE IF NOT EXISTS ileti (
      id INTEGER PRIMARY KEY, hesap TEXT NOT NULL, url TEXT NOT NULL UNIQUE, metin TEXT NOT NULL, tarih TEXT NOT NULL, paylasim INTEGER NOT NULL DEFAULT 0,
      durum TEXT NOT NULL, bilgi TEXT, olay INTEGER, bakilan TEXT
    );
    CREATE INDEX IF NOT EXISTS ileti_durum ON ileti(durum, tarih);
    -- Etiket başına günlük toplam sayı; kişi bilgisi içermez.
    CREATE TABLE IF NOT EXISTS gundem (etiket TEXT NOT NULL, gun TEXT NOT NULL, hesap INTEGER NOT NULL, ileti INTEGER NOT NULL, PRIMARY KEY (etiket, gun));
    -- X ücretlidir: hesap numaraları bir kez sorulur, her gün okunan ileti sayısı tutulur.
    CREATE TABLE IF NOT EXISTS xhesap (ad TEXT PRIMARY KEY, id TEXT NOT NULL, bakildi TEXT);
    CREATE TABLE IF NOT EXISTS xsayac (gun TEXT PRIMARY KEY, okunan INTEGER NOT NULL);
    -- Siber haberler ve resmî kayıtlar. bolum: siber | kurum | yaptirim | silah | deniz | gazete | acik | sgb
    CREATE TABLE IF NOT EXISTS kayit (id INTEGER PRIMARY KEY, bolum TEXT NOT NULL, kaynak TEXT NOT NULL, url TEXT NOT NULL UNIQUE, baslik TEXT NOT NULL, metin TEXT, tarih TEXT NOT NULL, durum TEXT NOT NULL, bilgi TEXT);
    CREATE INDEX IF NOT EXISTS kayit_bolum ON kayit(bolum, durum, tarih);
    CREATE TABLE IF NOT EXISTS petrol (gun TEXT PRIMARY KEY, fiyat REAL NOT NULL);
    -- UCDP: olay başına yalnızca ülke, ay, taraflar ve can kaybı tahmini. kesin=0: UCDP kaydı hâlâ denetliyor.
    CREATE TABLE IF NOT EXISTS ucdp (id INTEGER PRIMARY KEY, ulke TEXT NOT NULL, ay TEXT NOT NULL, tur INTEGER NOT NULL, a TEXT NOT NULL, b TEXT NOT NULL, yer TEXT, kesin INTEGER NOT NULL, iyi INTEGER NOT NULL, dusuk INTEGER NOT NULL, yuksek INTEGER NOT NULL, dosya TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS ucdp_ulke ON ucdp(ulke, ay);
    CREATE TABLE IF NOT EXISTS ucdpdosya (ad TEXT PRIMARY KEY, bas TEXT NOT NULL, bit TEXT NOT NULL, zaman TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS soylem (dosya TEXT PRIMARY KEY, zaman TEXT NOT NULL, icerik TEXT NOT NULL);
    -- Komşu siyaseti: ülke ajanlarının okuduğu siyaset haberleri. durum: islendi | elendi | cevrilemedi | hata. tur: ic | dis | secim. ulke: data/siyaset.json kimliği.
    CREATE TABLE IF NOT EXISTS siyaset (haber INTEGER PRIMARY KEY, ajan TEXT NOT NULL, durum TEXT NOT NULL, ulke TEXT, tur TEXT, ozet TEXT NOT NULL, onem INTEGER NOT NULL, zaman TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS siyaset_ajan ON siyaset(ajan, durum);
    -- Tahmin karnesi: her yayımlanan tahmin bir kez kaydedilir. ilk: verildiği andaki yüzdeler; son: süre dolana kadar haberlerle güncellenen yüzdeler.
    -- sonuc: gerçekleşen senaryo ya da 'hicbiri'; kullanıcı işaretler.
    CREATE TABLE IF NOT EXISTS tahmin (id TEXT PRIMARY KEY, kaynak TEXT NOT NULL, konu TEXT NOT NULL, ad TEXT NOT NULL, soru TEXT NOT NULL, verildi TEXT NOT NULL, bitis TEXT NOT NULL,
      ilk TEXT NOT NULL, son TEXT NOT NULL, yenilendi TEXT, sonuc TEXT, sonuc_not TEXT, isaretlendi TEXT);
  `);
  // Eski veritabanlarına "eklendi" sütunu sonradan eklenir; eski kayıtlarda yayın tarihi kullanılır.
  if (!db.prepare('PRAGMA table_info(kayit)').all().some((c) => c.name === 'eklendi')) {
    db.exec('ALTER TABLE kayit ADD COLUMN eklendi TEXT; UPDATE kayit SET eklendi=tarih;');
  }
  return db;
}
