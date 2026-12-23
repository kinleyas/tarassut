// Tahmin karnesi: yayımlanan her tahmin saklanır, süresi dolunca gerçekleşen senaryo işaretlenir ve tahminin isabeti hesaplanır.
// Gerçekleşen senaryoyu yapay zekâ değil kullanıcı işaretler.
const GUN = 24 * 3600_000;
const gunu = (t) => new Date(Date.parse(t) + 3 * 3600_000).toISOString().slice(0, 10); // Türkiye saatiyle gün

// Hata puanı (Brier): her senaryo için (verilen olasılık - gerçekleşti mi)^2 toplamı.
// 0 kusursuzdur, 2 tamamen yanlıştır. 'hicbiri' işaretlenirse hiçbir senaryo gerçekleşmemiş sayılır.
export function hataPuani(liste, sonuc) {
  const t = liste.reduce((a, s) => a + s.olasilik, 0) || 1;
  return liste.reduce((a, s) => a + (s.olasilik / t - (s.sablon === sonuc ? 1 : 0)) ** 2, 0);
}
// Her senaryoya eşit olasılık veren bir tahminin aynı sonuçtaki hata puanı; karşılaştırma için.
export const esitPuan = (liste, sonuc) => hataPuani(liste.map((s) => ({ ...s, olasilik: 1 })), sonuc);
const enOlasi = (l) => l.reduce((a, s) => (s.olasilik > a.olasilik ? s : a));

// tahminler: [{ id, kaynak, konu, ad, soru, verildi, ufuk, senaryolar: [{sablon, baslik, olasilik, temel}] }]
// Yeni tahmin bir kez kaydedilir. Süresi dolmamış ve hâlâ geçerli olan tahminin "son" yüzdeleri güncellenir.
// Aynı gün içinde düzeltilen tahmin ayrı tahmin sayılmaz; eskisinin yerine geçer.
export function tahminKaydet(db, tahminler, simdi = new Date()) {
  const var_ = db.prepare('SELECT * FROM tahmin WHERE id=?'), ekle = db.prepare('INSERT INTO tahmin (id,kaynak,konu,ad,soru,verildi,bitis,ilk,son) VALUES (?,?,?,?,?,?,?,?,?)');
  const guncel = db.prepare('UPDATE tahmin SET son=?, ad=? WHERE id=?'), eski = db.prepare("SELECT * FROM tahmin WHERE kaynak=? AND konu=? AND id<>? AND yenilendi IS NULL");
  const sil = db.prepare('DELETE FROM tahmin WHERE id=?'), yenile = db.prepare('UPDATE tahmin SET yenilendi=? WHERE id=?');
  const kisa = (l, alan) => JSON.stringify(l.map((s) => ({ sablon: s.sablon, baslik: s.baslik, olasilik: s[alan] ?? s.olasilik })));
  for (const t of tahminler) {
    const x = var_.get(t.id);
    if (!x) {
      for (const e of eski.all(t.kaynak, t.konu, t.id)) {
        if (e.sonuc == null && gunu(e.verildi) === gunu(t.verildi)) sil.run(e.id); else yenile.run(t.verildi, e.id);
      }
      ekle.run(t.id, t.kaynak, t.konu, t.ad, t.soru, t.verildi, new Date(Date.parse(t.verildi) + t.ufuk * GUN).toISOString(), kisa(t.senaryolar, 'temel'), kisa(t.senaryolar, 'olasilik'));
    } else if (!x.yenilendi && x.bitis > simdi.toISOString()) guncel.run(kisa(t.senaryolar, 'olasilik'), t.ad, t.id);
  }
}

export function sonucYaz(db, id, sonuc, not = '') {
  const x = db.prepare('SELECT * FROM tahmin WHERE id=?').get(id);
  if (!x) return false;
  if (sonuc === null) { db.prepare('UPDATE tahmin SET sonuc=NULL, sonuc_not=NULL, isaretlendi=NULL WHERE id=?').run(id); return true; }
  if (sonuc !== 'hicbiri' && !JSON.parse(x.ilk).some((s) => s.sablon === sonuc)) return false;
  db.prepare('UPDATE tahmin SET sonuc=?, sonuc_not=?, isaretlendi=? WHERE id=?').run(sonuc, String(not ?? '').replace(/\s+/g, ' ').trim().slice(0, 300), new Date().toISOString(), id);
  return true;
}

const ort = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);
export function karneVerisi(db, simdi = new Date()) {
  const s = simdi.toISOString();
  const l = db.prepare('SELECT * FROM tahmin ORDER BY bitis, ad').all().map((x) => {
    const ilk = JSON.parse(x.ilk), son = JSON.parse(x.son);
    const p = x.sonuc && { ilk: hataPuani(ilk, x.sonuc), son: hataPuani(son, x.sonuc), esit: esitPuan(ilk, x.sonuc), tuttu: enOlasi(ilk).sablon === x.sonuc };
    return { id: x.id, kaynak: x.kaynak, konu: x.konu, ad: x.ad, soru: x.soru, verildi: x.verildi, bitis: x.bitis, doldu: x.bitis <= s, yenilendi: x.yenilendi, ilk, son, sonuc: x.sonuc, not: x.sonuc_not, isaretlendi: x.isaretlendi, puan: p };
  });
  const biten = l.filter((x) => x.puan);
  return {
    tahminler: l,
    ozet: {
      toplam: l.length, isaretli: biten.length, bekleyen: l.filter((x) => x.doldu && !x.sonuc).length,
      tuttu: biten.filter((x) => x.puan.tuttu).length,
      ilk: ort(biten.map((x) => x.puan.ilk)), son: ort(biten.map((x) => x.puan.son)), esit: ort(biten.map((x) => x.puan.esit)),
      ilkBitis: l.filter((x) => !x.doldu).map((x) => x.bitis).sort()[0] ?? null,
    },
  };
}
