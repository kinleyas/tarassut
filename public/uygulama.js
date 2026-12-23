'use strict';
{
const $ = (id) => document.getElementById(id);
const TUR = { saldiri: 'Saldırı', catisma: 'Çatışma', anlasma: 'Anlaşma', tatbikat: 'Tatbikat', konuslanma: 'Konuşlanma', tedarik: 'Tedarik', demec: 'Demeç', diplomasi: 'Diplomasi', diger: 'Diğer' };
const KESINLIK = { iddia: 'tek tarafın açıklamasına dayanıyor', soylenti: 'adsız kaynağa dayanıyor' };
const SAYFA = 40;
let olaylar = [], gosterilen = SAYFA, durum = null;

// Dışarıdan gelen her metin textContent ile yazılır; HTML olarak yorumlanmaz.
function el(ad, ozellik = {}, ...cocuk) {
  const e = document.createElement(ad);
  for (const [k, v] of Object.entries(ozellik)) {
    if (v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'role') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...cocuk.filter((c) => c != null && c !== ''));
  return e;
}
// Tek başına duran her etiket büyük harfle başlar.
const bas = (s) => (s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s);
const saat = (t) => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const api = async (yol, govde) => {
  const r = await fetch(yol, govde === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(govde) });
  if (!r.ok) throw Object.assign(new Error(`Sunucu hatası (${r.status})`), { kod: r.status });
  return r.json();
};
const doldur = (secim, secenekler) => {
  const eski = secim.value;
  secim.replaceChildren(...secenekler.map(([v, ad]) => el('option', { value: v, textContent: ad })));
  if (secenekler.some(([v]) => v === eski)) secim.value = eski;
};

function olayCiz(o) {
  const gorus = [['dogru', 'Doğru'], ['yanlis', 'Yanlış'], ['eslesme', 'Haberler farklı olaylar']].map(([k, ad]) => el('button', {
    type: 'button', textContent: ad, 'aria-pressed': String(o.karar === k),
    onclick: async (e) => {
      const yeni = o.karar === k ? null : k;
      try { await api('/api/gorus', { olay: o.id, karar: yeni }); } catch (h) { $('durum').textContent = h.message; return; }
      o.karar = yeni;
      [...e.target.parentElement.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-pressed', String(b === e.target && yeni != null)));
    },
  }));
  return el('article', { className: 'olay', id: `olay-${o.id}` },
    el('div', { className: 'govdesi' },
      el('p', { className: 'kunye' }, el('b', { textContent: TUR[o.tur] ?? 'Diğer' }), ` · ${[o.yer, o.ulkeler.join(', ')].filter(Boolean).join(' · ')} · ${saat(o.son)}`),
      el('h3', { textContent: o.ozet }),
      o.ozgun || o.ceviri ? el('p', { className: 'ince', textContent: o.ozgun ? 'Güvenilir çeviri üretilemedi, özgün başlık gösteriliyor.' : `Makine çevirisi${o.ceviriDil ? ` (${o.ceviriDil})` : ''}. Özgün başlık: ${o.ceviri}` }) : null,
      o.demec ? el('p', { className: 'soz' }, el('b', { textContent: `${o.demec.kim}: ` }), o.demec.soz, el('span', { className: 'ince', textContent: ' (Sözün içeriği ayrıca doğrulanmadı.)' })) : null,
      o.celiski ? el('p', { className: 'uyari', textContent: `Kaynaklar çelişiyor: ${o.celiski}` }) : null),
    el('div', { className: 'puan' }, el('b', { textContent: o.puan }),
      el('div', { className: 'cubuk', role: 'img', 'aria-label': `Güven puanı ${o.puan} / 100` }, el('i', { style: `width:${o.puan}%` })),
      el('span', { textContent: `${o.bilgiAdi} (${o.kaynakNotu}-${o.bilgiNotu}), ${o.bagimsiz} bağımsız kaynak` })),
    el('details', {}, el('summary', { textContent: `${o.haberler.length} haber ve puanın gerekçesi` }),
      el('ul', {}, ...o.haberler.map((h) => el('li', {}, el('a', { href: h.url, target: '_blank', rel: 'noopener noreferrer', textContent: h.baslik }),
        ` ${h.kaynak} (${h.ulke}, not ${h.not}${h.dilAd ? `, ${h.dilAd} haberin çevirisi` : ''}), ${saat(h.tarih)}${h.alinti ? `, ${h.alinti} alıntısı` : ''}${KESINLIK[h.kesinlik] ? `, ${KESINLIK[h.kesinlik]}` : ''}`))),
      el('ul', {}, ...o.gerekce.map((g) => el('li', { textContent: g }))),
      o.silahlar.length ? el('p', { textContent: `Adı geçen silahlar: ${o.silahlar.join(', ')}` }) : null,
      el('div', { className: 'gorus' }, el('span', { textContent: 'Senin değerlendirmen:' }), ...gorus)));
}

function listele() {
  const [tur, ulke, yazan, puan, sira] = ['f-tur', 'f-ulke', 'f-yazan', 'f-puan', 'f-sira'].map((x) => $(x).value);
  const ara = $('f-ara').value.trim().toLocaleLowerCase('tr');
  const s = olaylar.filter((o) => (!tur || o.tur === tur) && (!ulke || o.ulkeler.includes(ulke)) && (!yazan || o.haberler.some((h) => h.ulke === yazan)) && o.puan >= Number(puan)
    && (!ara || [o.ozet, o.yer, ...o.ulkeler, ...o.silahlar, o.demec?.kim, ...o.haberler.map((h) => h.baslik)].join(' ').toLocaleLowerCase('tr').includes(ara)));
  s.sort((a, b) => (sira === 'son' ? b.son.localeCompare(a.son) : b[sira] - a[sira]) || b.son.localeCompare(a.son));
  $('adet').textContent = olaylar.length ? `${olaylar.length} olaydan ${s.length} tanesi eşleşiyor` : '';
  $('liste').replaceChildren(...(s.length ? s.slice(0, gosterilen).map(olayCiz) : [el('p', { className: 'bos', textContent: olaylar.length ? 'Bu süzgeçlere uyan olay yok. Güven sınırını düşür ya da aramayı temizle.' : durum?.calisiyor ? 'Haberler okunuyor. İlk olaylar eşleştirme bitince burada görünür.' : 'Henüz olay yok. "Güncelle" düğmesiyle haberleri topla.' })]));
  $('daha').hidden = s.length <= gosterilen;
}

async function olayaGit(id) {
  if ($('bugun').hidden) await sekme('bugun');
  if (!olaylar.some((o) => o.id === id)) { $('f-saat').value = '48'; await bugunYukle().catch(hataGoster); }
  if (!olaylar.some((o) => o.id === id)) { $('durum').textContent = 'Bu olay son 48 saatin dışında kaldı.'; return; }
  for (const f of ['f-tur', 'f-ulke', 'f-yazan', 'f-ara']) $(f).value = '';
  $('f-puan').value = '0'; gosterilen = olaylar.length; listele();
  const e = $(`olay-${id}`);
  e.classList.add('vurgu'); e.querySelector('details').open = true; e.scrollIntoView({ block: 'center' });
  setTimeout(() => e.classList.remove('vurgu'), 2500);
}

function durumCiz(d, bekleyen) {
  durum = d;
  $('durum').textContent = d.hata ? `${d.mesaj}: ${d.hata}` : d.calisiyor ? d.mesaj : d.mesaj !== 'Hazır' ? d.mesaj : d.son ? `Son güncelleme ${saat(d.son)}${bekleyen ? `, ${bekleyen} haber sırada` : ''}` : 'Hazır';
  $('topla').disabled = d.calisiyor;
  $('topla').textContent = d.calisiyor ? 'Güncelleniyor' : 'Güncelle';
}

async function bugunYukle() {
  const v = await api(`/api/bugun?saat=${$('f-saat').value}`);
  olaylar = v.olaylar; durumCiz(v.durum, v.bekleyen);
  $('gun').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const say = (f) => olaylar.filter(f).length;
  $('sayilar').textContent = olaylar.length ? `${olaylar.length} olay: ${say((o) => o.tur === 'saldiri' || o.tur === 'catisma')} saldırı ve çatışma, ${say((o) => o.tur === 'anlasma' || o.tur === 'diplomasi')} anlaşma ve diplomasi, ${say((o) => o.tur === 'demec')} demeç. En az iki bağımsız kaynaklı: ${say((o) => o.bagimsiz >= 2)}.` : '';
  const var_ = new Set(olaylar.map((o) => o.id));
  $('ozet').replaceChildren(...(v.gunluk?.maddeler ?? []).map((m) => {
    const id = m.olaylar.filter((x) => var_.has(x));
    // Her konu bir kart: başlık ve olay sayısı, özet, açılınca dayandığı olayların başlıkları.
    return el('li', { className: 'ozetkart' }, el('div', { className: 'ozetbas' }, m.baslik ? el('b', { textContent: m.baslik }) : null, id.length ? el('span', { className: 'sayac', textContent: `${id.length} olay` }) : null),
      el('p', { textContent: m.metin }),
      id.length ? el('details', {}, el('summary', { textContent: 'Dayandığı olaylar' }), el('ol', {}, ...id.map((x) => {
        const o = olaylar.find((z) => z.id === x);
        return el('li', {}, el('button', { type: 'button', className: 'baglanti', textContent: o.ozet, onclick: () => olayaGit(x) }), el('span', { className: 'ince', textContent: ` · güven ${o.puan}` }));
      }))) : null);
  }));
  $('ozetnot').textContent = v.gunluk ? `Bu özeti yerel yapay zekâ ${saat(v.gunluk.zaman)} itibarıyla güven puanı 35 ve üstü olaylardan yazdı. Hata içerebilir; dayandığı olayları açıp kontrol et.` : '';
  doldur($('f-tur'), [['', 'Hepsi'], ...Object.entries(TUR).filter(([k]) => olaylar.some((o) => o.tur === k))]);
  const u = new Map();
  for (const o of olaylar) for (const x of o.ulkeler) u.set(x, (u.get(x) ?? 0) + 1);
  doldur($('f-ulke'), [['', 'Hepsi'], ...[...u].sort((a, b) => b[1] - a[1]).map(([x, n]) => [x, `${x} (${n})`])]);
  const y = new Map();
  for (const o of olaylar) for (const x of new Set(o.haberler.map((h) => h.ulke))) y.set(x, (y.get(x) ?? 0) + 1);
  doldur($('f-yazan'), [['', 'Hepsi'], ...[...y].sort((a, b) => b[1] - a[1]).map(([x, n]) => [x, `${x} (${n})`])]);
  listele(); haberHarita();
}

async function kaynakYukle() {
  const v = await api('/api/kaynaklar');
  const komsu = v.filter((k) => k.komsu), ulkeSayi = new Set(komsu.map((k) => k.ulke)).size;
  $('k-dagilim').textContent = `Toplam ${v.length} kaynak okunuyor. Bunların ${komsu.length} tanesi ${ulkeSayi} komşu ülkenin ajansı, gazetesi veya yerel yayını; ${v.filter((k) => k.ulke === 'Türkiye').length} tanesi Türkiye'den. Başka dildeki haberleri yerel yapay zekâ Türkçeye çevirir; çevirisi denetimden geçmeyen haber kullanılmaz.`;
  // Önce komşu ülkeler, sonra Türkiye, sonra diğerleri; her ülkenin kaynakları bir arada durur.
  const grup = (k) => (k.komsu ? 0 : k.ulke === 'Türkiye' ? 1 : 2), GRUP = ['Komşu ülkeler', 'Türkiye', 'Diğer ülkeler ve kuruluşlar'];
  const sirali = v.sort((a, b) => grup(a) - grup(b) || a.ulke.localeCompare(b.ulke, 'tr') || a.not.localeCompare(b.not) || b.askeri - a.askeri);
  $('ktablo').replaceChildren(...sirali.flatMap((k, i) => [...(i && grup(sirali[i - 1]) === grup(k) ? [] : [el('tr', { className: 'grupsatir' }, el('th', { colSpan: 8, scope: 'colgroup', textContent: GRUP[grup(k)] }))]), el('tr', {},
    el('td', { textContent: k.ulke }), el('td', { textContent: k.ad }), el('td', {}, el('b', { textContent: k.not })), el('td', { textContent: k.dil }), el('td', { textContent: bas(k.tur) }),
    el('td', { className: 's', textContent: k.askeri }), el('td', { className: 's', textContent: k.askeri ? k.teyitli : '–' }),
    el('td', { className: k.tarama?.durum === 'hata' ? 'hata' : '', textContent: !k.tarama ? 'Henüz taranmadı' : k.tarama.durum === 'hata' ? `Alınamadı: ${k.tarama.hata}` : saat(k.tarama.zaman) }))]));
}

// Ülke ajanları: genel tablo ve her ülke için ayrı sayfa.
const kisaSaat = (t) => new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
const ajanHaber = (o) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: TUR[o.tur] ?? 'Diğer' }), ` · güven ${o.puan} · ${saat(o.son)}`),
  el('h3', {}, el('button', { type: 'button', className: 'baglanti', textContent: o.ozet, onclick: () => olayaGit(o.id) })));
function ajanCiz(a) {
  const kutu = $(`j-${a.id}`);
  if (!kutu) return;
  const bolumu = (ad, aciklama, id, l, ciz, bos) => { const k = el('div', { id: `jl-${a.id}-${id}` }); return { dugum: [el('h3', { className: 'altbaslik', textContent: ad }), el('p', { className: 'ince aciklama', textContent: aciklama }), k], ciz: () => liste(k.id, l, ciz, bos, () => ajanCiz(a), id === 'gazeteci' ? 'paylaşımı' : 'haberi') }; };
  const b = [
    bolumu('Türkiye hakkında yazılanlar', 'Bu ülkenin basınının son 24 saatte yazdığı ve Türkiye\'nin taraf olduğu olaylar.', 'turkiye', a.turkiye, ajanHaber, 'Son 24 saatte Türkiye ile ilgili askerî veya diplomatik haber bulunamadı.'),
    bolumu('Öne çıkan diğer haberler', 'Aynı basının diğer askerî ve diplomatik haberleri.', 'haber', a.haberler, ajanHaber, 'Son 24 saatte uygun haber bulunamadı.'),
    ...(a.yerel ? [bolumu('Yerel basından', 'Bölge ve şehir gazetelerinin yazdıkları. Yukarıdaki listelerde de yer alabilir.', 'yerel', a.yerelHaber, ajanHaber, 'Yerel basında son 24 saatte askerî veya diplomatik haber bulunamadı.')] : []),
    ...(a.gazeteci ? [bolumu('Gazeteciler ve yorumcular ne yazıyor?', 'Son üç günün herkese açık paylaşımları. Haber değil yorum sayılır; güven puanını değiştirmez.', 'gazeteci', a.iletiler, gazeteciCiz, 'Son üç günde konumuzla ilgili paylaşım bulunamadı.')] : []),
  ];
  kutu.replaceChildren(el('h2', { textContent: `${a.ad} ajanı` }),
    el('p', { className: 'ince', textContent: a.calisiyor ? 'Şu anda çalışıyor.' : a.son ? `Son tur ${saat(a.son)}, sonraki tur yaklaşık ${kisaSaat(a.sonraki)}. ${a.dakika} dakikada bir çalışır.${a.bekleyen ? ` ${a.bekleyen} haber okunmayı bekliyor${Date.parse(a.sonraki) - Date.parse(a.son) < a.dakika * 60_000 ? '; bu yüzden sonraki tur erkene alındı' : ''}.` : ''}` : 'Henüz çalışmadı.' }),
    el('div', { className: 'ajanrapor' }, el('h3', { textContent: 'Ülke raporu' }), ...(a.rapor?.cumleler.length ? a.rapor.cumleler.map((c) => el('p', {}, `${c.metin} `, el('span', { className: 'ince' }, disBag(c.url, c.kaynak)))) : [el('p', { textContent: a.rapor ? 'Son 24 saatte rapor yazmaya yetecek haber bulunamadı.' : 'Rapor ilk turdan sonra yazılır.' })]),
      a.rapor?.cumleler.length ? el('p', { className: 'ince', textContent: `Yerel yapay zekâ ${saat(a.rapor.zaman)} itibarıyla bu ülkenin basınından yazdı. Hata içerebilir; önemli bir cümleyi yanındaki özgün haberden doğrula.` }) : null),
    ...b.flatMap((x) => x.dugum),
    el('details', {}, el('summary', { textContent: `Okunan ${a.kaynaklar.length} haber kaynağı` }), el('div', { className: 'kaydir' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Kaynak', 'Yer', 'Tür', 'Not', 'Son tarama'].map((t) => el('th', { scope: 'col', textContent: t })))),
      el('tbody', {}, ...[...a.kaynaklar].sort((x, z) => (x.tur === 'yerel basın') - (z.tur === 'yerel basın') || x.ad.localeCompare(z.ad, 'tr')).map((k) => el('tr', {}, el('td', {}, disBag(k.sayfa, k.ad)), el('td', { textContent: k.bolge || 'Ülke geneli' }), el('td', { textContent: bas(k.tur) }), el('td', {}, el('b', { textContent: k.not })),
        el('td', { className: k.hata ? 'hata' : '', textContent: !k.zaman ? 'Henüz taranmadı' : k.hata ? `Yanıt vermedi, ${saat(k.zaman)}` : saat(k.zaman) }))))))),
    a.gazeteciler.length ? el('details', {}, el('summary', { textContent: `İzlenen ${a.gazeteciler.length} gazeteci ve yorumcu` }), el('p', { className: 'ince aciklama', textContent: 'Yalnızca mesleki ve herkese açık hesaplardır. X bağlantıları senin açman içindir; oradan otomatik veri çekilmez.' }), el('div', { className: 'kaydir' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Ad', 'Yayın', 'Ne yazar?', 'Okunan hesap', 'X'].map((t) => el('th', { scope: 'col', textContent: t })))),
      el('tbody', {}, ...a.gazeteciler.map((g) => el('tr', {}, el('td', { textContent: g.ad }), el('td', { textContent: g.yayin }), el('td', { textContent: g.konu }), el('td', {}, disBag(g.sayfa, AG[g.platform])), el('td', {}, g.x ? disBag(g.x, 'X\'te aç') : '–'))))))) : null);
  for (const x of b) x.ciz();
}
async function ajanYukle() {
  if (!$('j-durum').textContent) $('j-durum').textContent = 'Yükleniyor…';
  let v;
  try { v = await api('/api/ajanlar'); } catch (e) {
    // Dosyalar yenilenmiş ama sunucu eski kodla açık kalmışsa sayfa boş durmaz, ne yapılacağını söyler.
    const m = e.kod === 404 ? 'Site hâlâ eski sürümle çalışıyor; bu yüzden ülke ajanları başlamadı. Bilgisayardaki siyah pencereyi kapat, ardından baslat.cmd (telefondan da gireceksen baslat-ag.cmd) dosyasını yeniden aç.' : 'Ülke ajanlarının bilgisi alınamadı. Birazdan yeniden dene.';
    $('j-durum').textContent = m;
    for (const b of document.querySelectorAll('.band[id^="j-"]')) if (!b.children.length) b.replaceChildren(el('h2', { textContent: 'Ülke ajanları' }), el('p', { textContent: m }));
    throw e;
  }
  const top = (f) => v.reduce((t, a) => t + f(a), 0), calisan = v.find((a) => a.calisiyor);
  $('j-durum').textContent = `${v.length} ajan toplam ${top((a) => a.ulusal)} ulusal ve genel, ${top((a) => a.yerel)} yerel kaynağı ve ${top((a) => a.gazeteci)} gazeteci veya yorumcuyu izliyor. ${calisan ? `Şu anda çalışan: ${calisan.ad}.` : 'Şu anda çalışan ajan yok.'}${v.some((a) => !a.son) ? ` İlk tur sürüyor: ${v.filter((a) => a.son).length}/${v.length} ajan bitirdi. Bütün ülkelerin dolması 30-40 dakika sürebilir.` : ''}`;
  $('j-tablo').replaceChildren(...v.map((a) => el('tr', {}, el('th', { scope: 'row' }, a.id === 'dunya' ? a.ad : el('button', { type: 'button', className: 'baglanti', textContent: a.ad, onclick: () => ac('ajanlar', `j-${a.id}`) })),
    el('td', { textContent: a.calisiyor ? 'Çalışıyor' : a.son ? saat(a.son) : 'Henüz çalışmadı' }), el('td', { textContent: a.calisiyor || !a.sonraki ? '–' : Date.parse(a.sonraki) <= Date.now() ? 'Sırada' : kisaSaat(a.sonraki) }),
    ...[a.ulusal, a.yerel, a.gazeteci, a.toplam, a.askeri].map((n) => el('td', { className: 's', textContent: n })),
    el('td', { className: a.aksayan.length ? 'hata' : '', textContent: a.aksayan.length ? a.aksayan.map((k) => k.ad).join(', ') : 'Yok' }))));
  v.forEach(ajanCiz);
}

// Arz: seçenekler dosyası ile senaryoların güncel yüzdelerini tek sayfada birleştirir.
let arzV = null, haritaZ = null;
const hepsiniYukle = async () => { [dosyaVeri, haritaV, arzV] = await Promise.all([api('/api/senaryolar'), api('/api/harita'), api('/api/arz')]); };
const temel = (id) => dosyaVeri.find((d) => d.id === id)?.surumler.find((v) => !v.yerel);
function konuyaGit(id, s = 'durum') { ac('senaryolar', id, s); }
async function arzYukle() {
  const [, v, dg] = await Promise.all([hepsiniYukle(), api('/api/bugun?saat=24'), api('/api/degisim')]);
  degisimCiz(dg);
  olaylar = v.olaylar; durumCiz(v.durum, v.bekleyen);
  $('z-tarih').textContent = new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('z-baslik').textContent = arzV.baslik;
  const sira = arzV.sira.filter(temel), ad = (id) => arzV.konular[id].kisa;
  // Yüzdeler haberlerle değiştiği için bu cümle sabit yazılmaz, güncel duruma göre kurulur.
  const enOlasi = (id) => temel(id).senaryolar.reduce((x, s) => (s.olasilik > x.olasilik ? s : x)), farkli = sira.filter((id) => enOlasi(id).sablon !== 'durum');
  $('z-giris').textContent = `${farkli.length ? `Şu konularda haberler bugünkü durumun değişebileceğini gösteriyor: ${farkli.map(ad).join(', ')}.${farkli.length < sira.length ? ' Diğerlerinde en olası gidişat, bugünkü durumun sürmesidir.' : ''}` : 'Yedi konunun hepsinde en olası gidişat, bugünkü durumun sürmesidir. Bu, beklemek için değil hazırlanmak için zaman verir.'} ${arzV.giris}`;
  $('z-kararlar').replaceChildren(...arzV.kararlar.map((k) => el('li', {}, el('h3', { textContent: k.baslik }), el('p', { textContent: k.metin }), el('button', { type: 'button', className: 'baglanti', textContent: `${ad(k.konu)} senaryolarını aç`, onclick: () => konuyaGit(k.konu) }))));
  $('z-tablo').replaceChildren(...sira.map((id, i) => {
    const a = arzV.konular[id], l = temel(id).senaryolar, tehlike = l.find((s) => s.sablon === a.tehlike), olasi = enOlasi(id);
    const hucre = (baslik, s, sinif) => el('td', { 'data-ad': baslik }, el('span', { className: `oran ${sinif}`, textContent: oranYaz(s) }), s.baslik);
    return el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', onclick: () => konuyaGit(id) }, el('span', { className: `no ${etkiSinif(a)}`, textContent: i + 1 }), el('span', { textContent: a.kisa })), el('p', { textContent: a.etkiNeden })),
      hucre('En olası gidişat', olasi, ''), hucre('En tehlikeli gidişat', tehlike, 'al'), el('td', { 'data-ad': 'Öneri', textContent: a.oneri }));
  }));
  const one = [...olaylar].filter((o) => o.puan >= 45 && o.tur !== 'diger' && !o.ozgun).sort((a, b) => b.onem - a.onem).slice(0, 6);
  $('z-haberbant').hidden = !one.length;
  $('z-haber').replaceChildren(...one.map((o) => el('li', {}, el('button', { type: 'button', onclick: () => olayaGit(o.id) }, el('b', { textContent: o.puan }), el('span', {}, el('strong', { textContent: o.ozet }), el('span', { className: 'ince', textContent: `${saat(o.son)}, ${o.bagimsiz} bağımsız kaynak` }))))));
  $('z-not').textContent = `Yalnızca kamuya açık kaynaklar kullanıldı. Senaryolar ve seçenekler yapay zekâ desteğiyle hazırlandı (${tarihYaz(arzV.guncelleme)}); bu bir değerlendirmedir, resmî görüş değildir. Yüzdeler yargıya dayanır, ölçülmüş değildir; yerel yapay zekânın eşleştirdiği yeni haberlerle sınırlı ölçüde değişir. Haberlerin solundaki sayı, 100 üzerinden güven puanıdır. Haritada kırmızı numaralar Türkiye'ye doğrudan etkisi yüksek konuları gösterir.`;
  haritaZ ??= haritaKur($('z-harita'), { ad: 'Yedi konunun haritası', sec: (n) => konuyaGit(n.id) });
  haritaZ.then((h) => {
    const nk = sira.map((id, i) => ({ id, tur: 'konu', x: arzV.konular[id].x, y: arzV.konular[id].y, ad: ad(id), adet: i + 1, etki: etkiSinif(arzV.konular[id]), etiket: `${i + 1}. ${ad(id)}, senaryoları aç` }));
    h.goster({ noktalar: nk, ilgili: ['Türkiye'], cerceve: cerceveBul(nk), aninda: true }); h.sec(null);
  }).catch(hataGoster);
}
const etkiSinif = (a) => (a.etki === 'yüksek' ? 'yuksek' : 'orta');
// Dünden bu yana: yalnızca son 24 saatte yeni olan ve önem taşıyan maddeler.
function degisimCiz(v) {
  $('z-degisimnot').textContent = `${saat(v.sinir)} ile şimdi arasında. Yalnızca yeni ve önemli olanlar gösterilir; ayrıntı için ilgili sayfayı aç.`;
  const oge = (o) => el('li', {}, o.olay ? el('button', { type: 'button', className: 'baglanti', textContent: o.metin, onclick: () => olayaGit(o.olay) })
    : o.konu ? el('button', { type: 'button', className: 'baglanti', textContent: o.metin, onclick: () => konuyaGit(o.konu) }) : o.url ? disBag(o.url, o.metin) : o.metin,
  o.puan ? el('span', { className: 'ince', textContent: ` (güven ${o.puan})` }) : null);
  $('z-degisimliste').replaceChildren(...(v.maddeler.length ? v.maddeler.map((m) => el('li', {}, el('h3', { textContent: m.bolum }), m.metin ? el('p', { textContent: m.metin }) : null,
    m.ogeler?.length ? el('ul', {}, ...m.ogeler.map(oge)) : null,
    el('button', { type: 'button', className: 'baglanti git', textContent: `${$(`t-${m.sekme}`).textContent} sayfasını aç`, onclick: () => ac(m.sekme) })))
    : [el('li', { className: 'bos' }, el('p', { textContent: 'Dünden bu yana önemli bir değişiklik yok.' }))]));
}

const SABLON = { durum: 'Mevcut durum sürer', tirmanma: 'Tırmanma', yumusama: 'Yumuşama', sinirli: 'Sınırlı veya örtülü çatışma', surpriz: 'Düşük olasılık, yüksek etki' };
const KANIT = { bilinen: 'Kaynakla biliniyor', iddia: 'Bildirildi, doğrulanmadı', tahmin: 'Olası yer (değerlendirme)' };
const SISTEM = { savunma: 'Hava savunma', fuze: 'Füze ve İHA', hava: 'Hava gücü', deniz: 'Deniz gücü', kara: 'Kara gücü', radar: 'Radar' };
const HARITA_AD = { 'Kıbrıs': 'Güney Kıbrıs' };
let dosyaVeri = [], haritaV = null, konu = null, sablon = 'durum', cizilen = '', haritaS = null;
const kanitCiz = (k) => el('li', {}, k.neden ? `${k.neden} ` : '', el('a', { href: k.url, target: '_blank', rel: 'noopener noreferrer', textContent: k.ad }),
  el('span', { className: 'ince', textContent: k.puan != null ? ` (haber, güven ${k.puan}, ${saat(k.tarih)})` : ` (${k.durum})` }));
const oranYaz = (s) => `%${s.aralik[0]}-${s.aralik[1]}`;
const dosyaBul = () => dosyaVeri.find((x) => x.id === konu);
const surumBul = () => { const d = dosyaBul(); return d.surumler.find((x) => !x.yerel) ?? d.surumler[0]; };
const konuNoktalari = () => haritaV.konumlar.filter((k) => k.konular[konu]);
// Yerel modelin senaryoları noktalarla eşleştirilmedi; o sürümde bütün noktalar eşit gösterilir.
const bagli = (k, v) => !v || v.yerel || k.konular[konu].includes(sablon);
const cerceveBul = (l) => l.flatMap((n) => [[n.x - (n.r ?? 0), n.y - (n.r ?? 0)], [n.x + (n.r ?? 0), n.y + (n.r ?? 0)]]);

function bilgiAc(kutu, ...icerik) {
  kutu.replaceChildren(el('button', { type: 'button', className: 'kapat', 'aria-label': 'Kapat', textContent: '×', onclick: () => bilgiKapat(kutu) }), ...icerik.filter(Boolean));
  kutu.hidden = false; kutu.scrollTop = 0;
}
function bilgiKapat(kutu) { kutu.hidden = true; (kutu === $('s-bilgi') ? haritaS : haritaB)?.then((h) => h.sec(null)); }

function noktaAc(id) {
  const k = haritaV.konumlar.find((x) => x.id === id), v = surumBul();
  const ilgili = v && !v.yerel ? v.senaryolar.filter((s) => k.konular[konu]?.includes(s.sablon)) : [];
  bilgiAc($('s-bilgi'), el('p', { className: `rozet ${k.kanit}`, textContent: KANIT[k.kanit] }), el('h3', { textContent: k.ad }),
    el('p', { className: 'ince', textContent: `${k.ulke} · ${SISTEM[k.tur]}${k.r ? ' · Daire yaklaşık alandır' : ' · Konum yaklaşıktır'}` }),
    el('p', { className: 'sistem', textContent: k.sistem }), el('p', { textContent: k.neden }),
    el('p', { className: 'ince' }, k.kanit === 'tahmin' ? 'Dayanak: ' : 'Kaynak: ', ...k.kaynak.flatMap(([ad, url], i) => [i ? ', ' : '', el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: ad })]), k.ozetten ? '. En az bir kaynağın tam metni açılamadı, arama özetine dayanıyor.' : ''),
    ilgili.length ? el('p', { className: 'ince', textContent: 'Geçtiği senaryolar:' }) : null,
    ilgili.length ? el('ul', {}, ...ilgili.map((s) => el('li', {}, el('button', { type: 'button', textContent: `${oranYaz(s)} ${s.baslik}`, onclick: () => { senaryoSec(s.sablon); noktaAc(id); } })))) : null);
  haritaS.then((h) => { h.sec(id); h.acikTut(id, $('s-bilgi')); });
}
function senaryoSec(s) { sablon = s; senaryoCiz(); }

function senaryoHarita(v) {
  haritaS ??= haritaKur($('s-harita'), { ad: 'Senaryo haritası', sec: (n) => (n.tur === 'haber' ? haberAc($('s-bilgi'), n) : noktaAc(n.id)) });
  haritaS.then((h) => {
    const hepsi = konuNoktalari(), etkin = hepsi.filter((k) => bagli(k, v)), anahtar = `${konu}/${sablon}`;
    h.goster({
      noktalar: [...hepsi.map((k) => ({ ...k, soluk: !bagli(k, v), etiket: `${k.ad}, ${SISTEM[k.tur]}, ${KANIT[k.kanit]}` })), ...($('s-haber')?.checked ? haberNoktalari().map((n) => ({ ...n, kay: [-15, -13] })) : [])],
      hatlar: haritaV.hatlar.filter((x) => x.konu === konu).map((x) => x.noktalar), ilgili: dosyaBul().ulkeler.map((u) => HARITA_AD[u] ?? u),
      cerceve: cizilen === anahtar ? null : cerceveBul([...(etkin.length ? etkin : hepsi), ...semaNoktalari()]), aninda: !cizilen,
    });
    cizilen = anahtar;
  }).catch(hataGoster);
}

// Hareket şeması: aşamalar sırayla oynatılır; kullanıcı bir aşamaya tıklarsa oynatma durur ve o aşama gösterilir.
const TARAF = { mavi: 'Mavi', kirmizi: 'Kırmızı', risk: 'Sarı' };
const UNSUR = { deniz: 'Deniz unsuru', hava: 'Hava unsuru', kara: 'Kara unsuru', savunma: 'Hava savunma', fuze: 'Füze ve İHA', radar: 'Radar ve erken uyarı' };
const STIL = { diplomasi: 'Diplomatik temas', lojistik: 'Ulaşım ve tedarik' };
let semaV = null, semaAsama = 0, semaZaman = 0, semaAnahtar = '';
const semaBul = (v) => (v && !v.yerel ? haritaV.hareket.konular[konu]?.senaryolar[sablon] ?? null : null);
const semaNoktalari = () => (semaV && $('s-semagoster').checked ? semaV.ogeler.flatMap((o) => (o.tur === 'ok' ? o.yol.map(([x, y]) => ({ x, y })) : [{ x: o.merkez[0], y: o.merkez[1], r: o.r }])) : []);
const semaHucre = (ad, ...c) => el('td', { 'data-ad': ad }, ...c);
function semaHazirla() {
  const k = haritaV.hareket.konular[konu];
  $('s-sema').hidden = !semaV;
  if (!semaV) { clearTimeout(semaZaman); semaAnahtar = ''; haritaS?.then((h) => h.hareket({ ogeler: [] })); return; }
  const tarafAd = (t) => (t === 'risk' ? 'Risk alanı' : k.taraflar[t]);
  $('s-semataraf').replaceChildren(...['mavi', 'kirmizi', 'risk'].map((t) => el('li', {}, el('span', { className: `isaret-${t}`, 'aria-hidden': 'true' }), `${TARAF[t]}: ${tarafAd(t)}`)));
  $('s-semaadim').replaceChildren(...semaV.asamalar.map((a, i) => el('li', {}, el('button', { type: 'button', onclick: () => { clearTimeout(semaZaman); semaAsama = i + 1; semaCiz(true); } }, el('span', { className: 'no', textContent: i + 1 }), el('span', { textContent: a })))));
  $('s-semanot').textContent = haritaV.hareket.not;
  $('s-cizelge').replaceChildren(...semaV.ogeler.map((o) => { const tr = el('tr', {}, semaHucre('Aşama', String(o.asama)), semaHucre('Kod', el('span', { className: `kodrozet ${o.taraf}`, textContent: o.kod })), semaHucre('Taraf', tarafAd(o.taraf)), semaHucre('Hareket', o.ad), semaHucre('Unsur', o.sistem ? UNSUR[o.sistem] : o.stil ? STIL[o.stil] : 'Alan')); tr.dataset.asama = o.asama; return tr; }));
  const anahtar = `${konu}/${sablon}`;
  if (anahtar !== semaAnahtar) { semaAnahtar = anahtar; semaOynat(); } else semaCiz(false);
}
function semaOynat() {
  clearTimeout(semaZaman); semaAsama = 0;
  const ileri = () => { semaAsama += 1; semaCiz(true); if (semaAsama < semaV.asamalar.length) semaZaman = setTimeout(ileri, 3600); };
  ileri();
}
function semaCiz(canli) {
  [...$('s-semaadim').children].forEach((li, i) => { li.className = i + 1 < semaAsama ? 'gecti' : i + 1 === semaAsama ? 'simdi' : ''; li.firstChild.setAttribute('aria-pressed', String(i + 1 === semaAsama)); });
  for (const tr of $('s-cizelge').children) { const a = Number(tr.dataset.asama); tr.className = a > semaAsama ? 'sonra' : a === semaAsama ? 'simdi' : ''; }
  const v = semaV;
  haritaS?.then((h) => h.hareket({ ogeler: $('s-semagoster').checked ? v.ogeler : [], asama: semaAsama, canli }));
}

// Türkiye'nin seçenekleri: önerilen seçenek işaretlenir, her birinin kazancı ve riski yan yana durur.
function yanitCiz(s) {
  const y = arzV.konular[konu]?.senaryolar[s.sablon];
  if (!y) return '';
  return el('div', { className: 'yanit' }, el('h3', { textContent: 'Türkiye ne yapmalı?' }),
    el('table', {}, el('thead', {}, el('tr', {}, ...['Seçenek', 'Kazanç', 'Risk'].map((t) => el('th', { scope: 'col', textContent: t })))),
      el('tbody', {}, ...y.secenekler.map((o, i) => el('tr', { className: i === y.oneri ? 'oneri' : '' }, el('td', {}, i === y.oneri ? el('span', { className: 'etiket', textContent: 'Önerilen' }) : null, o.ad), el('td', { 'data-ad': 'Kazanç', textContent: o.kazanc }), el('td', { 'data-ad': 'Risk', textContent: o.risk }))))),
    el('p', { className: 'tetik' }, el('b', { textContent: 'Karar anı: ' }), `${y.tetik}.`),
    el('p', { className: 'ince' }, 'Dayanak: ', ...y.dayanak.flatMap((d, i) => [i ? ', ' : '', el('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer', textContent: d.ad })])));
}
function hazirlikCiz(v) {
  const a = arzV.konular[konu];
  $('s-hazirlik').replaceChildren(...(a && v && !v.yerel ? [el('div', { className: 'hazirlik' }, el('h2', { textContent: 'Hangi senaryo olursa olsun şimdi yapılacaklar' }),
    el('ul', {}, ...a.simdi.map((x) => el('li', {}, el('b', { textContent: x.is }), el('span', { textContent: x.neden }), el('span', { className: 'kim', textContent: x.kim })))),
    el('p', {}, el('b', { textContent: 'Türkiye\'nin çıkarı: ' }), a.cikar), el('p', {}, el('b', { textContent: 'Kaçınılması gerekenler: ' }), `${a.kacin.join('; ')}.`))] : []));
}
// Yerel modelin bu senaryoyu güçlendirdiğini düşündüğü yeni haberler. Yanlışsa kullanıcı olayı işaretleyip hesaptan çıkarabilir.
function yonCiz(v, s) {
  const l = v.yonler.filter((y) => y.secim === s.sablon);
  return l.length ? el('div', {}, el('h4', { textContent: 'Bu senaryoyu güçlendiren yeni haberler' }), el('ul', {}, ...l.slice(0, 6).map((y) => el('li', {}, el('button', { type: 'button', className: 'baglanti', textContent: y.ozet, onclick: () => olayaGit(y.id) }), el('span', { className: 'ince', textContent: ` (güven ${y.puan})` })))),
    el('p', { className: 'ince', textContent: 'Eşleştirmeyi yerel yapay zekâ yaptı, hata içerebilir.' })) : null;
}

function senaryoCiz() {
  const d = dosyaBul(), v = surumBul();
  $('s-soru').textContent = d.soru;
  $('s-ozet').textContent = v?.ozet ?? ''; $('s-ozet').hidden = !v?.ozet;
  $('s-not').textContent = v ? `Önümüzdeki ${d.ufuk} gün için. Yapay zekâ desteğiyle hazırlandı, ${saat(v.zaman)}.` : '';
  const s = v?.senaryolar.find((x) => x.sablon === sablon) ?? v?.senaryolar[0];
  if (s) sablon = s.sablon;
  $('s-secim').replaceChildren(...(v?.senaryolar ?? []).map((x) => el('button', { type: 'button', 'aria-pressed': String(x === s), onclick: () => { bilgiKapat($('s-bilgi')); senaryoSec(x.sablon); $('s-secim').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } },
    el('span', { className: 'tur', textContent: SABLON[x.sablon] }), el('span', { className: 'yuzde', textContent: oranYaz(x) }), el('strong', { textContent: x.baslik }),
    x.olasilik === x.temel ? null : el('span', { className: 'degisim', textContent: `Haberlerle ${x.olasilik > x.temel ? '+' : '−'}${Math.abs(x.olasilik - x.temel)} puan` }))));
  $('s-haritanot').textContent = [haritaV.notlar[konu], `Noktalar ${tarihYaz(haritaV.guncelleme)} tarihinde derlendi. Sınırlar: Natural Earth, Türkiye görünümü.`].filter(Boolean).join(' ');
  const sira = Object.keys(KANIT), nk = konuNoktalari().filter((k) => bagli(k, v)).sort((a, b) => sira.indexOf(a.kanit) - sira.indexOf(b.kanit));
  const madde = (ad, l) => (l?.length ? el('div', {}, el('h4', { textContent: ad }), el('ul', {}, ...l.map((x) => el('li', { textContent: x })))) : null);
  $('s-p-degerlendirme').replaceChildren(s ? el('div', { className: 'ayrinti' }, el('div', {}, el('h3', { textContent: s.baslik }), el('p', { className: 'anlatim', textContent: s.anlatim }),
    s.gerekce ? el('div', { className: 'gerekce' }, el('h4', { textContent: `Neden ${oranYaz(s)}?` }), el('p', { textContent: s.gerekce })) : null,
    madde('Gerçekleşmesi için ne gerekir?', s.kosul), madde('Neyi izlemeli?', s.gosterge)),
  el('div', {}, el('div', { className: 'kanit' }, el('h4', { textContent: 'Destekleyen kanıt' }), el('ul', {}, ...s.destek.map(kanitCiz))),
    el('div', { className: 'kanit' }, el('h4', { textContent: 'Zayıflatan kanıt' }), el('ul', {}, ...s.karsi.map(kanitCiz))),
    s.itiraz ? el('div', {}, el('h4', { textContent: 'Karşıt görüş' }), el('p', { textContent: s.itiraz })) : null,
    s.benzer ? el('div', { className: 'kanit' }, el('h4', { textContent: 'Geçmiş benzeri' }), el('ul', {}, kanitCiz(s.benzer))) : null,
    yonCiz(v, s))) : el('p', { textContent: 'Bu konuda henüz senaryo yok.' }));
  $('s-yanit').replaceChildren(s && !v.yerel ? yanitCiz(s) : '');
  $('s-p-yer').replaceChildren(el('div', { className: 'noktalar' }, el('h3', { textContent: v?.yerel ? 'Bu konudaki bütün noktalar' : 'Sistemler nerede olabilir?' }),
    nk.length ? el('ul', {}, ...nk.map((k) => el('li', {}, el('button', { type: 'button', onclick: () => { noktaAc(k.id); $('s-harita').scrollIntoView({ block: 'center' }); } }, haritaSimge(k.tur, k.kanit),
      el('span', {}, el('b', { textContent: k.ad }), el('span', { textContent: k.sistem }), el('span', { className: k.kanit, textContent: KANIT[k.kanit] })))))) : el('p', { className: 'ince', textContent: 'Bu senaryo için belirli bir yer çıkmıyor.' })));
  hazirlikCiz(v);
  semaV = semaBul(v);
  senaryoHarita(v);
  semaHazirla(); panelCiz();
}
function konuSec(id) {
  konu = id; bilgiKapat($('s-bilgi')); senaryoCiz();
}
// Senaryonun ayrıntıları dört bölmeye ayrılır; aynı anda yalnızca biri görünür.
const PANEL = [['degerlendirme', 'Değerlendirme'], ['yanit', 'Türkiye ne yapmalı?'], ['cizelge', 'Hareket çizelgesi'], ['yer', 'Haritadaki yerler']];
let panel = 'degerlendirme';
function panelCiz() {
  const var_ = PANEL.filter(([p]) => (p !== 'cizelge' || semaV) && (p !== 'yanit' || !surumBul()?.yerel)), secili = var_.some(([p]) => p === panel) ? panel : 'degerlendirme';
  $('s-bolme').replaceChildren(...var_.map(([p, ad]) => el('button', { type: 'button', textContent: ad, 'aria-pressed': String(p === secili), onclick: () => { panel = p; panelCiz(); $('s-bolme').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } })));
  for (const [p] of PANEL) $(`s-p-${p}`).hidden = p !== secili;
}
function anahtarCiz() {
  if ($('s-anahtar').children.length) return;
  const madde = (simge, ad) => el('li', {}, simge, ad);
  $('s-anahtar').append(...Object.entries(KANIT).map(([k, ad]) => madde(haritaSimge('savunma', k), ad)), ...Object.entries(SISTEM).map(([t, ad]) => madde(haritaSimge(t, 'bilinen'), ad)),
    el('li', {}, el('label', {}, el('input', { type: 'checkbox', id: 's-haber', onchange: () => haberGoster().catch(hataGoster) }), el('span', { className: 'haberisaret' }), 'Son günün haberlerini göster')));
}
async function haberGoster() { if (!olaylar.length) olaylar = (await api(`/api/bugun?saat=${$('f-saat').value}`)).olaylar; senaryoHarita(surumBul()); }
async function senaryoYukle() {
  await hepsiniYukle();
  anahtarCiz();
  if (!dosyaBul()) konu = arzV.sira[0];
  senaryoCiz();
}

// Aynı yere düşen haberler tek noktada toplanır.
let haritaB = null, haberCerceve = false;
function haberNoktalari() {
  const yer = new Map();
  for (const o of olaylar) if (o.konum) { const a = o.konum.join(); if (!yer.has(a)) yer.set(a, { id: `haber-${a}`, tur: 'haber', x: o.konum[0], y: o.konum[1], ad: o.yer, olaylar: [] }); yer.get(a).olaylar.push(o); }
  return [...yer.values()].map((n) => ({ ...n, adet: n.olaylar.length, etiket: `${n.ad}: ${n.olaylar.length} haber olayı` }));
}
function haberAc(kutu, n) {
  const l = [...n.olaylar].sort((a, b) => b.onem - a.onem), cok = 6;
  bilgiAc(kutu, el('h3', { textContent: n.ad }), el('p', { className: 'ince', textContent: `${l.length} olay. Konum, haberde geçen yer adının yaklaşık yeridir.` }),
    el('ul', {}, ...l.slice(0, cok).map((o) => el('li', {}, el('button', { type: 'button', textContent: `${o.ozet} (güven ${o.puan})`, onclick: () => olayaGit(o.id) })))),
    l.length > cok ? el('p', { className: 'ince', textContent: `${l.length - cok} olay daha Haberler sayfasındaki listede.` }) : null);
  (kutu === $('s-bilgi') ? haritaS : haritaB).then((h) => h.acikTut(n.id, kutu));
}
function haberHarita() {
  haritaB ??= haritaKur($('b-harita'), { ad: 'Günün haberleri haritası', sec: (n) => haberAc($('b-bilgi'), n) });
  const nk = haberNoktalari(), n = olaylar.filter((o) => o.konum).length;
  $('b-not').textContent = olaylar.length ? `${olaylar.length} olaydan ${n} tanesinin yeri haritada bulunabildi. Sayı, o yerdeki olay sayısıdır.` : '';
  haritaB.then((h) => { h.goster({ noktalar: nk, cerceve: haberCerceve || !nk.length ? null : cerceveBul(nk), aninda: true }); haberCerceve ||= nk.length > 0; }).catch(hataGoster);
}

let kayitlar = [];
const ILISKI = [['catisma', 'Ç', 'Çatışma'], ['gerilim', 'G', 'Gerilim'], ['ittifak', 'İ', 'İttifak'], ['ortak', 'O', 'İş birliği'], ['baris', 'B', 'Barış veya ateşkes']];
const ILISKI_TUR = { ittifak: 'ittifak', 'iş birliği': 'ortak', tedarik: 'ortak', 'konuşlanma': 'ortak', 'deniz yetki alanı': 'ortak', 'vekil ağı': 'ortak', 'barış': 'baris', 'ateşkes': 'baris', gerilim: 'gerilim', 'çatışma': 'catisma' };
const BITMIS = ['çöktü', 'sona erdi', 'doğrulanmadı'];
const herkes = (k) => [...k.taraflar, ...(k.karsi ?? [])];
// Çatışma kaydında ilişki karşı taraflar arasındadır, anlaşmada imzacılar arasında.
const arasinda = (k, a, b) => (k.karsi ? (k.taraflar.includes(a) && k.karsi.includes(b)) || (k.taraflar.includes(b) && k.karsi.includes(a)) : k.taraflar.includes(a) && k.taraflar.includes(b));
const tarihYaz = (t) => { const [y, a, g] = t.split('-'); return !y ? 'uzun süredir' : !a ? y : new Date(y, a - 1, g ?? 1).toLocaleDateString('tr-TR', { year: 'numeric', month: 'long', ...(g ? { day: 'numeric' } : {}) }); };
function anlasmaCiz() {
  const a = $('a-ulke').value, b = $('a-karsi').value;
  const l = kayitlar.filter((k) => (b ? arasinda(k, a, b) : herkes(k).includes(a))).sort((x, y) => BITMIS.includes(x.durum) - BITMIS.includes(y.durum) || y.tarih.localeCompare(x.tarih));
  $('a-adet').textContent = `${b ? `${a} ile ${b} arasında` : a}: ${l.length} kayıt. Kayıtlar elle derlendi, eksik olabilir.`;
  $('a-liste').replaceChildren(...l.map((k) => el('article', { className: 'olay tek' }, el('div', {},
    el('p', { className: 'kunye' }, el('b', { textContent: bas(k.tur) }), ` · ${bas(tarihYaz(k.tarih))} · ${bas(k.durum)}`),
    el('h3', { textContent: k.ad }),
    el('p', { className: 'kunye', textContent: k.karsi ? `${k.taraflar.join(', ')} ile ${k.karsi.join(', ')} arasında` : k.taraflar.join(', ') + (k.arabulucu ? `. Ara bulucu: ${k.arabulucu.join(', ')}` : '') }),
    el('p', { className: 'soz', textContent: k.ozet }),
    el('p', { className: 'ince' }, 'Kaynak: ', ...k.kaynak.flatMap(([ad, url], i) => [i ? ', ' : '', el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: ad })]))))));
}
async function anlasmaYukle() {
  const v = await api('/api/anlasmalar');
  kayitlar = v.kayitlar;
  const say = new Map();
  for (const k of kayitlar) for (const u of herkes(k)) say.set(u, (say.get(u) ?? 0) + 1);
  const hepsi = [...say].sort((a, b) => (b[0] === 'Türkiye') - (a[0] === 'Türkiye') || b[1] - a[1]).map(([u]) => u);
  doldur($('a-ulke'), hepsi.map((u) => [u, u])); doldur($('a-karsi'), [['', 'Hepsi'], ...hepsi.map((u) => [u, u])]);
  const m = hepsi.filter((u) => say.get(u) >= 2);
  $('a-matris').replaceChildren(el('thead', {}, el('tr', {}, el('td'), ...m.map((u) => el('th', { scope: 'col' }, el('span', { textContent: u }))))),
    el('tbody', {}, ...m.map((a) => el('tr', {}, el('th', { scope: 'row', textContent: a }), ...m.map((b) => {
      const t = a === b ? [] : ILISKI.filter(([i]) => kayitlar.some((k) => !BITMIS.includes(k.durum) && ILISKI_TUR[k.tur] === i && arasinda(k, a, b)));
      return el('td', {}, t.length ? el('button', { type: 'button', 'aria-label': `${a} ve ${b}: ${t.map((x) => x[2]).join(', ')}`, title: `${a} ve ${b}: ${t.map((x) => x[2]).join(', ')}`,
        onclick: () => { $('a-ulke').value = a; $('a-karsi').value = b; anlasmaCiz(); $('a-adet').scrollIntoView({ block: 'start' }); } }, ...t.slice(0, 2).map(([i, h]) => el('b', { className: `i-${i}`, textContent: h }))) : a === b ? '–' : '');
    })))));
  anlasmaCiz();
}

// Sosyal medya: beş bölüm, hepsi seçilen konuya göre süzülür.
let sosyalV = null, sosyalKonu = '';
const acik = new Set();
const AG = { youtube: 'YouTube', bluesky: 'Bluesky', mastodon: 'Mastodon', site: 'Kendi sitesi', x: 'X' };
const disBag = (url, metin) => el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: metin });
const konuAd = (id) => sosyalV.konular.find((k) => k.id === id)?.ad;
const olayBag = (x) => el('button', { type: 'button', className: 'baglanti', textContent: x.olayOzet, onclick: () => olayaGit(x.olayId) });
// Uzun listede önce altı madde görünür.
function liste(kutu, l, ciz, bos, yenile = () => sosyalCiz(), ad = 'paylaşımı') {
  const hepsi = acik.has(kutu), n = hepsi ? l.length : 6;
  $(kutu).className = 'iletiler';
  $(kutu).replaceChildren(...(l.length ? l.slice(0, n).map(ciz) : [el('p', { className: 'bos', textContent: bos })]),
    ...(l.length > n ? [el('button', { type: 'button', className: 'dahafazla', textContent: `Kalan ${l.length - n} ${ad} göster`, onclick: () => { acik.add(kutu); yenile(); } })] : []));
}
const kunyeCiz = (x) => el('p', { className: 'kunye' }, el('b', { textContent: x.ad }), ` · ${[x.ulke !== x.ad ? x.ulke : '', AG[x.platform], x.konu ? konuAd(x.konu) : '', saat(x.tarih)].filter(Boolean).join(' · ')}`);
const baslikCiz = (x) => el('h3', { textContent: x.ozet || (x.ozgun.length > 220 ? `${x.ozgun.slice(0, 220)}…` : x.ozgun) });
const altCiz = (x) => el('p', { className: 'ince' }, x.turkce ? '' : x.ozet ? 'Yapay zekâ özeti. ' : 'Güvenilir çeviri üretilemedi, özgün metin gösteriliyor. ', disBag(x.url, 'Özgün paylaşımı aç'));
const resmiCiz = (x) => el('article', { className: 'paylasim' }, kunyeCiz(x), baslikCiz(x),
  x.olayId ? el('p', {}, 'Haberlerde de var: ', olayBag(x), el('span', { className: 'ince', textContent: ` (güven ${x.puan})` })) : el('p', { className: 'ince', textContent: 'Haber kaynaklarımızda karşılığı bulunamadı.' }), altCiz(x));
// lang: yabancı ad Türkçe kurala göre büyütülmesin (KALARRYTİS değil KALARRYTIS).
const gazeteciCiz = (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: x.ad, lang: /[ıİşğ]/.test(x.ad) || x.ulke === 'KKTC' ? 'tr' : 'en' }), ` · ${[x.yayin, x.ulke, AG[x.platform], saat(x.tarih)].filter(Boolean).join(' · ')}`), baslikCiz(x), altCiz(x));
const yorumCiz = (x) => el('article', { className: 'paylasim' }, kunyeCiz(x), baslikCiz(x), altCiz(x));
const iddiaCiz = (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: konuAd(x.konu) }), ` · Mastodon · ${x.paylasim} kez paylaşıldı · ${saat(x.tarih)}`), baslikCiz(x),
  x.olayId ? el('p', {}, x.dogrulandi ? 'Doğrulayan haber: ' : 'Haberlerde geçiyor ama kanıtı zayıf: ', olayBag(x), el('span', { className: 'ince', textContent: ` (güven ${x.puan})` })) : el('p', { className: 'uyari', textContent: 'Haber kaynaklarımızda bu iddiayla eşleşen haber bulunamadı.' }), altCiz(x));

const sozCiz = (z, sinif = '') => el('div', { className: sinif }, el('p', { textContent: z.ozet }), el('p', { className: 'ince' }, `${z.bicim}: `, disBag(z.url, z.kaynak), `, ${saat(z.tarih)}`));
function soylemCiz(k) {
  const s = k.soylem, var_ = s?.taraflar.filter((t) => t.sozler.length) ?? [];
  const sozler = () => el('details', {}, el('summary', { textContent: 'Son üç günün bütün sözlerini göster' }), el('div', { className: 'ikili' }, ...s.taraflar.map((t) => el('div', {}, el('h4', { textContent: t.ad }),
    t.sozler.length ? el('ul', {}, ...t.sozler.map((z) => el('li', {}, sozCiz(z)))) : el('p', { className: 'ince', textContent: 'Son üç günde söz bulunamadı.' })))));
  return el('article', { className: 'karsilastir' }, el('h3', { textContent: k.ad }), ...(s?.sonuc ? [
    el('div', { className: 'ikili' }, ...s.taraflar.map((t, i) => el('div', {}, el('h4', { textContent: `${t.ad} ne diyor?` }), sozCiz(t.sozler[i ? s.sonuc.b : s.sonuc.a], 'soz')))),
    s.sonuc.fark ? el('p', { className: 'fark' }, el('b', { textContent: 'Ayrıldıkları nokta: ' }), s.sonuc.fark) : null, sozler(),
  ].filter(Boolean) : [el('p', { className: 'ince', textContent: var_.length === 2 ? 'İki tarafın da sözü var, ancak aynı olaydan söz etmiyorlar.' : var_.length ? `Yalnızca bir tarafın sözü bulundu: ${var_[0].ad}. Karşılaştırma yapılmadı.` : 'Son üç günde iki taraftan da söz bulunamadı.' }), var_.length ? sozler() : null].filter(Boolean)));
}
function gundemCiz(k) {
  const g = k.gundem, kat = g ? g.oran.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '';
  const td = (ad, ...c) => el('td', { 'data-ad': ad }, ...c);
  return el('tr', {}, el('th', { scope: 'row' }, k.ad, el('p', { textContent: k.etiketler.map((e) => `#${e}`).join(' ') })),
    ...(g ? [td('Son gün', el('span', { className: 'oran', textContent: g.hesap }), g.bugunMu ? 'Bugün, gün henüz bitmedi' : new Date(g.gun).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })), td('Önceki ortalama', el('span', { className: 'oran', textContent: g.ortalama })),
      td('Sonuç', g.artis ? el('b', { className: 'al', textContent: `Uyarı: olağanın ${kat} katı` }) : g.oran < 0.7 ? 'Olağandan az' : 'Olağan düzeyde')] : [td('Sonuç', 'Yeterli geçmiş yok')]));
}
function hesapCiz() {
  const x = sosyalV.x, v = sosyalV.hesaplar.filter((h) => h.platform !== 'x' || x.acik), bekleyen = sosyalV.hesaplar.length - v.length;
  $('m-aglar').replaceChildren(...[
    ['Resmî siteler, YouTube, Bluesky', 'Taranıyor', 'Kurumların kendi açıklamaları, uzman yorumları ve gazetecilerin mesleki paylaşımları okunur.', 'acik'],
    ['Mastodon', 'Taranıyor', 'Konu etiketleri okunur, yazanın adı saklanmaz.', 'acik'],
    x.acik ? ['X', 'Açık', `Yalnızca kurum hesapları okunur. Bugün okunan ileti: ${x.okunan}. Günlük sınır: ${x.sinir}.`, 'acik'] : ['X', 'Anahtar bekliyor', `Bağlantı ve ${bekleyen} kurum hesabı hazır. X ücretli olduğu için hesabı ve anahtarı senin açman gerekir; adımlar BENIOKU dosyasında.`],
    ['Telegram', 'Elle açılır', 'Telegram, yapay zekâ kullanılmasa bile toplu veri çekmeyi yasaklıyor. İzin verdiği yol, gönderileri tek tek göstermek. Aşağıdaki bölümden açabilirsin.'],
    ['VK', 'Taranmıyor', 'VK, kullanıcı bilgilerini Rus makamlarına verdiği gerekçesiyle Temmuz 2026\'da AB yaptırım listesine alındı. Oraya hesap açmak senin için güvenlik riskidir. Kremlin ve Rusya Dışişleri Bakanlığının açıklamaları kendi sitelerinden okunuyor.'],
    ['Facebook ve Instagram', 'Taranmıyor', 'Meta, verisinin millî güvenlik amacıyla işlenmesini ve izinsiz toplanmasını yasaklıyor.'],
    ['TikTok', 'Taranmıyor', 'Yalnızca onaylanan araştırmacılara erişim veriyor.'],
  ].map(([ad, durum, neden, sinif]) => el('tr', {}, el('th', { scope: 'row', textContent: ad }), el('td', { 'data-ad': 'Durum' }, el('b', { className: sinif ?? '', textContent: durum })), el('td', { 'data-ad': 'Açıklama', textContent: neden }))));
  $('m-hesaplar').replaceChildren(el('summary', { textContent: `Okunan ${v.length} kaynağı göster` }),
    el('p', { className: 'aciklama', textContent: 'Kurumların ve tanınmış gazetecilerin mesleki hesapları izlenir; askerlerin kişisel hesapları ve birliklerin yeri aranmaz. Husiler için gerçekliğinden emin olunan açık bir hesap bulunamadı; onların sözleri yalnızca haberlerden alınır.' }),
    el('div', { className: 'kaydir' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Kurum', 'Ülke', 'Tür', 'Nereden', 'Son tarama'].map((t) => el('th', { scope: 'col', textContent: t })))),
      el('tbody', {}, ...v.map((h) => el('tr', {}, el('td', {}, disBag(h.sayfa, h.ad)), el('td', { textContent: h.ulke }), el('td', { textContent: { resmi: 'Resmî', uzman: 'Uzman', gazeteci: 'Gazeteci veya yorumcu' }[h.tur] }), el('td', { textContent: AG[h.platform] }),
        el('td', { className: h.tarama?.durum === 'hata' ? 'hata' : '', textContent: !h.tarama ? 'Henüz taranmadı' : h.tarama.durum === 'hata' ? `Alınamadı: ${h.tarama.hata}` : saat(h.tarama.zaman) })))))));
}
function sosyalCiz() {
  const v = sosyalV, suz = (l) => l.filter((x) => !sosyalKonu || x.konu === sosyalKonu), konular = v.konular.filter((k) => !sosyalKonu || k.id === sosyalKonu);
  for (const b of $('m-konular').children) b.setAttribute('aria-pressed', String(b.dataset.id === sosyalKonu));
  const resmi = suz(v.resmi), yorum = suz(v.yorumlar), iddia = suz(v.iddialar), bekleyen = iddia.filter((x) => !x.dogrulandi), dogru = iddia.filter((x) => x.dogrulandi);
  const artan = konular.filter((k) => k.gundem?.artis), kars = konular.filter((k) => k.soylem?.sonuc), eslesen = resmi.filter((x) => x.olayId).length;
  $('m-ozet').replaceChildren(...[
    ['m-gundem', artan.length, 'Olağandan çok konuşulan konu', artan.length ? artan.map((k) => k.ad).join(', ') : 'Konuşmalar olağan düzeyde.'],
    ['m-soylem', kars.length, 'Tarafların anlatımı karşılaştırılan konu', kars.length ? 'Ayrıldıkları nokta her konunun altında yazar.' : konular.some((k) => k.soylem) ? 'Aynı olay hakkında iki tarafın da sözü bulunamadı.' : 'Karşılaştırma henüz yapılmadı.'],
    ['m-resmi', resmi.length, 'Resmî açıklama', resmi.length ? eslesen ? `${eslesen} tanesi haberlerle eşleşti.` : 'Haberlerle eşleşen açıklama yok.' : 'Son üç günde ilgili paylaşım yok.'],
    ['m-iddia', bekleyen.length, 'Doğrulanmayan iddia', dogru.length ? `${dogru.length} iddiayı haberler doğruladı.` : bekleyen.length ? 'Doğrulanana kadar kullanılmamalı.' : 'Bekleyen iddia yok.'],
    ['m-yorum', yorum.length, 'Uzman yorumu', 'Haber değil, görüş.'],
    ['m-gazeteci', suz(v.gazeteciler).length, 'Gazeteci ve yorumcu paylaşımı', 'Komşu ülkeleri yazan kişilerden.'],
  ].map(([id, n, ad, alt]) => el('li', {}, el('button', { type: 'button', onclick: () => bolumeGit(id) }, el('b', { textContent: n }), el('span', {}, el('strong', { textContent: ad }), el('span', { className: 'ince', textContent: alt }))))));
  $('m-durum').textContent = v.zaman ? `Son tarama ${saat(v.zaman)}${v.bekleyen ? `, ${v.bekleyen} paylaşım okunmayı bekliyor` : ''}.` : 'Henüz taranmadı. "Güncelle" düğmesine bas.';
  $('m-gundemtablo').replaceChildren(...[...konular].sort((a, b) => (b.gundem?.oran ?? 0) - (a.gundem?.oran ?? 0)).map(gundemCiz));
  $('m-soylemliste').replaceChildren(...[...konular].sort((a, b) => Boolean(b.soylem?.sonuc) - Boolean(a.soylem?.sonuc)).map(soylemCiz));
  liste('m-resmiliste', resmi, resmiCiz, 'Bu konuda son üç günde resmî paylaşım yok.');
  liste('m-iddialiste', bekleyen, iddiaCiz, 'Bu konuda doğrulanmamış yaygın iddia yok.');
  if (dogru.length) $('m-iddialiste').append(el('details', {}, el('summary', { textContent: `Haberlerin doğruladığı ${dogru.length} iddia` }), ...dogru.map(iddiaCiz)));
  liste('m-yorumliste', yorum, yorumCiz, 'Bu konuda son üç günde uzman yorumu yok.');
  liste('m-gazeteciliste', suz(v.gazeteciler), gazeteciCiz, 'Bu konuda son üç günde gazeteci paylaşımı yok.');
}
async function sosyalYukle() {
  sosyalV = await api('/api/sosyal');
  $('m-konular').replaceChildren(...[{ id: '', ad: 'Tüm konular' }, ...sosyalV.konular].map((k) => { const b = el('button', { type: 'button', textContent: k.ad, onclick: () => { sosyalKonu = k.id; acik.clear(); sosyalCiz(); } }); b.dataset.id = k.id; return b; }));
  sosyalCiz(); hesapCiz();
  $('m-tgkanal').replaceChildren(...sosyalV.telegram.map((k) => el('li', {}, disBag(`https://t.me/${k.kanal}`, k.ad))));
}
// Telegram'ın kendi gönderi kutusu yalnızca kullanıcı isteyince yüklenir. İçeriği okunmaz, kaydedilmez, yapay zekâya verilmez.
function telegramAc() {
  const m = $('m-tglink').value.trim().match(/^(?:https?:\/\/)?t\.me\/(?:s\/)?(\w{4,40})\/(\d{1,9})(?:\?.*)?$/), k = m && sosyalV.telegram.find((x) => x.kanal.toLowerCase() === m[1].toLowerCase());
  $('m-tgdurum').textContent = !m ? 'Bağlantı okunamadı. Örnek: https://t.me/MFARussia/123' : !k ? 'Bu kanal listede yok. Yalnızca yukarıdaki resmî kanalların gönderileri açılır.' : `${k.ad} kanalının gönderisi. Kaydedilmedi ve yapay zekâya verilmedi.`;
  $('m-tgkutu').replaceChildren(...(k ? [el('iframe', { src: `https://t.me/${k.kanal}/${m[2]}?embed=1`, title: `${k.ad} Telegram gönderisi`, sandbox: 'allow-scripts allow-same-origin allow-popups', referrerpolicy: 'no-referrer' })] : []));
}

// Siber: haberler, ihtimaller, senaryolar ve resmî uyarılar ayrı başlıklarda durur.
let siberV = null, kayitV = null, siberKonu = null;
const SIBER_TUR = { saldiri: 'Saldırı', casusluk: 'Casusluk', suc: 'Siber suç', acik: 'Güvenlik açığı', onlem: 'Önlem ve operasyon', politika: 'Politika ve yaptırım', diger: 'Diğer' };
const SIBER_SABLON = { ...SABLON, sinirli: 'Sınırlı olay' };
const gunYaz = (t) => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const hucre = (ad, ...c) => el('td', { 'data-ad': ad }, ...c);
const ozetCiz = (kutu, l) => $(kutu).replaceChildren(...l.map(([id, n, ad, alt]) => el('li', {}, el('button', { type: 'button', onclick: () => bolumeGit(id) }, el('b', { textContent: n }), el('span', {}, el('strong', { textContent: ad }), el('span', { className: 'ince', textContent: alt }))))));
const kaynakSatir = (k, ...ara) => el('tr', {}, el('td', {}, disBag(k.sayfa, k.ad)), ...ara, el('td', { className: k.tarama?.durum === 'hata' ? 'hata' : '', textContent: !k.tarama ? 'Henüz taranmadı' : k.tarama.durum === 'hata' ? `Alınamadı: ${k.tarama.hata}` : saat(k.tarama.zaman) }));
const siberHaberCiz = (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: SIBER_TUR[x.tur ?? 'diger'] }), ` · ${[siberV?.konular.find((k) => k.id === x.konu)?.ad, x.kaynaklar.length > 1 ? `${x.kaynaklar.length} kaynak yazdı` : '', saat(x.tarih)].filter(Boolean).join(' · ')}`),
  baslikCiz(x), el('p', { className: 'ince' }, x.ozet ? 'Yapay zekâ özeti. Kaynak: ' : 'Güvenilir çeviri üretilemedi, özgün başlık gösteriliyor. Kaynak: ', ...x.kaynaklar.flatMap((k, i) => [i ? ', ' : '', disBag(k.url, k.tur ? `${k.ad} (${k.tur.toLocaleLowerCase('tr')})` : k.ad)])));
const yaptirimCiz = (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: x.kaynak }), ` · ${gunYaz(x.tarih)}`), x.program
  ? el('h3', { textContent: `${x.program.join(', ')} yaptırımları: ${x.islem.map((y, i) => (i ? y.charAt(0).toLocaleLowerCase('tr') + y.slice(1) : y)).join(', ')}` }) : baslikCiz(x),
  el('p', { className: 'ince' }, x.program ? 'Başlık sözlükle çevrildi. ' : x.ozet ? 'Yapay zekâ özeti. ' : 'Güvenilir çeviri üretilemedi, özgün başlık gösteriliyor. ', disBag(x.url, 'Resmî kararı aç')));
const siberKanit = (k) => el('li', {}, `${k.neden} `, disBag(k.url, k.ad), el('span', { className: 'ince', textContent: ` (${[k.kaynak, k.tarih ? gunYaz(k.tarih) : '', k.durum].filter(Boolean).join('; ')})` }));
function siberSenaryo(id, git) {
  siberKonu = id;
  const k = siberV.konular.find((x) => x.id === id);
  for (const b of $('y-konular').children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  $('y-soru').textContent = k.soru; $('y-konuozet').textContent = k.ozet;
  $('y-senaryolar').replaceChildren(...k.senaryolar.map((s, i) => el('details', { className: 'senaryo', open: !i }, el('summary', {}, el('span', { className: 'oran', textContent: oranYaz(s) }), el('span', {}, el('span', { className: 'ince', textContent: SIBER_SABLON[s.sablon] }), el('strong', { textContent: s.baslik }))),
    el('div', {}, el('p', { className: 'anlatim', textContent: s.anlatim }), el('div', { className: 'ikili' }, el('div', { className: 'kanit' }, el('h4', { textContent: 'Destekleyen kanıt' }), el('ul', {}, ...s.destek.map(siberKanit))), el('div', { className: 'kanit' }, el('h4', { textContent: 'Zayıflatan kanıt' }), el('ul', {}, ...s.karsi.map(siberKanit)))),
      el('h4', { textContent: 'Neyi izlemeli?' }), el('ul', {}, ...s.gosterge.map((g) => el('li', { textContent: g })))))));
  const yeni = siberV.haberler.filter((h) => h.konu === id).slice(0, 4);
  $('y-yeni').replaceChildren(...(yeni.length ? [el('h3', { textContent: 'Bu konuda yeni haberler' }), ...yeni.map(siberHaberCiz)] : []));
  $('y-yanitnot').textContent = `Seçili konu: ${k.ad}. Seçenekler açık kaynaktan yapılan değerlendirmedir, resmî görüş değildir.`;
  $('y-yanitic').replaceChildren(el('div', { className: 'yanit' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Seçenek', 'Kazanç', 'Risk'].map((t) => el('th', { scope: 'col', textContent: t })))),
    el('tbody', {}, ...k.secenekler.map((o, i) => el('tr', { className: i === k.oneri ? 'oneri' : '' }, el('td', {}, i === k.oneri ? el('span', { className: 'etiket', textContent: 'Önerilen' }) : null, o.ad), hucre('Kazanç', o.kazanc), hucre('Risk', o.risk))))),
    el('p', { className: 'tetik' }, el('b', { textContent: 'Karar anı: ' }), `${k.tetik}.`)));
  $('y-hazirlik').replaceChildren(el('div', { className: 'hazirlik' }, el('h2', { textContent: 'Hangi senaryo olursa olsun şimdi yapılacaklar' }), el('ul', {}, ...k.simdi.map((x) => el('li', {}, el('b', { textContent: x.is }), el('span', { textContent: x.neden }), el('span', { className: 'kim', textContent: x.kim }))))));
  if (git) bolumeGit('y-senaryo');
}
function siberCiz() {
  const v = siberV, tur = $('y-tur').value, konu_ = $('y-konu').value;
  liste('y-haberliste', v.haberler.filter((h) => (!tur || (h.tur ?? 'diger') === tur) && (!konu_ || h.konu === konu_)), siberHaberCiz, v.haberler.length ? 'Bu süzgeçlere uyan haber yok.' : 'Haberler henüz okunmadı. "Güncelle" düğmesine bas.', siberCiz, 'haberi');
  liste('y-sgbliste', v.sgb.onemli, (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye', textContent: saat(x.tarih) }), el('h3', { textContent: x.baslik }), el('p', { textContent: x.metin }), el('p', { className: 'ince' }, disBag(x.url, 'Duyurunun tamamını aç'))), 'Son 14 günde güvenlik duyurusu yok.', siberCiz, 'duyuruyu');
  liste('y-yaptirimliste', v.yaptirimlar, yaptirimCiz, 'Son 60 günde siber yaptırım kararı bulunamadı.', siberCiz, 'kararı');
  const n = acik.has('y-acik') ? v.aciklar.length : 10;
  $('y-aciktablo').replaceChildren(...v.aciklar.slice(0, n).map((a) => el('tr', {}, el('th', { scope: 'row' }, a.urun.toLowerCase().startsWith(a.uretici.toLowerCase()) ? a.urun : `${a.uretici} ${a.urun}`), hucre('Listeye giriş', gunYaz(a.tarih)),
    hucre('Açık', ...a.cve.slice(0, 3).flatMap((c, i) => [i ? ', ' : '', disBag(c.url, c.ad)]), a.cve.length > 3 ? ` ve ${a.cve.length - 3} açık daha` : '', a.fidye ? el('b', { className: 'al', textContent: ' Fidye saldırılarında kullanıldı.' }) : ''), hucre('Türkiye\'nin duyurusu', a.duyuru ? disBag(a.duyuru.url, a.duyuru.ad) : 'Eşleşen duyuru bulunamadı'))));
  $('y-acikdaha').replaceChildren(...(v.aciklar.length > n ? [el('button', { type: 'button', className: 'dahafazla', textContent: `Kalan ${v.aciklar.length - n} ürünü göster`, onclick: () => { acik.add('y-acik'); siberCiz(); } })] : []));
}
async function siberYukle() {
  const v = siberV = await api('/api/siber');
  const agir = v.haberler.filter((h) => h.tur === 'saldiri' || h.tur === 'casusluk').length, risk = v.konular.map((k) => ({ k, s: k.senaryolar.find((s) => s.sablon === 'tirmanma') })).sort((a, b) => b.s.olasilik - a.s.olasilik)[0];
  ozetCiz('y-ozet', [
    ['y-haber', v.haberler.length, 'Siber haber', agir ? `Son yedi günde ${agir} tanesi saldırı veya casusluk.` : 'Son yedi günde saldırı veya casusluk haberi yok.'],
    ['y-senaryo', v.konular.length, 'Senaryo konusu', `Tırmanma olasılığı en yüksek konu: ${risk.k.ad} (${oranYaz(risk.s)}).`],
    ['y-acik', v.aciklar.length, 'Açığı saldırılarda kullanılan ürün', `Son 14 günde listeye girdi. ${v.aciklar.filter((a) => a.duyuru).length} tanesi için Türkiye'nin duyurusu var.`],
    ['y-sgb', v.sgb.onemli.length, "Türkiye'nin güvenlik duyurusu", `Son 14 günde yayımlandı. Son yedi günde toplam ${v.sgb.hafta} bildirim çıktı.`],
    ['y-yaptirim', v.yaptirimlar.length, 'Siber yaptırım kararı', 'Son 60 günde ABD ve AB kararları.'],
  ]);
  $('y-durum').textContent = v.zaman ? `Son tarama ${saat(v.zaman)}${v.bekleyen ? `, ${v.bekleyen} haber okunmayı bekliyor` : ''}.` : 'Henüz taranmadı. "Güncelle" düğmesine bas.';
  doldur($('y-tur'), [['', 'Hepsi'], ...Object.entries(SIBER_TUR)]); doldur($('y-konu'), [['', 'Hepsi'], ...v.konular.map((k) => [k.id, k.ad])]);
  $('y-ihtimaltablo').replaceChildren(...v.konular.map((k) => el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', onclick: () => siberSenaryo(k.id, true) }, el('span', {}), el('span', { textContent: k.ad }))),
    ...['durum', 'sinirli', 'tirmanma', 'yumusama'].map((t) => { const s = k.senaryolar.find((x) => x.sablon === t); return hucre(SIBER_SABLON[t], el('span', { className: `oran ${t === 'tirmanma' ? 'al' : ''}`, textContent: oranYaz(s) }), s.baslik); }))));
  $('y-senaryonot').textContent = `Önümüzdeki ${v.ufuk} gün için. Yapay zekâ desteğiyle hazırlandı, ${gunYaz(v.guncelleme)}. Kesin tahmin değildir. Bir konu seç, ayrıntı için senaryoya bas.`;
  $('y-konular').replaceChildren(...v.konular.map((k) => { const b = el('button', { type: 'button', textContent: k.ad, onclick: () => siberSenaryo(k.id) }); b.dataset.id = k.id; return b; }));
  $('y-aktortablo').replaceChildren(...v.aktorler.map((a) => el('tr', {}, el('th', { scope: 'row' }, a.ad, el('p', { textContent: a.ulke })), hucre('Kime bağlı?', a.bagli), hucre('Neyi hedef alıyor?', a.hedef), hucre('Türkiye için durum', a.turkiye, el('p', { className: 'ince' }, 'Kaynak: ', ...a.kanit.flatMap((k, i) => [i ? ', ' : '', disBag(k.url, k.kaynak)]))))));
  $('y-sgbnot').textContent = 'Tek bir yerli yazılımı ilgilendiren olağan bildirimler burada gösterilmez, yalnızca sayılır.';
  $('y-kaynaktablo').replaceChildren(...v.kaynaklar.map((k) => kaynakSatir(k, el('td', { textContent: k.ulke }), el('td', { textContent: k.tur }))));
  siberCiz(); siberSenaryo(siberKonu ?? v.konular[0].id);
}

// Çatışma verileri: ülke tablosu, seçilen ülkenin aylık ve yıllık sütun grafikleri.
const sayi = (n) => n.toLocaleString('tr-TR'), ayYaz = (a) => new Date(`${a}-15T12:00:00`).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }), ayAd = (a, b = 'long') => new Date(`${a}-15T12:00:00`).toLocaleDateString('tr-TR', { month: b });
const aySayi = (l, ay) => l.reduce((t, u) => { const a = u.aylar.find((x) => x.ay === ay); return t + (a ? a.kesin + a.denet : 0); }, 0);
const donem = (l) => (l.length > 1 ? `${ayAd(l[0])}-${ayYaz(l.at(-1))}` : ayYaz(l[0]));
let ucdpUlke = null;
// Sütun grafiği. d: [{ad, kisa, parca: [n, n], alt}]; parçalar alttan üste dizilir. Değerler fareyle, dokunarak, ok tuşlarıyla ve tabloyla okunur.
function sutunCiz(kutu, d, { bas, parcaAd }) {
  const top = d.map((x) => x.parca.reduce((a, b) => a + b, 0)), enb = Math.max(...top, 1), us = 10 ** Math.floor(Math.log10(enb)), tavan = Math.max(4, [1, 2, 3, 4, 5, 6, 8, 10].map((k) => k * us).find((k) => k >= enb)), adim = tavan % 4 === 0 || tavan >= 100 ? 4 : tavan % 3 === 0 ? 3 : tavan % 5 === 0 ? 5 : 2;
  const ipucu = el('div', { className: 'ipucu', hidden: true, role: 'status' }), ust = top.indexOf(Math.max(...top)), yaz = new Set(enb > 1 || top[ust] ? [ust] : []);
  if (Math.abs(ust - (d.length - 1)) > d.length / 6) yaz.add(d.length - 1);
  const goster = (i, s) => { const x = d[i]; ipucu.replaceChildren(el('b', { textContent: `${sayi(top[i])} can kaybı` }), el('span', { textContent: x.ad }), ...(parcaAd ? x.parca.map((n, p) => el('span', {}, el('i', { className: `k${p + 1}` }), `${parcaAd[p]}: ${sayi(n)}`)) : [])); ipucu.hidden = false; const sagda = i < d.length / 2; ipucu.style.left = sagda ? `calc(${((i + 1) / d.length) * 100}% + 6px)` : 'auto'; ipucu.style.right = sagda ? 'auto' : `calc(${(1 - i / d.length) * 100}% + 6px)`; for (const z of alan.children) z.classList.toggle('sec', z === s); };
  const kapat = () => { ipucu.hidden = true; for (const z of alan.children) z.classList.remove('sec'); };
  const alan = el('div', { className: 'sutunlar', role: 'group', 'aria-label': `${bas}. Sol ve sağ ok tuşlarıyla gez.`, onpointerleave: kapat, onkeydown: (e) => { const l = [...alan.children], i = l.indexOf(document.activeElement), j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? l.length - 1 : -1; if (i < 0 || !l[j] || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); l[i].tabIndex = -1; l[j].tabIndex = 0; l[j].focus(); } },
    ...d.map((x, i) => { const s = el('div', { className: 'sutun', role: 'img', tabIndex: i === d.length - 1 ? 0 : -1, 'aria-label': `${x.ad}: ${sayi(top[i])} can kaybı`, onpointerenter: () => goster(i, s), onpointerdown: () => goster(i, s), onfocus: () => goster(i, s), onblur: kapat }, yaz.has(i) ? el('span', { textContent: sayi(top[i]) }) : null, ...x.parca.map((n, p) => (n ? el('i', { className: `k${p + 1}`, style: `height:${(n / tavan) * 100}%` }) : null)).reverse()); return s; }));
  const cizgi = Array.from({ length: adim + 1 }, (_, i) => el('div', { className: 'izgara', style: `bottom:${(i / adim) * 100}%` }, el('span', { textContent: sayi((tavan * i) / adim) })));
  $(kutu).replaceChildren(el('div', { className: 'grafik', style: `--sol:${sayi(tavan).length + 1}ch` }, el('div', { className: 'cizim' }, ...cizgi, alan, ipucu), el('div', { className: 'eksen', 'aria-hidden': 'true' }, ...d.map((x) => el('span', { textContent: x.kisa })))),
    el('details', {}, el('summary', { textContent: 'Sayıları tablo olarak göster' }), el('div', { className: 'kaydir ucdptablo' }, el('table', {}, el('thead', {}, el('tr', {}, ...['Dönem', 'Can kaybı', ...(parcaAd ?? [])].map((t) => el('th', { scope: 'col', textContent: t })))), el('tbody', {}, ...d.map((x, i) => el('tr', {}, el('th', { scope: 'row', textContent: x.ad }), el('td', { textContent: sayi(top[i]) }), ...(parcaAd ? x.parca.map((n) => el('td', { textContent: sayi(n) })) : [])))) ))));
}
function ucdpCiz(v, git) {
  $('u-bos').hidden = !!v; $('u-ic').hidden = !v;
  if (!v) return;
  const u = v.ulkeler.find((x) => x.ad === ucdpUlke) ?? v.ulkeler[0], ay = (x, a) => { const z = x.aylar.find((y) => y.ay === a); return z ? z.kesin + z.denet : 0; }, once = v.aylar.at(-2), buYil = `${v.buYil.length > 1 ? `${ayAd(v.buYil[0])}-${ayAd(v.buYil.at(-1))}` : ayAd(v.buYil[0])} ${v.yil}`, oran = (o) => (o === 0 ? 'Yok' : o < 0.01 ? "%1'den az" : `%${Math.round(o * 100)}`);
  ucdpUlke = u.ad;
  $('u-bas').replaceChildren(...['Ülke', ayYaz(v.son), ...(once ? [ayYaz(once)] : []), buYil, 'Denetlenen pay', `${v.gecenYil} toplamı`].map((t) => el('th', { scope: 'col', textContent: t })));
  $('u-tablo').replaceChildren(...v.ulkeler.map((x) => el('tr', { className: x === u ? 'secilen' : '' }, el('th', { scope: 'row' }, el('button', { type: 'button', 'aria-pressed': String(x === u), textContent: x.ad, onclick: () => { ucdpUlke = x.ad; ucdpCiz(v, true); } })),
    hucre(ayYaz(v.son), sayi(ay(x, v.son))), ...(once ? [hucre(ayYaz(once), sayi(ay(x, once)))] : []), hucre(buYil, sayi(x.yil), x.enCok > x.enAz ? el('span', { className: 'ince', textContent: ` ${sayi(x.enAz)}-${sayi(x.enCok)} arası` }) : ''), hucre('Denetlenen pay', oran(x.denetOran)), hucre(`${v.gecenYil} toplamı`, sayi(x.gecen)))));
  $('u-sifir').textContent = v.sifir.length ? `${buYil} döneminde can kaybı kaydı olmayan ülkeler: ${v.sifir.join(', ')}.` : '';
  $('u-ad').textContent = u.ad;
  const enYuksek = [...u.aylar].sort((a, b) => b.kesin + b.denet - a.kesin - a.denet)[0];
  $('u-ozet').textContent = [`${buYil} döneminde ${sayi(u.yil)} can kaybı kaydedildi.`, `En yüksek ay ${ayYaz(enYuksek.ay)} (${sayi(enYuksek.kesin + enYuksek.denet)}).`, u.denetOran >= 0.2 ? `Denetlenen kayıtların payı ${oran(u.denetOran)}; toplam değişebilir.` : '', u.bolge ? `Gazze'nin payı ${sayi(u.bolge.gazze)}, Batı Şeria'nın payı ${sayi(u.bolge.bati)}.` : ''].filter(Boolean).join(' ');
  $('u-aybas').textContent = `Aylara göre can kaybı, ${donem(v.aylar)}`; $('u-yilbas').textContent = `Yıllara göre can kaybı, ${u.yillar[0].yil}-${u.yillar.at(-1).yil}`;
  sutunCiz('u-ay', u.aylar.map((a) => ({ ad: ayYaz(a.ay), kisa: ayAd(a.ay, 'short'), parca: [a.kesin, a.denet] })), { bas: `${u.ad}, aylara göre can kaybı`, parcaAd: ['Netleşmiş', 'Denetlenen'] });
  sutunCiz('u-yil', u.yillar.map((y) => ({ ad: String(y.yil), kisa: y.yil % 10 === 0 || y.yil % 10 === 5 ? String(y.yil) : '', parca: [y.sayi] })), { bas: `${u.ad}, yıllara göre can kaybı` });
  $('u-tarafbas').textContent = `Kimler çatışıyor? ${donem(v.son3)}`;
  $('u-taraf').replaceChildren(...(u.taraflar.length ? u.taraflar.map((t) => el('li', {}, el('b', { textContent: sayi(t.sayi) }), el('span', { textContent: t.ad }))) : [el('li', {}, el('span', { textContent: 'Bu dönemde can kaybı kaydı yok.' }))]));
  $('u-kaynak').replaceChildren('Kaynak: ', disBag('https://ucdp.uu.se/downloads/', 'UCDP'), `, aylık veri sürüm ${v.surumler.join(', ')} (Hegre ve diğerleri, 2020), yıllık veri sürüm ${v.yillikSurum} (Davies ve diğerleri, 2026; Sundberg ve Melander, 2013). Lisans: CC BY 4.0. Türkçe adlar ve toplamlar Tarassut'ta üretildi. Yeni ay çıkınca veri kendiliğinden eklenir.`);
  if (git) { $('u-ad').focus({ preventScroll: true }); $('u-ad').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}

function kayitCiz() {
  const v = kayitV;
  liste('r-kurumliste', v.kurum, (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: x.kaynaklar[0].ad }), ` · ${saat(x.tarih)}`), baslikCiz(x), el('p', { className: 'ince' }, x.kalip ? '' : x.ozet ? 'Yapay zekâ özeti. ' : 'Güvenilir çeviri üretilemedi, özgün başlık gösteriliyor. ', ...x.kaynaklar.flatMap((k, i) => [i ? ', ' : '', disBag(k.url, i ? k.ad : 'Özgün açıklamayı aç')]))), 'Son 14 günde bölgemizle ilgili açıklama yok.', kayitCiz, 'açıklamayı');
  liste('r-yaptirimliste', v.yaptirim, yaptirimCiz, 'Son 45 günde ilgili yaptırım kararı yok.', kayitCiz, 'kararı');
  liste('r-gazeteliste', v.gazete, (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye', textContent: gunYaz(x.tarih) }), el('h3', { textContent: x.baslik }), el('p', { className: 'ince' }, disBag(x.url, 'Resmî Gazete\'de aç'))), 'Son üç haftada ilgili başlık bulunamadı.', kayitCiz, 'başlığı');
}
async function kayitYukle() {
  const v = kayitV = await api('/api/kayitlar'), p = v.petrol, para = (x) => `${x.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} dolar`;
  const fark = (e) => { const f = p.son.fiyat - e.fiyat, y = Math.abs((f / e.fiyat) * 100).toLocaleString('tr-TR', { maximumFractionDigits: 0 }); return y === '0' ? 'Değişmedi' : `O günden bu yana %${y} ${f > 0 ? 'yükseldi' : 'düştü'}`; };
  ozetCiz('r-ozet', [
    ['r-kurum', v.kurum.length, 'BM ve Atom Enerjisi Ajansı açıklaması', 'Son 14 gün.'], ['r-yaptirim', v.yaptirim.length, 'Yaptırım kararı', 'Son 45 gün, ABD ve AB.'], ['r-silah', v.silah.length, 'ABD silah satışı bildirimi', 'Son altı ay, bölge ülkeleri ve NATO komşuları.'],
    ['r-deniz', v.deniz.length, 'Geçerli deniz güvenliği uyarısı', [...new Set(v.deniz.map((x) => x.bolge[0]))].join(', ')], ['r-petrol', p ? Math.round(p.son.fiyat) : '–', 'Brent petrol, dolar', p ? `${gunYaz(p.son.gun)} fiyatı. Bir ay önce ${para(p.ay.fiyat)}.` : 'Fiyat henüz alınmadı.'],
    ...(v.ucdp ? [['r-ucdp', sayi(aySayi(v.ucdp.ulkeler, v.ucdp.son)), 'Çatışmalarda can kaybı', `UCDP tahmini, ${ayYaz(v.ucdp.son)}. En yüksek: ${v.ucdp.ulkeler[0].ad}.`]] : []),
    ['r-gazete', v.gazete.length, 'Resmî Gazete başlığı', 'Savunma, güvenlik ve anlaşmalar.'],
  ]);
  $('r-silahtablo').replaceChildren(...(v.silah.length ? v.silah.map((x) => el('tr', {}, el('th', { scope: 'row', textContent: x.ulke }), hucre('Ne satılıyor?', disBag(x.url, x.urun), el('p', { className: 'ince', textContent: x.ceviri ? `Özgün ad: ${x.ozgun}` : 'Özgün ad, çeviri üretilemedi.' })), hucre('En yüksek tutar', x.tutar || 'Belirtilmedi'), hucre('Yayın tarihi', gunYaz(x.tarih)))) : [el('tr', {}, el('td', { colSpan: 4, textContent: 'İlgili bildirim henüz okunmadı.' }))]));
  $('r-deniztablo').replaceChildren(...v.deniz.map((x) => el('tr', {}, el('th', { scope: 'row', textContent: x.bolge.join(', ') }), hucre('Tehlike', disBag(x.url, x.tehdit)), hucre('Başlangıç', gunYaz(x.bas)), hucre('Geçerlilik sonu', x.son ? gunYaz(x.son) : 'Belirtilmedi'))));
  const kutu = (ad, x, alt) => el('div', {}, el('dt', { textContent: ad }), el('dd', { textContent: para(x.fiyat) }), el('dd', { className: 'ince', textContent: alt }));
  $('r-petrolic').replaceChildren(...(p ? [kutu('Son fiyat', p.son, gunYaz(p.son.gun)), kutu('Bir hafta önce', p.hafta, fark(p.hafta)), kutu('Bir ay önce', p.ay, fark(p.ay)), kutu('Üç ay önce', p.ucay, fark(p.ucay)), kutu('Son üç ayın en yükseği', p.yuksek, gunYaz(p.yuksek.gun)), kutu('Son üç ayın en düşüğü', p.dusuk, gunYaz(p.dusuk.gun))] : []));
  $('r-petrolnot').replaceChildren('Kaynak: ', disBag('https://www.eia.gov/dnav/pet/hist/RBRTED.htm', 'ABD Enerji Bilgi İdaresi (EIA)'), p ? `, son fiyat günü ${gunYaz(p.son.gun)}. Kurum fiyatları birkaç gün gecikmeli yayımlar.` : '.');
  $('r-kaynaktablo').replaceChildren(...v.kaynaklar.map((k) => kaynakSatir(k)));
  kayitCiz(); ucdpCiz(v.ucdp);
}

// Komşu siyaseti: ülke karşılaştırması, takvim, haberler ve her ülkenin kendi sayfası.
let siyasetV = null;
const SIYASET_TUR = { secim: 'Seçim', ic: 'İç siyaset', dis: 'Dış siyaset' };
const IC_DURUM = { saglam: ['Sağlam', 'sakin'], baski: ['Baskı altında', 'izle'], kirilgan: ['Kırılgan', 'sicak'] }, KOMSU_ILISKI = { iyi: ['İyi', 'sakin'], karisik: ['Karışık', 'izle'], gergin: ['Gergin', 'sicak'] }, YON = { iyilesiyor: 'iyileşiyor', ayni: 'değişmiyor', kotulesiyor: 'kötüleşiyor' };
const isaretli = ([ad, sinif], ek = '') => el('span', { className: `isaretli ${sinif}` }, el('b', { textContent: ad }), ek);
const kalanYaz = (n) => (n === 0 ? 'Bugün' : n === 1 ? 'Yarın' : n < 60 ? `${n} gün kaldı` : n < 700 ? `${Math.round(n / 30.4)} ay kaldı` : `${(n / 365.25).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} yıl kaldı`);
const enOlasi = (l) => l.reduce((a, s) => (s.olasilik > a.olasilik ? s : a));
const siyasetHaberCiz = (ulkeYaz) => (x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye' }, el('b', { textContent: SIYASET_TUR[x.tur] ?? 'Siyaset' }), ` · ${[ulkeYaz ? siyasetV.ulkeler.find((u) => u.id === x.ulke)?.ad : '', x.kaynaklar.length > 1 ? `${x.kaynaklar.length} kaynak yazdı` : '', saat(x.tarih)].filter(Boolean).join(' · ')}`), baslikCiz(x),
  el('p', { className: 'ince' }, x.dil === 'Türkçe' ? 'Kaynak: ' : `${x.dil} haberin yapay zekâ çevirisi. Kaynak: `, ...x.kaynaklar.flatMap((k, i) => [i ? ', ' : '', disBag(k.url, k.ad)])));
const takvimCiz = (x, ulkeYaz = true) => el('li', {}, el('b', {}, bas(tarihYaz(x.tarih)), el('span', { className: 'ince', textContent: x.tarih.length === 10 ? kalanYaz(x.kalan) : '' })), el('span', {}, x.secim ? el('span', { className: 'etiket', textContent: 'Seçim' }) : '', ulkeYaz && x.ulkeAd ? `${x.ulkeAd}: ` : '', x.metin, x.kesin || /bekleniyor/.test(x.metin) ? '' : ' (beklenen)', ' ', disBag(x.kaynak.url, x.kaynak.kaynak)));
function siyasetHaberListe() {
  const u = $('p-ulke').value, t = $('p-tur').value, l = siyasetV.ulkeler.flatMap((x) => x.haberler).filter((x) => (!u || x.ulke === u) && (!t || x.tur === t)).sort((a, b) => b.tarih.localeCompare(a.tarih));
  liste('p-haberliste', l, siyasetHaberCiz(true), siyasetV.ulkeler.some((x) => x.haberler.length) ? 'Bu süzgeçlere uyan haber yok.' : 'Ajanlar siyaset haberlerini henüz okumadı. İlk turdan sonra burada görünür.', siyasetHaberListe, 'haberi');
}
// Yatay çubuklar: uzunluk değeri gösterir, sayı her çubuğun yanında yazar.
function cubukCiz(g) {
  const enb = Math.max(...g.satir.map(([, n]) => n)), birim = (n) => (g.birim === 'yuzde' ? `%${n.toLocaleString('tr-TR')}` : `${n} sandalye`);
  return el('figure', { className: 'cubuklar' }, el('figcaption', {}, el('b', { textContent: g.baslik }), el('span', { className: 'ince' }, `${bas(tarihYaz(g.tarih))}. `, disBag(g.kaynak.url, g.kaynak.kaynak))),
    el('ul', {}, ...g.satir.map(([ad, n]) => { const i = el('i', { 'aria-hidden': 'true' }); i.style.width = `${(n / enb) * 100}%`; return el('li', {}, el('span', { textContent: ad }), el('span', { className: 'yolu' }, i), el('b', { textContent: birim(n) })); })),
    g.not ? el('p', { className: 'ince', textContent: g.not }) : null);
}
function siyasetUlke(u) {
  const maddeler = (ad, l) => el('div', {}, el('h4', { textContent: ad }), el('ul', {}, ...l.map((m) => el('li', {}, `${m.metin} `, el('span', { className: 'ince' }, ...m.kaynak.flatMap((k, i) => [i ? ', ' : '', disBag(k.url, k.kaynak)]))))));
  const tarihler = siyasetV.takvim.filter((t) => t.ulke === u.id), sirali = [...u.senaryolar].sort((a, b) => b.olasilik - a.olasilik);
  $(`p-${u.id}`).replaceChildren(el('h2', { textContent: u.ad }), el('p', { className: 'aciklama', textContent: u.ozet }),
    el('dl', { className: 'kunyetablo' }, ...[['Yönetim', u.yonetim], ['İç durum', isaretli(IC_DURUM[u.durum]), u.durumNeden], ['Türkiye ile ilişkisi', isaretli(KOMSU_ILISKI[u.iliski], `, ${YON[u.yon]}`), u.iliskiNeden]].map(([ad, a, b]) => el('div', {}, el('dt', { textContent: ad }), el('dd', {}, a, b ? el('span', { className: 'neden', textContent: b }) : null)))),
    el('div', { className: 'ucsutun' }, maddeler('İç siyaset', u.ic), maddeler('Dış siyaset', u.dis), maddeler('Türkiye ile ilişkiler', u.turkiye)),
    el('div', { className: 'fark' }, el('p', {}, el('b', { textContent: "Türkiye'ye etkisi: " }), u.etki), el('p', {}, el('b', { textContent: 'Öneri: ' }), u.oneri)),
    el('h3', { className: 'altbaslik', textContent: 'Sıradaki seçim' }),
    el('div', { className: u.grafik ? 'ikili' : '' }, el('div', {}, el('p', {}, el('strong', { textContent: u.secim.ad }), u.secim.tarih ? `: ${tarihYaz(u.secim.tarih)}${u.secim.kalan != null ? ` (${kalanYaz(u.secim.kalan).toLocaleLowerCase('tr')})` : ''}` : ': tarihi belli değil'), u.secim.tarih && u.secim.metin === bas(tarihYaz(u.secim.tarih)) ? '' : el('p', { textContent: u.secim.metin }), el('p', { className: 'ince', textContent: u.secim.kural }),
      tarihler.length ? el('ol', { className: 'takvim' }, ...tarihler.map((t) => takvimCiz(t, false))) : null), u.grafik ? cubukCiz(u.grafik) : null),
    el('h3', { className: 'altbaslik', textContent: 'Olası gidişatlar' }), el('p', { className: 'soru' }, el('b', { textContent: u.soru }), ` Süre sonu: ${gunYaz(`${u.bitis}T12:00:00`)}.`),
    el('div', {}, ...sirali.map((s, i) => el('details', { className: 'senaryo', open: !i }, el('summary', {}, el('span', { className: 'oran', textContent: oranYaz(s) }), el('span', {}, el('span', { className: 'ince', textContent: i ? 'Diğer olasılık' : 'En olası' }), el('strong', { textContent: s.baslik }))),
      el('div', {}, el('p', { className: 'anlatim', textContent: s.anlatim }), el('p', { className: 'anlatim' }, el('b', { textContent: "Türkiye'ye etkisi: " }), s.etki),
        el('div', { className: 'ikili' }, ...[['Destekleyen kanıt', s.destek], ['Zayıflatan kanıt', s.karsi]].map(([ad, l]) => el('div', { className: 'kanit' }, el('h4', { textContent: ad }), el('ul', {}, ...l.map((k) => el('li', {}, `${k.neden} `, disBag(k.url, k.ad), el('span', { className: 'ince', textContent: ` (${[k.kaynak, k.tarih ? tarihYaz(k.tarih) : ''].filter(Boolean).join('; ')})` }))))))),
        el('h4', { textContent: 'Neyi izlemeli?' }), el('ul', {}, ...s.gosterge.map((g) => el('li', { textContent: g }))))))),
    el('p', { className: 'ince aciklama', textContent: `Yüzdeler açık kaynağa dayanan yargıdır, resmî görüş değildir. Yapay zekâ desteğiyle ${gunYaz(siyasetV.guncelleme)} tarihinde yazıldı. Süre dolunca sonucu Tahmin karnesinde işaretlenir.` }),
    el('h3', { className: 'altbaslik', textContent: 'Son siyaset haberleri' }), el('div', { id: `p-h-${u.id}` }));
  const ciz = () => liste(`p-h-${u.id}`, u.haberler, siyasetHaberCiz(false), 'Son dört günde bu ülkeden okunan siyaset haberi yok.', ciz, 'haberi');
  ciz();
}
async function siyasetYukle() {
  const v = siyasetV = await api('/api/siyaset'), kirilgan = v.ulkeler.filter((u) => u.durum === 'kirilgan'), gergin = v.ulkeler.filter((u) => u.iliski === 'gergin'), haber = v.ulkeler.flatMap((u) => u.haberler);
  const yakin = v.takvim.find((t) => t.kesin && t.tarih.length === 10);
  ozetCiz('p-ozet', [
    ['p-tablo', kirilgan.length, 'Ülkede iç durum kırılgan', `${kirilgan.map((u) => u.ad).join(', ')}.`],
    ['p-tablo', gergin.length, 'Ülkeyle ilişki gergin', gergin.length ? `${gergin.map((u) => u.ad).join(', ')}.` : 'Gergin ilişki yok.'],
    ...(yakin ? [['p-takvim', yakin.kalan, 'Gün sonra sıradaki tarih', `${yakin.ulkeAd ? `${yakin.ulkeAd}, ` : ''}${gunYaz(`${yakin.tarih}T12:00:00`)}: ${yakin.metin}`]] : []),
    ['p-haber', haber.length, 'Siyaset haberi', haber.length ? `Son dört günde okundu. ${haber.filter((h) => h.tur === 'secim').length} tanesi seçimle ilgili.` : 'Ajanların ilk turundan sonra görünür.'],
  ]);
  $('p-bakis').replaceChildren(...v.bakis.map((b) => el('article', { className: 'baslikkart' }, el('h3', { textContent: b.baslik }), el('p', { textContent: b.metin }), el('dl', {}, el('dt', { textContent: 'Türkiye ne yapmalı?' }), el('dd', { textContent: b.ne })),
    el('p', { className: 'ince' }, 'İlgili ülkeler: ', ...b.ulkeler.flatMap((u, i) => [i ? ', ' : '', el('button', { type: 'button', className: 'baglanti', textContent: u.ad, onclick: () => bolumeGit(`p-${u.id}`) })])))));
  $('p-tablo').replaceChildren(...v.ulkeler.map((u) => { const s = enOlasi(u.senaryolar); return el('tr', {}, el('th', { scope: 'row' }, el('button', { type: 'button', onclick: () => bolumeGit(`p-${u.id}`) }, el('span', { textContent: u.ad }))),
    hucre('İç durum', isaretli(IC_DURUM[u.durum]), el('span', { className: 'neden', textContent: u.durumNeden })), hucre('Türkiye ile ilişkisi', isaretli(KOMSU_ILISKI[u.iliski], `, ${YON[u.yon]}`), el('span', { className: 'neden', textContent: u.iliskiNeden })),
    hucre('Sıradaki seçim', el('strong', { textContent: u.secim.tarih ? bas(tarihYaz(u.secim.tarih)) : 'Tarihi belli değil' }), el('span', { className: 'neden', textContent: u.secim.ad })), hucre('En olası gidişat', el('span', { className: 'oran', textContent: oranYaz(s) }), s.baslik)); }));
  $('p-not').textContent = `Değerlendirmeler ve yüzdeler yapay zekâ desteğiyle ${gunYaz(v.guncelleme)} tarihinde açık kaynaklardan yazıldı; resmî görüş değildir. Her ülkenin yüzdesi kendi sorusu ve süresi içindir, ülkeler arasında karşılaştırılmaz. Haberler ajanların her turunda yenilenir.`;
  $('p-takvimliste').replaceChildren(...v.takvim.map((t) => takvimCiz(t)));
  doldur($('p-ulke'), [['', 'Bütün ülkeler'], ...v.ulkeler.map((u) => [u.id, u.ad])]); doldur($('p-tur'), [['', 'Hepsi'], ...Object.entries(SIYASET_TUR)]);
  siyasetHaberListe(); v.ulkeler.forEach(siyasetUlke);
}

// Mavi Vatan: deniz yetki alanlarıyla ilgili her şey ayrı başlıklarda.
async function maviYukle() {
  const [v] = await Promise.all([api('/api/mavivatan'), hepsiniYukle()]);
  const d = dosyaVeri.find((x) => x.id === 'doguakdeniz'), t = temel('doguakdeniz'), a = arzV.konular.doguakdeniz;
  const sirali = [...t.senaryolar].sort((x, z) => z.olasilik - x.olasilik), en = sirali[0], bugun = new Date().toISOString().slice(0, 10);
  const sicak = v.basliklar.filter((b) => b.sinif === 'sicak'), sonraki = v.takvim.filter((x) => x.kesin && x.tarih >= bugun).sort((x, z) => x.tarih.localeCompare(z.tarih))[0];
  ozetCiz('v-ozet', [
    ['v-baslik', v.basliklar.length, 'Anlaşmazlık başlığı', `${sicak.length} tanesi önümüzdeki 90 günde sahada gerilim çıkarabilir: ${sicak.map((b) => b.ad).join(', ')}.`],
    ['v-haber', v.haberler.length, 'Haber', 'Son yedi gün, güven puanı 35 ve üstü.'],
    ['v-ihtimal', `%${en.olasilik}`, 'En olası gidişat', `${en.baslik}. Olasılık aralığı ${oranYaz(en)}.`],
    ...(sonraki ? [['v-takvim', Math.ceil((Date.parse(sonraki.tarih) - Date.now()) / 864e5), 'Gün kaldı', `${gunYaz(sonraki.tarih)}: ${sonraki.metin}.`]] : []),
  ]);
  $('v-not').textContent = `Başlıklar, senaryolar ve seçenekler yapay zekâ desteğiyle ${gunYaz(v.guncelleme)} tarihinde açık kaynaklardan derlendi. Bu bir değerlendirmedir, resmî görüş değildir.`;
  $('v-nediric').replaceChildren(...v.nedir.map((p) => el('p', { textContent: p })));
  const SINIF = { sicak: 'Gerilim çıkarabilir', izle: 'İzlenmeli', sakin: 'Sakin' };
  $('v-basliklar').replaceChildren(...v.basliklar.map((b) => el('article', { className: `baslikkart ${b.sinif}` },
    el('p', { className: 'kunye' }, el('b', { textContent: SINIF[b.sinif] }), ` · ${b.durum} · Son gelişme: ${tarihYaz(b.tarih)}`),
    el('h3', { textContent: b.ad }), el('p', { textContent: b.son }),
    el('dl', {}, el('dt', { textContent: 'Türkiye ne diyor?' }), el('dd', { textContent: b.turkiye }), el('dt', { textContent: 'Karşı taraf ne diyor?' }), el('dd', { textContent: b.karsi }), el('dt', { textContent: 'İzlenecek adım' }), el('dd', { textContent: b.esik })),
    el('p', { className: 'ince' }, 'Kaynak: ', ...b.kaynak.flatMap(([ad, url], i) => [i ? ', ' : '', disBag(url, ad)])))));
  $('v-haberliste').replaceChildren(...(v.haberler.length ? v.haberler.map((o) => el('li', {}, el('div', { className: 'satir' }, el('b', { textContent: o.puan }),
    el('span', {}, el('strong', { textContent: o.ozet }), el('span', { className: 'ince' }, `${TUR[o.tur] ?? 'Diğer'} · ${saat(o.son)} · ${o.bagimsiz} bağımsız kaynak · `, o.url ? disBag(o.url, o.kaynak) : ''))))) : [el('li', { className: 'bos' }, el('p', { textContent: 'Son yedi günde bu konuda güven puanı 35 ve üstü haber yok.' }))]));
  $('v-ihtimalnot').textContent = `${d.soru} Önümüzdeki ${d.ufuk} gün için, ${gunYaz(t.zaman)} tarihli tahmin. Yüzdeler yargıya dayanır; yeni haberlerle sınırlı ölçüde değişir.`;
  $('v-ihtimaltablo').replaceChildren(...sirali.map((s) => el('tr', {}, el('th', { scope: 'row', textContent: SABLON[s.sablon] }), hucre('Olasılık', el('span', { className: `oran ${s.sablon === a.tehlike ? 'al' : ''}`, textContent: oranYaz(s) })), hucre('Ne olur?', el('strong', { textContent: s.baslik }), el('p', { className: 'ince', textContent: s.anlatim })))));
  $('v-senaryoac').onclick = () => konuyaGit('doguakdeniz', en.sablon);
  $('v-yanitic').replaceChildren(el('p', { className: 'giris' }, el('b', { textContent: 'Öneri: ' }), a.oneri), el('p', {}, el('b', { textContent: "Türkiye'nin çıkarı: " }), a.cikar),
    el('div', { className: 'hazirlik' }, el('h3', { textContent: 'Hangi senaryo olursa olsun şimdi yapılacaklar' }), el('ul', {}, ...a.simdi.map((x) => el('li', {}, el('b', { textContent: x.is }), el('span', { textContent: x.neden }), el('span', { className: 'kim', textContent: x.kim }))))),
    el('p', {}, el('b', { textContent: 'Kaçınılması gerekenler: ' }), `${a.kacin.join('; ')}.`),
    el('p', { className: 'ince', textContent: 'Her senaryo için üç seçenek, kazanç ve riskleriyle Senaryolar sayfasındadır. Seçenekler açık kaynaktan yapılan değerlendirmedir, resmî görüş değildir.' }));
  $('v-takvimliste').replaceChildren(...v.takvim.map((x) => el('li', { className: x.tarih < bugun.slice(0, x.tarih.length) ? 'gecti' : '' }, el('b', { textContent: bas(tarihYaz(x.tarih)) }), el('span', { textContent: x.metin }), x.kesin ? null : el('span', { className: 'ince', textContent: ' (beklenen)' }))));
  const kay = new Map(v.basliklar.flatMap((b) => b.kaynak.map(([ad, url]) => [url, ad])));
  $('v-kaynaknot').textContent = `${kay.size} sayfa. Bazı Yunan ve Türk sitelerine otomatik erişim kapalı olduğu için yalnızca açılabilen sayfalar kullanıldı. Ege'deki hava sahası ihlallerinin sayıları doğrulanamadığı için alınmadı.`;
  $('v-kaynakliste').replaceChildren(...[...kay].map(([url, ad]) => el('li', {}, disBag(url, ad))));
}

// Tahmin karnesi: süresi dolan tahmin kullanıcıya sorulur, karne puanı hesaplar.
const puanYaz = (x) => (x == null ? '–' : x.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
async function sonucIsaretle(id, sonuc, not) {
  try { await api('/api/karne', { id, sonuc, not }); await karneYukle(); } catch (e) { hataGoster(e); }
}
async function karneYukle() {
  const v = await api('/api/karne'), o = v.ozet;
  const enO = (l) => l.reduce((a, s) => (s.olasilik > a.olasilik ? s : a));
  ozetCiz('k-ozet', [
    ['k-bekleyenbant', o.toplam, 'Kayıtlı tahmin', o.ilkBitis ? `İlk süre ${gunYaz(o.ilkBitis)} günü doluyor.` : 'Süresi dolmamış tahmin yok.'],
    ['k-dolanbant', o.bekleyen, 'İşaret bekleyen tahmin', o.bekleyen ? 'Süresi doldu, ne gerçekleştiği işaretlenmedi.' : 'Şu an işaret bekleyen tahmin yok.'],
    ['k-bitenbant', o.isaretli ? `${o.tuttu}/${o.isaretli}` : '–', 'En olası dediğimiz gerçekleşti', o.isaretli ? 'İşaretlenen tahminler içinde.' : 'Henüz işaretlenen tahmin yok.'],
    ['k-bitenbant', puanYaz(o.ilk), 'Ortalama hata puanı', o.isaretli ? `Bilgisiz tahminin puanı ${puanYaz(o.esit)}, haberlerle güncellenmiş hâlinki ${puanYaz(o.son)}. Düşük olan iyidir.` : '0 kusursuz, 2 tamamen yanlış. İlk sonuçlar süreler dolunca çıkar.'],
  ]);
  const dolan = v.tahminler.filter((x) => x.doldu && !x.sonuc), suren = v.tahminler.filter((x) => !x.doldu && !x.sonuc), biten = v.tahminler.filter((x) => x.sonuc);
  $('k-dolan').replaceChildren(...(dolan.length ? dolan.map((x) => {
    const not = el('input', { type: 'text', maxLength: 300, placeholder: 'Neden? (isteğe bağlı)' });
    return el('article', { className: 'paylasim' }, el('p', { className: 'kunye', textContent: `Verildi ${gunYaz(x.verildi)} · Süre sonu ${gunYaz(x.bitis)}` }), el('h3', { textContent: x.ad }), el('p', { textContent: x.soru }),
      el('div', { className: 'isaret', role: 'group', 'aria-label': 'Gerçekleşen senaryo' }, ...x.ilk.map((s) => el('button', { type: 'button', onclick: () => sonucIsaretle(x.id, s.sablon, not.value) }, el('span', { className: 'oran', textContent: `%${s.olasilik}` }), s.baslik)),
        el('button', { type: 'button', onclick: () => sonucIsaretle(x.id, 'hicbiri', not.value), textContent: 'Hiçbiri' })), el('label', { className: 'genis' }, 'Not', not));
  }) : [el('p', { className: 'bos', textContent: o.ilkBitis ? `Şu an süresi dolan tahmin yok. İlk tahminin süresi ${gunYaz(o.ilkBitis)} günü doluyor; o gün burada sorulur.` : 'Şu an süresi dolan tahmin yok.' })]));
  $('k-tablo').replaceChildren(...(suren.length ? suren.map((x) => { const i = enO(x.ilk), s = x.son.find((z) => z.sablon === i.sablon);
    return el('tr', {}, el('th', { scope: 'row' }, x.ad, x.yenilendi ? el('p', { className: 'ince', textContent: `${gunYaz(x.yenilendi)} tarihinde yerine yenisi yazıldı; bu hâliyle puanlanacak.` }) : null),
      hucre('Verildi', gunYaz(x.verildi)), hucre('Süre sonu', gunYaz(x.bitis)), hucre('En olası gidişat', el('strong', { textContent: i.baslik }), el('p', { className: 'ince', textContent: s && s.olasilik !== i.olasilik ? `İlk %${i.olasilik}, şimdi %${s.olasilik}` : `%${i.olasilik}` })));
  }) : [el('tr', {}, el('td', { colSpan: 4, textContent: 'Süresi dolmamış tahmin yok.' }))]));
  $('k-biten').replaceChildren(...(biten.length ? biten.map((x) => el('article', { className: 'paylasim' }, el('p', { className: 'kunye', textContent: `Verildi ${gunYaz(x.verildi)} · Süre sonu ${gunYaz(x.bitis)} · İşaretlendi ${gunYaz(x.isaretlendi)}` }), el('h3', { textContent: x.ad }),
    el('p', {}, el('b', { textContent: 'Gerçekleşen: ' }), x.sonuc === 'hicbiri' ? 'Hiçbiri' : x.ilk.find((s) => s.sablon === x.sonuc)?.baslik, `. En olası dediğimiz ${x.puan.tuttu ? 'gerçekleşti' : 'gerçekleşmedi'}.`),
    el('p', { textContent: `Hata puanı ${puanYaz(x.puan.ilk)}; haberlerle güncellenmiş hâli ${puanYaz(x.puan.son)}; bilgisiz tahmin ${puanYaz(x.puan.esit)}.` }),
    x.not ? el('p', { className: 'ince', textContent: `Not: ${x.not}` }) : null,
    el('button', { type: 'button', className: 'baglanti', textContent: 'İşareti geri al', onclick: () => sonucIsaretle(x.id, null) })))
    : [el('p', { className: 'bos', textContent: 'Henüz sonuçlanan tahmin yok.' })]));
}

const hataGoster = (e) => { $('durum').textContent = e instanceof TypeError ? 'Uygulamaya ulaşılamıyor. Sunucunun çalıştığını kontrol et.' : e.message; };
// Sıra, menüdeki sırayla aynıdır.
const SEKME = { arz: arzYukle, bugun: bugunYukle, ajanlar: ajanYukle, siyaset: siyasetYukle, mavivatan: maviYukle, siber: siberYukle, sosyal: sosyalYukle, kayitlar: kayitYukle, senaryolar: senaryoYukle, karne: karneYukle, anlasmalar: anlasmaYukle, kaynaklar: kaynakYukle };
const ACIKLAMA = {
  arz: 'Komutana sunulacak tek sayfalık özet: dünden bu yana değişenler, karar gerektiren konular ve yedi konunun görünümü. Yazdırılabilir.',
  bugun: 'Son günün askerî ve diplomatik olayları, haritada ve güven puanıyla. Süzgeçlerle tür, ülke ve puana göre daraltılır.',
  ajanlar: 'Her komşu ülkenin yerel ve ulusal basınını ve gazetecilerini düzenli tarayan ajanlar, ülke ülke raporlarıyla.',
  siyaset: 'Komşu ülkelerin iç ve dış siyaseti, Türkiye ile ilişkisi, seçim takvimi, siyaset haberleri ve olası seçim sonuçları.',
  mavivatan: 'Deniz yetki alanlarıyla ilgili anlaşmazlıklar, haberler, ihtimaller, Türkiye\'nin seçenekleri ve önümüzdeki tarihler.',
  siber: 'Siber saldırı haberleri, Türkiye\'nin resmî uyarıları, saldırılarda kullanılan açıklar ve siber senaryolar.',
  sosyal: 'Resmî kurumların, uzmanların ve tarafların açık paylaşımları: hangi konu olağandan çok konuşuluyor, kim ne diyor.',
  kayitlar: 'Kurumların kendi belgeleri: BM açıklamaları, yaptırımlar, silah satışları, deniz uyarıları, petrol fiyatı, çatışma verileri, Resmî Gazete.',
  senaryolar: 'Her konu için olası gidişatlar, yüzdeleri, haritası ve Türkiye\'nin seçenekleri.',
  karne: 'Verilen tahminlerin sonradan ne kadar tuttuğu. Süresi dolan tahminin sonucunu burada sen işaretlersin.',
  anlasmalar: 'Hangi ülke kiminle ittifak, iş birliği, ateşkes veya gerilim içinde.',
  kaynaklar: 'Okunan haber kaynakları, notları ve güven puanının nasıl hesaplandığı.',
};
// Sol menü iki düzeylidir: sayfa ve alt başlığı. Alt başlık ayrı bir sayfa gibi açılır, böylece uzun sayfa oluşmaz.
// Anahtar, bölümün kimliğidir (data-bolum ya da id); boş anahtar sayfanın genel görünümüdür.
const BOLUM = {
  ajanlar: [['', 'Genel görünüm'], ['j-yunanistan', 'Yunanistan'], ['j-kibris', 'Kıbrıs'], ['j-bulgaristan', 'Bulgaristan'], ['j-romanya', 'Romanya'], ['j-suriye', 'Suriye'], ['j-lubnan', 'Lübnan'], ['j-irak', 'Irak'], ['j-iran', 'İran'], ['j-ermenistan', 'Ermenistan'], ['j-azerbaycan', 'Azerbaycan'], ['j-gurcistan', 'Gürcistan'], ['j-rusya', 'Rusya'], ['j-ukrayna', 'Ukrayna']],
  siyaset: [['', 'Genel görünüm'], ['p-takvim', 'Seçim takvimi'], ['p-haber', 'Siyaset haberleri'], ['p-yunanistan', 'Yunanistan'], ['p-kktc', 'KKTC'], ['p-gkry', 'GKRY'], ['p-bulgaristan', 'Bulgaristan'], ['p-romanya', 'Romanya'], ['p-suriye', 'Suriye'], ['p-lubnan', 'Lübnan'], ['p-irak', 'Irak'], ['p-iran', 'İran'], ['p-ermenistan', 'Ermenistan'], ['p-azerbaycan', 'Azerbaycan'], ['p-gurcistan', 'Gürcistan'], ['p-rusya', 'Rusya'], ['p-ukrayna', 'Ukrayna']],
  mavivatan: [['', 'Genel görünüm'], ['v-nedir', 'Mavi Vatan nedir?'], ['v-baslik', 'Anlaşmazlık başlıkları'], ['v-haber', 'Haberler'], ['v-ihtimal', 'İhtimaller'], ['v-yanit', 'Türkiye ne yapmalı?'], ['v-takvim', 'Önümüzdeki tarihler'], ['v-kaynak', 'Kaynaklar']],
  siber: [['', 'Genel görünüm'], ['y-haber', 'Haberler'], ['y-ihtimal', 'İhtimaller'], ['y-senaryo', 'Senaryolar ve öneriler'], ['y-aktor', 'Saldırgan gruplar'], ['y-acik', 'Kullanılan açıklar'], ['y-sgb', 'Resmî uyarılar'], ['y-yaptirim', 'Yaptırımlar'], ['y-kaynak', 'Kaynaklar']],
  sosyal: [['', 'Genel görünüm'], ['m-gundem', 'Çok konuşulanlar'], ['m-soylem', 'Tarafların anlatımı'], ['m-resmi', 'Resmî açıklamalar'], ['m-iddia', 'Doğrulanmayan iddialar'], ['m-yorum', 'Uzman yorumları'], ['m-gazeteci', 'Gazeteci ve yorumcular'], ['m-ag', 'Taranan ağlar'], ['m-tg', 'Telegram kanalları']],
  kayitlar: [['', 'Genel görünüm'], ['r-kurum', 'BM ve Atom Enerjisi Ajansı'], ['r-yaptirim', 'Yaptırımlar'], ['r-silah', 'ABD silah satışları'], ['r-deniz', 'Deniz uyarıları'], ['r-petrol', 'Petrol fiyatı'], ['r-ucdp', 'Çatışma verileri'], ['r-gazete', 'Resmî Gazete'], ['r-tbmm', 'TBMM'], ['r-kaynak', 'Kaynaklar']],
};
const bolum = Object.fromEntries(Object.keys(BOLUM).map((s) => [s, '']));
const acikDallar = new Set(), yuklenen = new Set();
let menuKonular = [];
const dallar = (ad) => (ad === 'senaryolar' ? menuKonular : BOLUM[ad] ?? []);
const seciliDal = (ad) => (ad === 'senaryolar' ? konu : bolum[ad]);
const acikSayfa = () => Object.keys(SEKME).find((s) => !$(s).hidden);
const adres = (ad) => { const d = seciliDal(ad); return `#${ad}${d ? `/${d}` : ''}`; };
function menuKur() {
  for (const ad of Object.keys(SEKME)) {
    const t = $(`t-${ad}`), li = t.parentElement;
    t.title = ACIKLAMA[ad]; t.onclick = () => ac(ad);
    const kalem = el('div', { className: 'kalem' }); t.replaceWith(kalem); kalem.append(t);
    if (ad !== 'senaryolar' && !BOLUM[ad]) continue;
    kalem.append(el('button', { type: 'button', id: `o-${ad}`, className: 'dalok', 'aria-label': `${t.textContent} alt başlıkları`, 'aria-controls': `d-${ad}`, onclick: () => { if (!acikDallar.delete(ad)) acikDallar.add(ad); menuCiz(); } }));
    li.append(el('ul', { id: `d-${ad}`, className: 'dal' }));
  }
  api('/api/arz').then((a) => { menuKonular = a.sira.map((id) => [id, a.konular[id].kisa]); menuCiz(); }).catch(hataGoster);
}
function menuCiz() {
  const simdi = acikSayfa();
  const dugme = (ad, [id, metin]) => { const b = el('button', { type: 'button', textContent: metin, onclick: () => ac(ad, id) }); b.dataset.id = id; if (ad === simdi && id === (seciliDal(ad) ?? '')) b.setAttribute('aria-current', 'page'); return b; };
  for (const ad of Object.keys(SEKME)) {
    $(`t-${ad}`).closest('li').className = ad === simdi ? 'secili' : '';
    if (ad === simdi) $(`t-${ad}`).setAttribute('aria-current', 'page'); else $(`t-${ad}`).removeAttribute('aria-current');
    const d = $(`d-${ad}`);
    if (!d) continue;
    d.hidden = !acikDallar.has(ad); $(`o-${ad}`).setAttribute('aria-expanded', String(!d.hidden));
    // Odak menüdeyse yeniden çizim onu düşürmesin.
    const odak = d.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    d.replaceChildren(...dallar(ad).map((x) => el('li', {}, dugme(ad, x))));
    if (odak != null) [...d.querySelectorAll('button')].find((b) => b.dataset.id === odak)?.focus({ preventScroll: true });
  }
  if (!simdi) return;
  const l = dallar(simdi), ad = $(`t-${simdi}`).textContent, alt = l.find(([id]) => id === (seciliDal(simdi) ?? ''))?.[1];
  $('altmenu').hidden = !l.length;
  $('altmenu').replaceChildren(...l.map((x) => dugme(simdi, x)));
  const s = $('altmenu').querySelector('[aria-current]');
  if (s) $('altmenu').scrollLeft = s.offsetLeft - 24;
  $('yol').replaceChildren(el('b', { textContent: ad }), ...(alt ? [el('span', { 'aria-hidden': 'true', textContent: ' › ' }), alt] : []));
  document.title = `${alt && alt !== 'Genel görünüm' ? `${alt}, ` : ''}${ad} | Tarassut`;
}
function bolumGoster(ad) {
  for (const c of $(ad).children) { const b = c.dataset.bolum ?? c.id; c.classList.toggle('kapali', b === '*' ? ['m-ag', 'm-tg'].includes(bolum[ad]) : b !== bolum[ad]); }
}
const yukle = (ad) => SEKME[ad]().then(() => { yuklenen.add(ad); menuCiz(); });
// gecmis: 'ekle' geri düğmesi için kayıt açar, 'degistir' adresi düzeltir, 'yok' geri düğmesinden gelir.
function sekme(ad, gecmis = 'ekle') {
  const ayni = !$(ad).hidden && yuklenen.has(ad) && (ad in BOLUM || ad === 'senaryolar');
  if ($(ad).hidden || !acikDallar.has(ad)) { acikDallar.clear(); acikDallar.add(ad); }
  for (const s of Object.keys(SEKME)) $(s).hidden = s !== ad;
  if (ad in BOLUM) bolumGoster(ad);
  if (gecmis === 'ekle' && location.hash !== adres(ad)) history.pushState(null, '', adres(ad));
  else if (gecmis === 'degistir') history.replaceState(null, '', adres(ad));
  menuCiz();
  // Aynı sayfanın alt başlıkları arasında gezerken veri yeniden istenmez.
  if (ayni) { if (ad === 'senaryolar') konuSec(konu); return Promise.resolve(); }
  return yukle(ad).catch(hataGoster);
}
// Menüden, karttan veya bağlantıdan sayfa açar. alt: alt başlık ya da senaryo konusu.
function ac(ad, alt = '', s = 'durum', gecmis = 'ekle') {
  if (ad === 'senaryolar') {
    if (alt) { if (alt !== konu || s !== sablon) cizilen = ''; if (alt !== konu) panel = 'degerlendirme'; konu = alt; sablon = s; }
  } else if (ad in BOLUM) bolum[ad] = BOLUM[ad].some(([id]) => id === alt) ? alt : '';
  const p = sekme(ad, gecmis);
  scrollTo(0, 0); menuAc(false);
  return p;
}
function bolumeGit(id) {
  const ad = $(id).closest('section').id;
  if (ad in BOLUM && $(id).parentElement.id === ad) ac(ad, $(id).dataset.bolum ?? id); else $(id).scrollIntoView({ block: 'center' });
}
function adrestenAc(gecmis) {
  const [ad, alt = ''] = location.hash.slice(1).split('/');
  if (!(ad in SEKME)) return false;
  ac(ad, /^[a-z-]{1,20}$/.test(alt) ? alt : '', 'durum', gecmis);
  return true;
}
addEventListener('popstate', () => adrestenAc('yok'));
// Dar ekranda menü soldan açılır; açıkken arkadaki sayfa kullanılamaz.
function menuAc(ac_) {
  if (document.body.classList.contains('menuacik') === ac_) return;
  document.body.classList.toggle('menuacik', ac_);
  $('ortu').hidden = !ac_; $('menu-ac').setAttribute('aria-expanded', String(ac_));
  for (const e of [document.querySelector('.ust'), $('altmenu'), $('icerik')]) e.inert = ac_;
  (ac_ ? $('menu-kapat') : $('menu-ac')).focus({ preventScroll: true });
}
$('menu-ac').onclick = () => menuAc(true);
$('menu-kapat').onclick = $('ortu').onclick = () => menuAc(false);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) menuAc(false); });
matchMedia('(min-width:1080px)').addEventListener('change', (e) => { if (e.matches) menuAc(false); });
$('kilavuz-sekmeler').replaceChildren(...Object.keys(SEKME).flatMap((s) => [
  el('dt', {}, el('button', { type: 'button', textContent: $(`t-${s}`).textContent, onclick: () => { $('kilavuz').close(); ac(s); } })),
  el('dd', { textContent: ACIKLAMA[s] }),
]));
$('yardim').onclick = () => $('kilavuz').showModal();
// Ağ modu açıksa bu bilgisayardaki sayfada "Telefondan aç" düğmesi çıkar; telefona adres ve kod verilmez.
api('/api/ag').then((a) => {
  if (!a.acik || !a.adresler.length) return;
  $('telefon-adres').textContent = a.adresler.join(' veya ');
  $('telefon-kod').textContent = a.kod;
  $('telefon').hidden = false;
}).catch(() => {});
$('telefon').onclick = () => $('telefonp').showModal();
$('telefon-kapat').onclick = $('telefon-tamam').onclick = () => $('telefonp').close();
$('telefonp').onclick = (e) => { if (e.target === $('telefonp')) $('telefonp').close(); };
$('kilavuz-kapat').onclick = $('kilavuz-tamam').onclick = () => $('kilavuz').close();
$('kilavuz').onclick = (e) => { if (e.target === $('kilavuz')) $('kilavuz').close(); };
$('yukari').onclick = () => { scrollTo({ top: 0, behavior: 'smooth' }); $('icerik').focus({ preventScroll: true }); };
addEventListener('scroll', () => { $('yukari').hidden = scrollY < 900; }, { passive: true });
for (const f of ['f-tur', 'f-ulke', 'f-yazan', 'f-puan', 'f-sira']) $(f).onchange = () => { gosterilen = SAYFA; listele(); };
$('f-ara').oninput = () => { gosterilen = SAYFA; listele(); };
$('f-saat').onchange = () => bugunYukle().catch(hataGoster);
$('daha').onclick = () => { gosterilen += SAYFA; listele(); };
$('topla').onclick = async () => { try { durumCiz((await api('/api/topla', {})).durum); } catch (e) { hataGoster(e); } };

for (const f of ['p-ulke', 'p-tur']) $(f).onchange = () => { acik.delete('p-haberliste'); siyasetHaberListe(); };
for (const f of ['y-tur', 'y-konu']) $(f).onchange = () => { acik.delete('y-haberliste'); siberCiz(); };
$('m-tgac').onclick = telegramAc;
$('m-tglink').onkeydown = (e) => { if (e.key === 'Enter') telegramAc(); };
$('s-semaoynat').onclick = () => { if (semaV) semaOynat(); };
$('s-semagoster').onchange = () => { if (semaV) semaCiz(false); };
for (const k of ['s-bilgi', 'b-bilgi']) $(k).parentElement.addEventListener('keydown', (e) => { if (e.key === 'Escape') bilgiKapat($(k)); });
$('a-ulke').onchange = anlasmaCiz; $('a-karsi').onchange = anlasmaCiz;
menuKur();
if (!adrestenAc('degistir')) sekme('arz', 'degistir');
$('z-yazdir').onclick = () => print();
// Güncelleme bitince liste kendiliğinden yenilenir; sürerken yalnızca durum satırı değişir.
const durumBak = async () => {
  try {
    const once = durum?.calisiyor, d = await api('/api/durum');
    if (once && !d.calisiyor) await yukle(acikSayfa());
    durumCiz(d);
  } catch (e) { hataGoster(e); }
};
durumBak(); setInterval(durumBak, 3000);
}
