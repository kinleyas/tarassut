// Güvenilirlik puanı. Yapay zeka kullanılmaz: aynı girdi her zaman aynı puanı verir.
// Kaynak notu NATO'nun A-F ölçeği, bilgi notu 1-6 ölçeğidir.
export const AGIRLIK = { A: 0.6, B: 0.45, C: 0.3, D: 0.15, E: 0.05, F: 0.1 };
export const TAVAN = 95; // Açık kaynakla kesinlik iddia edilmez.
export const ACIKLAMA_TAVANI = 74; // Aynı açıklamayı çok kaynağın aktarması olayı teyit etmez.

/**
 * @param {{grup:string, not:string, ulke:string, tur:string, alinti?:string|null, kesinlik?:string}[]} haberler
 * @param {{celiski?:boolean, taraflar?:string[]}} ek
 */
export function puanla(haberler, { celiski = false, taraflar = [] } = {}) {
  // Aynı yayın grubu ya da aynı ajansı alıntılayanlar tek kaynaktır; en iyi not sayılır.
  const bagimsiz = new Map();
  for (const h of haberler) {
    const anahtar = h.alinti || h.grup;
    const w = AGIRLIK[h.not] ?? AGIRLIK.F;
    const eski = bagimsiz.get(anahtar);
    if (!eski || w > eski.w) bagimsiz.set(anahtar, { w, not: h.not, ulke: h.ulke, tur: h.tur });
  }
  const kaynaklar = [...bagimsiz.values()];
  const gerekce = [];
  if (!kaynaklar.length) return { puan: 0, kaynakNotu: 'F', bilgiNotu: 6, bagimsiz: 0, gerekce: ['Kaynak yok'] };

  let puan = 100 * (1 - kaynaklar.reduce((c, k) => c * (1 - k.w), 1));
  gerekce.push(`${haberler.length} haber, ${kaynaklar.length} bağımsız kaynak: ${Math.round(puan)}`);

  if (kaynaklar.some((k) => k.tur === 'resmî')) {
    puan += 8; gerekce.push('Resmî kurum yayını var: +8');
  }
  const iddia = haberler.filter((h) => h.kesinlik === 'iddia').length;
  const soylenti = haberler.filter((h) => h.kesinlik === 'soylenti').length;
  if (soylenti > haberler.length / 2) {
    puan *= 0.6; gerekce.push('Çoğu haber söylenti dili kullanıyor: ×0,6');
  } else if (iddia + soylenti > haberler.length / 2) {
    puan *= 0.8; gerekce.push('Çoğu haber tek tarafın açıklamasına dayanıyor: ×0,8');
  }
  // Yalnızca olayın tarafı olan tek bir ülkenin yayınları varsa teyit zayıftır.
  const ulkeler = new Set(kaynaklar.map((k) => k.ulke));
  if (ulkeler.size === 1 && taraflar.length > 1 && taraflar.includes([...ulkeler][0])) {
    puan *= 0.8; gerekce.push(`Yalnızca taraf ülke kaynakları (${[...ulkeler][0]}): ×0,8`);
  }
  if (iddia + soylenti > haberler.length / 2 && puan > ACIKLAMA_TAVANI) {
    puan = ACIKLAMA_TAVANI; gerekce.push(`Çoğu haber aynı tarafın açıklamasını aktardığı için puan en fazla ${ACIKLAMA_TAVANI} olur`);
  }
  if (celiski) { puan -= 20; gerekce.push('Kaynaklar çelişiyor: −20'); }

  puan = Math.max(1, Math.min(TAVAN, Math.round(puan)));
  const teyitli = kaynaklar.length >= 2 && ulkeler.size >= 2;
  const bilgiNotu = puan >= 75 && teyitli && !celiski ? 1 : puan >= 55 && kaynaklar.length >= 2 ? 2 : puan >= 35 ? 3 : puan >= 18 ? 4 : 5;
  const kaynakNotu = kaynaklar.reduce((e, k) => (k.w > e.w ? k : e)).not;
  return { puan, kaynakNotu, bilgiNotu, bagimsiz: kaynaklar.length, gerekce };
}

export const BILGI_ADI = { 1: 'Teyit edildi', 2: 'Muhtemelen doğru', 3: 'Doğru olabilir', 4: 'Şüpheli', 5: 'Zayıf', 6: 'Değerlendirilemedi' };
