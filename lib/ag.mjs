// Ağ modu: siteyi aynı Wi-Fi'deki telefondan açmak için. Yalnızca "node server.mjs --ag" ile açılır.
// Bu bilgisayardan gelen istekler serbesttir. Başka cihaz önce erişim kodunu girer, sonra tarayıcısına
// bir oturum çerezi yazılır. Kod her açılışta yenilenir; 10 yanlış denemeden sonra kapı kapanır.
import { networkInterfaces } from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';

// Karışabilecek harfler (I, O, 0, 1) yok. 32 harf, 256'yı tam böldüğü için her harf eşit olasılıklıdır.
const HARF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const kodUret = (n = 8) => [...randomBytes(n)].map((b) => HARF[b % 32]).join('');

const yalin = (ip) => String(ip ?? '').replace(/^::ffff:/, '');
export const buBilgisayarMi = (ip) => ['127.0.0.1', '::1'].includes(yalin(ip));
export const ozelMi = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(yalin(ip));

// Sanal makine bağdaştırıcıları (VMware, VirtualBox, Hyper-V) adres olarak gösterilmez.
export const yerelAdresler = (arayuzler = networkInterfaces()) => Object.entries(arayuzler)
  .filter(([ad]) => !/vmware|virtualbox|vethernet|loopback/i.test(ad))
  .flatMap(([, l]) => l)
  .filter((a) => a.family === 'IPv4' && !a.internal && ozelMi(a.address))
  .map((a) => a.address);

const esit = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

export function agKapisi({ kod = kodUret(), oturum = randomBytes(24).toString('hex'), deneme = 10 } = {}) {
  let kalan = deneme;
  return {
    kod,
    // Sonuç: { izin: true } | { yonlendir, cerez } | { red: HTTP kodu, mesaj }
    denetle(istek, url) {
      const ip = istek.socket?.remoteAddress;
      if (buBilgisayarMi(ip)) return { izin: true };
      if (!ozelMi(ip)) return { red: 403, mesaj: 'Bu siteye yalnızca aynı yerel ağdan erişilebilir.' };
      const cerez = /(?:^|;\s*)erisim=([0-9a-f]+)/.exec(istek.headers.cookie ?? '')?.[1];
      if (cerez && esit(cerez, oturum)) return { izin: true };
      if (kalan <= 0) return { red: 429, mesaj: 'Çok fazla yanlış kod girildi. Bilgisayarda sunucuyu yeniden başlatın; yeni bir kod verilir.' };
      const verilen = url.searchParams.get('kod');
      if (verilen === null || istek.method !== 'GET') return { red: 401, mesaj: 'Erişim kodunu girin.' };
      if (esit(verilen.replace(/\s/g, '').toLocaleUpperCase('en'), kod)) return { yonlendir: '/', cerez: `erisim=${oturum}; HttpOnly; SameSite=Strict; Path=/` };
      kalan -= 1;
      return { red: 401, mesaj: kalan > 0 ? `Kod yanlış. ${kalan} deneme hakkı kaldı.` : 'Çok fazla yanlış kod girildi. Bilgisayarda sunucuyu yeniden başlatın; yeni bir kod verilir.' };
    },
  };
}

const kac = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Kod giriş sayfası. Betik içermez; form, kodu adres satırıyla gönderir.
export const girisSayfasi = (mesaj) => `<!DOCTYPE html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>Tarassut: Erişim kodu</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c1213;color:#e3eae6;font:17px/1.5 system-ui,sans-serif}
main{width:min(360px,calc(100% - 40px));border-top:3px solid #d9a92b;background:#131b1c;padding:26px 24px}
h1{margin:0 0 6px;font-size:22px;letter-spacing:.04em;text-transform:uppercase}p{margin:0 0 18px;color:#9aaaa5}
label{display:block;font-size:14px;margin-bottom:6px}input{box-sizing:border-box;width:100%;font:600 24px/1 ui-monospace,monospace;letter-spacing:.2em;text-transform:uppercase;padding:12px;border:1px solid #29373a;background:#0c1213;color:#fff;border-radius:2px}
button{margin-top:14px;width:100%;min-height:48px;border:0;border-radius:2px;background:#d9a92b;color:#111;font:700 16px system-ui;letter-spacing:.06em;text-transform:uppercase}
.uyari{color:#ffb4a8}</style></head>
<body><main><h1>Tarassut</h1><p${/yanlış|fazla/.test(mesaj) ? ' class="uyari"' : ''}>${kac(mesaj)}</p>
<form method="get" action="/"><label for="kod">Erişim kodu</label><input id="kod" name="kod" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" required autofocus>
<button type="submit">Giriş</button></form>
<p style="margin:18px 0 0;font-size:14px">Kod, bilgisayardaki Tarassut sayfasının en üstünde yazar.</p></main></body></html>`;
