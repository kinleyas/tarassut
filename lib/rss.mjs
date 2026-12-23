// RSS / Atom / RDF okuyucu. Dış kütüphane kullanmaz; gelen içerik güvenilmez metin sayılır.
const VARLIK = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };

export function cozumle(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tam, k) => {
    if (k[0] === '#') {
      const n = k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return VARLIK[k.toLowerCase()] ?? tam;
  });
}

export function duzMetin(s = '') {
  const cdata = s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // İki tur: önce kaçışlı HTML açılır, sonra etiketler silinir.
  return cozumle(cozumle(cdata).replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' '))
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim();
}

const etiket = (blok, ...adlar) => {
  for (const ad of adlar) {
    const m = blok.match(new RegExp(`<${ad}(?:\\s[^>]*)?>([\\s\\S]*?)</${ad}>`, 'i'));
    if (m) return m[1];
  }
  return '';
};

export function guvenliUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null;
  } catch { return null; }
}

// Akış metni, bildirdiği kodlamayla çözülür; bazı Rusça siteler hâlâ windows-1251 kullanır.
export async function akisMetni(r) {
  const b = new Uint8Array(await r.arrayBuffer());
  const kod = r.headers.get('content-type')?.match(/charset=["']?([\w-]+)/i)?.[1] ?? new TextDecoder('latin1').decode(b.subarray(0, 200)).match(/encoding=["']([\w-]+)/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(kod).decode(b); } catch { return new TextDecoder().decode(b); }
}

export function rssOku(xml) {
  const sonuc = [];
  for (const [, , blok] of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const baslik = duzMetin(etiket(blok, 'title'));
    let link = duzMetin(etiket(blok, 'link'));
    if (!link) {
      const l = blok.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/i) || blok.match(/<link[^>]*href=["']([^"']+)/i);
      link = l ? cozumle(l[1]) : '';
    }
    // Bağlantı alanı boşsa, adres biçimindeki kimlik alanı kullanılır.
    const url = guvenliUrl(link) ?? guvenliUrl(duzMetin(etiket(blok, 'guid')));
    if (!baslik || !url) continue;
    const t = Date.parse(duzMetin(etiket(blok, 'pubDate', 'dc:date', 'published', 'updated')).trim().replace(/^(\d\d)-(\d\d)-(\d\d)\s+(\d\d:\d\d)$/, '20$1-$2-$3T$4:00+01:00'));
    sonuc.push({
      baslik: baslik.slice(0, 400), url,
      ozet: duzMetin(etiket(blok, 'description', 'summary', 'content:encoded', 'content')).slice(0, 900),
      tarih: Number.isNaN(t) ? null : new Date(t).toISOString(),
    });
  }
  return sonuc.length ? sonuc : haberHaritasi(xml);
}

// RSS'i olmayan bazı ajanslar arama motorları için "haber haritası" (news sitemap) yayımlar: başlık, tarih ve bağlantı.
function haberHaritasi(xml) {
  const sonuc = [];
  for (const [, blok] of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
    const baslik = duzMetin(etiket(blok, 'news:title')), url = guvenliUrl(duzMetin(etiket(blok, 'loc')));
    if (!baslik || !url) continue;
    const t = Date.parse(duzMetin(etiket(blok, 'news:publication_date')));
    sonuc.push({ baslik: baslik.slice(0, 400), url, ozet: '', tarih: Number.isNaN(t) ? null : new Date(t).toISOString() });
  }
  // Harita yüzlerce haber taşıyabilir; en yeni 60 tanesi yeter.
  return sonuc.sort((a, b) => (b.tarih ?? '').localeCompare(a.tarih ?? '')).slice(0, 60);
}
