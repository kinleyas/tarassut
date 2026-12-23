'use strict';
// İnternetsiz çalışan SVG harita. Altlık public/altlik.json dosyasından gelir, noktaları çağıran verir.
{
const NS = 'http://www.w3.org/2000/svg';
const s = (ad, oz = {}, ...cocuk) => {
  const e = document.createElementNS(NS, ad);
  for (const [k, v] of Object.entries(oz)) if (v != null) e.setAttribute(k, v);
  e.append(...cocuk.filter((c) => c != null));
  return e;
};
// Biçim sistemin türünü, dolgu ve çizgi kanıt düzeyini anlatır.
const BICIM = {
  savunma: 'M0-10 9.5 7H-9.5Z',
  fuze: 'M0-10 8 0 0 10-8 0Z',
  hava: 'M0-9.5A9.5 9.5 0 1 1 0 9.5 9.5 9.5 0 1 1 0-9.5Z',
  deniz: 'M-9.5-6H9.5L6 7H-6Z',
  kara: 'M-9-6.5H9V6.5H-9Z',
  radar: 'M-9.5 5A9.5 9.5 0 0 1 9.5 5Z',
};
const IC = { hava: 'M-5 0H5M0-5V5', kara: 'M-9-6.5 9 6.5M9-6.5-9 6.5', radar: 'M0 5V-1' };
let altlikSozu;
// Hareket şeması sembolleri NATO işaretlerine benzer: mavi dikdörtgen dost, kırmızı karo karşı taraf, sarı daire risk alanı.
const azHareket = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function hSembol(o) {
  const cer = o.taraf === 'kirmizi' ? s('path', { d: 'M0-16 16 0 0 16-16 0Z', class: 'cerceve' }) : o.taraf === 'mavi' ? s('rect', { x: -18, y: -11.5, width: 36, height: 23, class: 'cerceve' }) : s('circle', { r: 13.5, class: 'cerceve' });
  const t = s('text', { class: 'kod', y: 4.5 }), b = s('title');
  t.textContent = o.kod; b.textContent = `${o.kod}: ${o.ad}`;
  return s('g', { class: 'sembol' }, cer, t, b);
}
const OK_YERI = [0.6, 0.5, 0.7, 0.4, 0.8, 0.3, 0.9, 0.2], ALAN_YERI = [[0, 0], [0, -28], [0, 28], [38, 0], [-38, 0], [38, -28], [-38, -28], [38, 28], [-38, 28]];
// İki noktalı okta denetim noktası, ok boyunun %16'sı kadar yana kayar; karşı tarafın okları öbür yana kıvrılır.
// Üç noktalı okta eğri ortadaki noktadan geçer.
function egri(o) {
  const p0 = o.yol[0], p2 = o.yol[o.yol.length - 1];
  let c;
  if (o.yol.length === 3) c = [2 * o.yol[1][0] - (p0[0] + p2[0]) / 2, 2 * o.yol[1][1] - (p0[1] + p2[1]) / 2];
  else { const b = (o.taraf === 'kirmizi' ? -1 : 1) * (o.stil ? 0.1 : 0.16); c = [(p0[0] + p2[0]) / 2 - (p2[1] - p0[1]) * b, (p0[1] + p2[1]) / 2 + (p2[0] - p0[0]) * b]; }
  return (t) => { const u = 1 - t; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]]; };
}
const altlik = () => (altlikSozu ??= fetch('/altlik.json').then((r) => { if (!r.ok) throw new Error('Harita altlığı yüklenemedi'); return r.json(); }));

window.haritaSimge = (tur, kanit) => s('svg', { viewBox: '-12 -12 24 24', width: 22, height: 22, 'aria-hidden': 'true', class: `simge ${kanit}` }, s('path', { d: BICIM[tur], class: 'govde' }), IC[tur] ? s('path', { d: IC[tur], class: 'ic' }) : null);

window.haritaKur = async function haritaKur(kap, { ad, sec }) {
  const a = await altlik();
  const ulkeG = s('g'), adG = s('g', { 'aria-hidden': 'true' }), alanG = s('g'), hatG = s('g', { 'aria-hidden': 'true' }), noktaG = s('g'), yaziG = s('g', { 'aria-hidden': 'true' });
  const hareketG = s('g', { class: 'hareket' });
  const svg = s('svg', { class: 'harita-svg', role: 'group', 'aria-label': ad }, ulkeG, hatG, alanG, adG, hareketG, noktaG, yaziG);
  let hOgeler = [], hKaynak = null, hKare = 0, kSon = 1, hOlcek = 1;
  const ulkeEl = a.ulkeler.map((u) => { const e = s('path', { d: u.d, class: 'ulke' }); ulkeG.append(e); return e; });
  const ulkeAd = a.ulkeler.map((u) => { const e = s('text', { class: 'ulkead' }); e.textContent = u.ad; adG.append(e); return { u, e }; });
  const denizAd = a.denizler.map(([t, x, y]) => { const e = s('text', { class: 'denizad' }); e.textContent = t; adG.append(e); return { x, y, t, e }; });
  const dugme = (t, etiket, is) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-label', etiket); b.title = etiket; b.onclick = is; return b; };
  const arac = document.createElement('div');
  arac.className = 'harita-arac';
  arac.append(dugme('+', 'Yakınlaştır', () => yakin(0.6)), dugme('−', 'Uzaklaştır', () => yakin(1 / 0.6)), dugme('⌂', 'Başlangıç görünümü', () => sigdir(ev)));
  kap.prepend(svg, arac);

  let g = { x: a.en / 2, y: a.boy / 2, w: a.en }, ev = [[0, 0], [a.en, a.boy]], noktalar = [], secili = null, kare = 0, bitir = 0, varis = g;
  const boyut = () => ({ en: kap.clientWidth || 800, boy: kap.clientHeight || 500 });

  function ciz() {
    const { en, boy } = boyut(), k = g.w / en, h = boy * k;
    svg.setAttribute('viewBox', `${g.x - g.w / 2} ${g.y - h / 2} ${g.w} ${h}`);
    const sol = g.x - g.w / 2, ust = g.y - h / 2, px = (x, y) => [(x - sol) / k, (y - ust) / k];
    const dolu = [[en - 60, 8, 60, 144]]; // Yakınlaştırma düğmelerinin yeri
    const bos = (x, y, w, h2) => x > 2 && y > 2 && x + w < en - 2 && y + h2 < boy - 2 && !dolu.some((d) => x < d[0] + d[2] && x + w > d[0] && y < d[1] + d[3] && y + h2 > d[1]);
    for (const n of noktalar) {
      n.e.setAttribute('transform', `translate(${n.x} ${n.y}) scale(${k})${n.kay ? ` translate(${n.kay})` : ''}`);
      if (!n.soluk) { const [x, y] = px(n.x, n.y).map((v, i) => v + (n.kay?.[i] ?? 0)); dolu.push([x - 11, y - 11, 22, 22]); }
    }
    hYerlestir(px, dolu, en, boy);
    kSon = k; hCiz(performance.now());
    for (const n of noktalar) {
      if (!n.yazi) continue;
      const konu = n.tur === 'konu', ara = konu ? 20 : 13, [x, y] = px(n.x, n.y), w = n.yazi.textContent.length * (konu ? 8.6 : 7.2) + 6;
      const yer = n.soluk ? null : [[x + ara, y - 8], [x - ara - w, y - 8], [x - w / 2, y + ara - 1], [x - w / 2, y - ara - 16]].find(([a1, b1]) => bos(a1, b1, w, 17));
      n.yazi.style.display = yer ? '' : 'none';
      if (yer) { dolu.push([yer[0], yer[1], w, 17]); n.yazi.setAttribute('transform', `translate(${sol + (yer[0] + 3) * k} ${ust + (yer[1] + 13) * k}) scale(${k})`); }
    }
    const adKoy = (e, metin, x, y, genislik, harf) => {
      const [a1, b1] = px(x, y), w = metin.length * harf, uygun = genislik / k > w * 0.9 && bos(a1 - w / 2, b1 - 9, w, 18);
      e.style.display = uygun ? '' : 'none';
      if (uygun) { dolu.push([a1 - w / 2, b1 - 9, w, 18]); e.setAttribute('transform', `translate(${x} ${y}) scale(${k})`); }
    };
    for (const { e, t, x, y } of denizAd) adKoy(e, t, x, y, 120, 8);
    for (const { u, e } of ulkeAd) adKoy(e, u.ad, u.x, u.y, u.en, 7.4);
  }

  function hYap(o) {
    const sinif = `hoge ${o.taraf} ${o.tur}${o.stil ? ` ${o.stil}` : ''}`, x = { ...o, g: s('g', { class: sinif }), sem: hSembol(o) };
    x.semG = s('g', { class: sinif }, x.sem); // Semboller ayrı katmandadır; hiçbir ok veya akış noktası üstlerini örtmez.
    if (o.tur === 'ok') {
      x.f = egri(o);
      x.yolEl = s('polyline', { class: 'okyol' }); x.basEl = s('path', { class: 'okbas' });
      x.akis = [s('circle', { class: 'akis' }), s('circle', { class: 'akis' })];
      x.g.append(x.yolEl, ...x.akis, x.basEl);
    } else {
      x.icEl = s('circle', { cx: o.merkez[0], cy: o.merkez[1], class: 'alanic' });
      x.disEl = s('circle', { cx: o.merkez[0], cy: o.merkez[1], class: 'alandis' });
      x.g.append(x.icEl, x.disEl);
    }
    return x;
  }
  // Sembol, okun üstünde (alanda merkezin çevresinde) en az örtüşen yere konur. Dar haritada semboller küçülür.
  function hYerlestir(px, dolu, en, boy) {
    hOlcek = en < 520 ? 0.82 : 1;
    const w = 42 * hOlcek, h = 34 * hOlcek;
    const ortusme = (x, y) => dolu.reduce((t, d) => t + Math.max(0, Math.min(x + w, d[0] + d[2]) - Math.max(x, d[0])) * Math.max(0, Math.min(y + h, d[1] + d[3]) - Math.max(y, d[1])), x < 0 || y < 0 || x + w > en || y + h > boy ? w * h : 0);
    for (const x of hOgeler) {
      let iyi = null;
      for (const a of x.tur === 'ok' ? OK_YERI : ALAN_YERI) {
        const [u, v] = x.tur === 'ok' ? px(...x.f(a)) : px(...x.merkez).map((n, i) => n + a[i] * hOlcek), kutu = [u - w / 2, v - h / 2, w, h], p = ortusme(kutu[0], kutu[1]);
        if (!iyi || p < iyi.p) iyi = { p, a, kutu };
        if (!p) break;
      }
      x.semYeri = iyi.a; dolu.push(iyi.kutu);
    }
  }
  // Ok 1,5 saniyede çizilir, unsur ok boyunca ilerler; çizim bitince okun üzerinde akış noktaları, alanda dalga döner.
  function hCiz(now) {
    const k = kSon, az = azHareket(), yer = (t) => `translate(${t[0]} ${t[1]}) scale(${k})`;
    for (const x of hOgeler) {
      if (!x.gorunur) continue;
      const p = x.t0 == null ? 1 : Math.min(1, Math.max(0, now - x.t0) / 1500), q = 1 - (1 - p) ** 3, akar = p >= 1 && !az;
      if (x.tur === 'ok') {
        const n = 36, nk = [];
        for (let i = 0; i <= n; i++) nk.push(x.f((i / n) * q).map((v) => v.toFixed(2)).join(','));
        x.yolEl.setAttribute('points', nk.join(' '));
        const uc = x.f(q), ge = x.f(Math.max(0, q - 0.015));
        let dx = uc[0] - ge[0], dy = uc[1] - ge[1];
        const l = Math.hypot(dx, dy) || 1, u = 16 * k, w = 8 * k;
        dx /= l; dy /= l;
        x.basEl.setAttribute('d', `M${uc[0] + dx * u * 0.3} ${uc[1] + dy * u * 0.3}L${uc[0] - dx * u - dy * w} ${uc[1] - dy * u + dx * w}L${uc[0] - dx * u + dy * w} ${uc[1] - dy * u - dx * w}Z`);
        x.basEl.style.display = q > 0.03 ? '' : 'none';
        x.sem.setAttribute('transform', `${yer(x.f(x.semYeri * q))} scale(${hOlcek})`);
        x.akis.forEach((c, i) => {
          c.style.display = akar ? '' : 'none';
          if (!akar) return;
          const t = x.f((((now / 2800) + i / 2) % 1) * 0.92);
          c.setAttribute('cx', t[0]); c.setAttribute('cy', t[1]); c.setAttribute('r', 3.4 * k);
        });
      } else {
        const ph = (now / 2600) % 1;
        x.icEl.setAttribute('r', x.r * q);
        x.disEl.setAttribute('r', x.r * (akar ? 1 + 0.2 * ph : 1));
        x.disEl.style.opacity = akar ? String(1 - ph) : '0';
        x.sem.setAttribute('transform', `${yer(x.merkez)} scale(${hOlcek}) translate(${x.semYeri})`);
      }
    }
  }
  function hDongu(now) {
    if (kap.offsetParent && !document.hidden) hCiz(now);
    hKare = hOgeler.length ? requestAnimationFrame(hDongu) : 0;
  }

  function git(hedef) {
    cancelAnimationFrame(kare); clearTimeout(bitir);
    const enAz = 30, { en, boy } = boyut();
    const w = Math.min(Math.max(hedef.w, enAz), Math.min(a.en, a.boy * en / boy)), h = w * boy / en;
    const son = { w, x: Math.min(Math.max(hedef.x, w / 2), a.en - w / 2), y: Math.min(Math.max(hedef.y, h / 2), a.boy - h / 2) };
    varis = son;
    if (hedef.aninda || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) { g = son; ciz(); return; }
    const bas = { ...g }, t0 = performance.now();
    const adim = (t) => {
      const p = Math.min(1, (t - t0) / 450), q = 1 - (1 - p) ** 3;
      g = { w: bas.w * (son.w / bas.w) ** q, x: bas.x + (son.x - bas.x) * q, y: bas.y + (son.y - bas.y) * q };
      ciz();
      if (p < 1) kare = requestAnimationFrame(adim);
    };
    kare = requestAnimationFrame(adim);
    // Tarayıcı pencereyi çizmiyorsa animasyon ilerlemez; harita yine de hedefe varmalı.
    bitir = setTimeout(() => { cancelAnimationFrame(kare); g = son; ciz(); }, 600);
  }
  const yakin = (oran, m) => { const o = m ?? g; git({ w: g.w * oran, x: o.x + (g.x - o.x) * oran, y: o.y + (g.y - o.y) * oran, aninda: !!m }); };
  function sigdir(nk, aninda) {
    ev = nk;
    const { en, boy } = boyut(), x = nk.map((n) => n[0]), y = nk.map((n) => n[1]);
    const gx = Math.max(...x) - Math.min(...x), gy = Math.max(...y) - Math.min(...y);
    git({ x: (Math.max(...x) + Math.min(...x)) / 2, y: (Math.max(...y) + Math.min(...y)) / 2, w: Math.max(gx * 1.55, gy * 1.5 * en / boy, 45), aninda });
  }

  // Sürükleme, iki parmakla ve Ctrl + tekerlekle yakınlaştırma. Düz tekerlek sayfayı kaydırmaya devam eder.
  const parmak = new Map();
  let oynadi = false;
  const birim = (e) => { const r = svg.getBoundingClientRect(), k = g.w / r.width; return { x: g.x - g.w / 2 + (e.clientX - r.left) * k, y: g.y - (r.height * k) / 2 + (e.clientY - r.top) * k }; };
  svg.addEventListener('pointerdown', (e) => { parmak.set(e.pointerId, [e.clientX, e.clientY]); oynadi = false; });
  svg.addEventListener('pointermove', (e) => {
    const once = parmak.get(e.pointerId);
    if (!once) return;
    const k = g.w / svg.getBoundingClientRect().width;
    if (parmak.size === 1) {
      const dx = e.clientX - once[0], dy = e.clientY - once[1];
      if (!oynadi && Math.hypot(dx, dy) < 4) return;
      if (!oynadi) svg.setPointerCapture(e.pointerId);
      oynadi = true;
      git({ w: g.w, x: g.x - dx * k, y: g.y - dy * k, aninda: true });
    } else {
      const [d1] = [...parmak].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
      const eski = Math.hypot(once[0] - d1[0], once[1] - d1[1]), yeni = Math.hypot(e.clientX - d1[0], e.clientY - d1[1]);
      oynadi = true;
      if (eski > 5 && yeni > 5) yakin(eski / yeni, birim({ clientX: (e.clientX + d1[0]) / 2, clientY: (e.clientY + d1[1]) / 2 }));
    }
    parmak.set(e.pointerId, [e.clientX, e.clientY]);
  });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, (e) => parmak.delete(e.pointerId));
  window.addEventListener('pointerup', (e) => parmak.delete(e.pointerId));
  svg.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); yakin(Math.exp(e.deltaY * 0.004), birim(e)); }, { passive: false });
  svg.addEventListener('dblclick', (e) => yakin(0.5, birim(e)));
  let sonEn = 0;
  new ResizeObserver(() => { const { en } = boyut(); if (!kap.clientWidth) return; if (Math.abs(en - sonEn) > 1) { sonEn = en; sigdir(ev, true); } else ciz(); }).observe(kap);

  const isaretle = () => { for (const n of noktalar) { n.e.classList.toggle('secili', n.id === secili); n.e.setAttribute('aria-pressed', String(n.id === secili)); n.alan?.classList.toggle('secili', n.id === secili); } };
  return {
    // noktalar: {id, ad, tur, kanit, x, y, r, soluk, adet}; hatlar: [[x, y], ...]; ilgili: vurgulanacak ülkeler
    goster({ noktalar: yeni, hatlar = [], ilgili = [], cerceve, aninda }) {
      const set = new Set(ilgili);
      ulkeEl.forEach((e, i) => e.classList.toggle('ilgili', set.has(a.ulkeler[i].ad)));
      hatG.replaceChildren(...hatlar.map((h) => s('polyline', { points: h.map((n) => n.join(',')).join(' '), class: 'hat' })));
      const sirali = [...yeni].sort((p, q) => (q.soluk ? 1 : 0) - (p.soluk ? 1 : 0));
      noktalar = sirali.map((n) => {
        const konu = n.tur === 'konu', haber = n.tur === 'haber' || konu, yazi = haber && !konu ? null : s('text', { class: `noktaad ${konu ? 'konu' : n.kanit}` });
        if (yazi) yazi.textContent = n.ad;
        const alan = n.r ? s('circle', { cx: n.x, cy: n.y, r: n.r, class: `alan ${n.kanit}${n.soluk ? ' soluk' : ''}` }) : null;
        const sayi = konu || (haber && n.adet > 1) ? s('text', { class: 'adet', y: konu ? 6 : 4 }) : null;
        if (sayi) sayi.textContent = n.adet;
        const e = s('g', { class: `nokta ${konu ? `konu ${n.etki}` : haber ? 'haber' : n.kanit}${n.soluk ? ' soluk' : ''}`, tabindex: n.soluk ? -1 : 0, role: 'button', 'aria-label': n.etiket ?? n.ad },
          s('circle', { r: konu ? 22 : 17, class: 'vurma' }),
          haber ? s('circle', { r: konu ? 15 : n.adet > 1 ? Math.min(17, 8 + Math.sqrt(n.adet) * 2) : 6, class: 'govde' }) : s('path', { d: BICIM[n.tur], class: 'govde' }),
          !haber && IC[n.tur] ? s('path', { d: IC[n.tur], class: 'ic' }) : null, sayi, (() => { const t = s('title'); t.textContent = n.etiket ?? n.ad; return t; })());
        const tikla = () => { if (oynadi) return; secili = n.id; isaretle(); sec(n); };
        e.addEventListener('click', tikla);
        e.addEventListener('keydown', (o) => { if (o.key === 'Enter' || o.key === ' ') { o.preventDefault(); oynadi = false; tikla(); } });
        return { ...n, e, yazi, alan };
      });
      alanG.replaceChildren(...noktalar.map((n) => n.alan).filter(Boolean));
      noktaG.replaceChildren(...noktalar.map((n) => n.e));
      yaziG.replaceChildren(...noktalar.map((n) => n.yazi).filter(Boolean));
      if (!noktalar.some((n) => n.id === secili)) secili = null;
      isaretle();
      if (cerceve?.length) sigdir(cerceve, aninda); else ciz();
    },
    sec(id) { secili = id; isaretle(); },
    // ogeler: sunucunun çevirdiği hareket öğeleri; asama: o ana kadar gösterilecek son aşama; canli: yeni çıkanlar canlandırılır.
    hareket({ ogeler = [], asama = 0, canli = true }) {
      const now = performance.now(), az = azHareket();
      if (ogeler !== hKaynak) {
        hKaynak = ogeler;
        hOgeler = [...ogeler].sort((p, q) => (p.tur === 'alan' ? 0 : 1) - (q.tur === 'alan' ? 0 : 1)).map(hYap);
        hareketG.replaceChildren(...hOgeler.map((x) => x.g), ...hOgeler.map((x) => x.semG));
        ciz();
      }
      for (const x of hOgeler) {
        const gor = x.asama <= asama;
        if (gor && !x.gorunur) x.t0 = canli && !az ? now : null;
        x.gorunur = gor; x.g.style.display = x.semG.style.display = gor ? '' : 'none';
      }
      cancelAnimationFrame(hKare); hKare = 0;
      if (hOgeler.length && !az) hKare = requestAnimationFrame(hDongu); else hCiz(now);
    },
    // Bilgi kutusu seçili noktayı örtüyorsa haritayı boş kalan alana kaydırır.
    acikTut(id, kutu) {
      const n = noktalar.find((x) => x.id === id), { en, boy } = boyut(), k = varis.w / en;
      if (!n || !kutu.offsetWidth) return;
      const x = (n.x - varis.x) / k + en / 2, y = (n.y - varis.y) / k + boy / 2, altta = kutu.offsetWidth > en * 0.6;
      const [sol, ust] = altta ? [0, 0] : [kutu.offsetLeft + kutu.offsetWidth, 0], [sag, alt] = altta ? [en, kutu.offsetTop] : [en, boy];
      if (x > sol + 20 && x < sag - 20 && y > ust + 20 && y < alt - 20) return;
      git({ w: varis.w, x: n.x - ((sol + sag) / 2 - en / 2) * k, y: n.y - ((ust + alt) / 2 - boy / 2) * k });
    },
  };
};
}
