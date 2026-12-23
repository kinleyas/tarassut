// Komşu siyaseti: her ülke ajanı kendi basınındaki iç siyaset, dış siyaset ve seçim haberlerini seçer, yerel modele Türkçeye çevirtir.
// Ülke değerlendirmeleri, seçim takvimi ve seçim senaryoları data/siyaset.json dosyasındadır.
// Buradaki haberler güven puanına ve yüzdelere girmez.
import { readFileSync } from 'node:fs';
import { kaynakBul } from './lib/db.mjs';
import { ekranYazi, adDuzelt, ulkeleriBul, yansizBaslik, jaccard } from './lib/sozluk.mjs';
import { yabanciMi, derle, yalin, DIL_ADI, TERIM } from './lib/diller.mjs';
import { ceviriTutuyorMu, yonDuzelt } from './pipeline.mjs';
import { haberKumele } from './kayit.mjs';
import { aralik } from './senaryo.mjs';
import * as model from './lib/model.mjs';

export const siyaset = JSON.parse(readFileSync(new URL('./data/siyaset.json', import.meta.url), 'utf8'));
const SAAT = 3600_000, GUN = 24 * SAAT;
const SINIR = 10; // Bir ajan bir turda en çok bu kadar siyaset haberi okur.
const once = (ms) => new Date(Date.now() - ms).toISOString();
export const SIYASET_TUR = ['ic', 'dis', 'secim'];

const SECIM = derle([
  'εκλογ', 'δημοσκοπ', 'καλπη', 'καλπες', 'δημοψηφισμ', 'προταση δυσπιστιας',
  'избори', 'изборит', 'изборен', 'избират', 'выборы¤', 'выборов¤', 'выборам¤', 'выборах¤', 'избирател', 'вибори¤', 'виборів¤', 'виборах¤', 'виборч', 'референдум', 'коалици', 'коаліці', 'вот на недоверие', 'вотум',
  'انتخابات', 'الانتخاب', 'استفتاء', 'ائتلاف', 'همه پرسی', 'არჩევნ', 'რეფერენდუმ', 'ընտրությ', 'հանրաքվ',
  'seçki', 'aleger', 'sondaj', 'moțiune', 'coaliți', 'seçim', 'koalisyon', 'gensoru', 'halk oylama', 'güvenoyu', 'hükümet kurma', 'hükûmet kurma', 'hükümeti kurma',
  'election', 'referendum', 'coalition', 'no-confidence', 'opinion poll', 'poll¤', 'voters',
]);
const IC = derle([
  'κυβερνησ', 'κυβερνητικ', 'πρωθυπουργ', 'κοινοβουλ', 'βουλη¤', 'βουλης¤', 'βουλευτ', 'κομμα¤', 'κομματ', 'αντιπολιτευσ', 'μητσοτακ', 'ανδρουλακ', 'τσιπρ', 'πασοκ', 'χριστοδουλιδ', 'δησυ¤', 'ακελ¤', 'υποκλοπ', 'ανασχηματισμ',
  'правителств', 'парламент', 'премиер', 'президент', 'народното събрание', 'радев', 'йотова', 'борисов', 'оставк', 'партия', 'партии', 'правительств', 'госдум', 'оппозици', 'отставк', 'премьер', 'путин', 'мишустин', 'конституц', 'пашинян', 'кочарян', 'кобахидзе', 'грузинской мечт', 'грузинская мечт',
  'уряд', 'верховна рада', 'верховної ради', 'зеленськ', 'зеленск', 'залужн', 'опозиц', 'відставк', 'нардеп', 'набу¤',
  'الحكومة', 'مجلس النواب', 'مجلس الوزراء', 'رئيس الجمهورية', 'رئيس الوزراء', 'رئيس مجلس', 'البرلمان', 'المعارضة', 'الدستور', 'استقالة', 'مجلس الشعب', 'الرئيس الشرع', 'الزيدي', 'حصر السلاح', 'الرئيس عون', 'للقاء عون', 'بعبدا', 'نواف سلام', 'نبيه بري', 'حزب الله', 'المجلس العدلي', 'الإطار التنسيقي', 'بارزاني', 'السوداني',
  'دولت', 'مجلس', 'رئیس جمهور', 'استیضاح', 'پزشکیان', 'قالیباف', 'رهبر انقلاب', 'رهبر معظم',
  'მთავრობ', 'პარლამენტ', 'პრემიერ', 'ოპოზიცი', 'პრეზიდენტ', 'ქართული ოცნებ', 'საკონსტიტუციო', 'կառավարությ', 'խորհրդարան', 'վարչապետ', 'ընդդիմությ', 'սահմանադր', 'փաշինյան', 'ազգային ժողով',
  'hökumət', 'milli məclis', 'prezident', 'baş nazir', 'müxalifət', 'əliyev', 'guvern', 'parlament', 'premier', 'prim-ministr', 'președint', 'nicușor dan', 'opoziți', 'psd¤', 'pnl¤', 'usr¤', 'niculescu', 'bolojan', 'george simion', 'demisi',
  'hükümet', 'hükûmet', 'meclis', 'cumhurbaşkan', 'başbakan', 'muhalefet', 'milletvekil', 'erhürman', 'ctp¤', 'ubp¤', 'tdp¤',
  'government', 'parliament', 'prime minister', 'president', 'opposition', 'cabinet', 'resign', 'lawmaker', 'constitution', 'ruling party',
]);
const DIS = derle([
  'εξωτερικων', 'γεραπετριτ', 'συνοδο κορυφ', 'διμερ', 'διαπραγματευσ', 'πρεσβ', 'κυπριακο', 'ελληνοτουρκ',
  'външни', 'външен министър', 'външната', 'преговор', 'среща на върха', 'иностранных дел', 'мид¤', 'лавров', 'песков', 'переговор', 'саммит', 'посол', 'закордонних справ', 'сибіг', 'саміт', 'дипломат',
  'وزير الخارجية', 'الخارجية', 'مفاوضات', 'قمة', 'السفير', 'وزیر خارجه', 'وزارت خارجه', 'عراقچی', 'مذاکره', 'مذاکرات', 'بقایی',
  'საგარეო', 'արտաքին գործ', 'բանակցությ', 'դեսպան', 'xarici işlər', 'görüş', 'səfir', 'danışıq', 'sammit', 'ministrul de externe', 'summit', 'ambasad', 'negocier', 'diplomați',
  'dışişleri', 'zirve', 'büyükelçi', 'müzakere', 'foreign minist', 'ambassador', 'talks¤', 'diploma', 'bilateral', 'negotiat',
]);
// Spor, magazin, hava durumu, kura ve fiyat haberleri; spor federasyonu seçimleri de siyaset değildir.
const DISI = derle([
  'ποδοσφαιρ', 'μουντιαλ', 'μπασκετ', 'ωροσκοπ', 'ζωδι', 'καιρος¤', 'καιρου¤', 'καλαντ', 'футбол', 'матч', 'чемпионат', 'хороскоп', 'гороскоп', 'погод', 'времето', 'олимпи',
  'كرة القدم', 'مباراة', 'المنتخب', 'الدوري', 'الأبراج', 'الطقس', 'فوتبال', 'لیگ برتر', 'تیم ملی', 'فدراسیون', 'هواشناسی', 'سریال', 'ფეხბურთ', 'ֆուտբոլ', 'futbol', 'idman', 'superliqa', 'fotbal', 'meciul', 'horoscop', 'meteo', 'vremea', 'football', 'basketball', 'sport', 'international competition', 'yarış', 'fifa', 'uefa', 'ффа¤', 'реал"', 'نقل وانتقالات', 'horoscope', 'weather', 'hava durumu', 'okul aile', 'school director', 'училищн', 'pharmac',
]);

// Kutlama ve taziye iletileri siyasi gelişme sayılmaz.
const KUTLAMA = derle(['congratulat', 'birthday', 'condolence', 'holiday greeting', 'təbrik', 'ad günü', 'başsağlığı', 'поздрав', 'соболезнован', 'съболезнован', 'з днем народження', 'تهنئة', 'يهنئ', 'يعزي', 'تعزية', 'يعزّي', 'تسلیت', 'تبریک', 'συλλυπητηρι', 'ευχες', 'felicit', 'condoleanțe', 'tebrik', 'наградил', 'присвоил', 'госнаград', 'орден', 'звани', 'awarded', 'medal', 'kitab', 'kutladı', 'başsağlığı', 'taziye', 'anıldı']);
// Bölge dışındaki ülkeler: onların kendi seçimi ve iç siyaseti komşu siyaseti değildir.
const UZAK = derle([
  'trump', 'rubio', 'vance', 'u.s.', 'us¤', 'usa¤', 'america', 'congress', 'midterm', 'white house', 'france', 'french', 'le pen', 'ital', 'meloni', 'german', 'japan', 'china', 'chinese', 'korea', 'india', 'malaysia', 'kyrgyz', 'kazakh', 'uzbek', 'serbia', 'poland', 'polish', 'hungar', 'cuba', 'venezuel', 'brazil', 'britain', 'uk¤', 'spain', 'czech', 'kosovo',
  'abd¤', 'amerika', 'fransa', 'italya', 'alman', 'japon', 'çin¤', 'kırgız', 'kazak', 'özbek', 'doğu türkistan', 'sırbistan', 'polonya', 'macar', 'ak parti', 'dem parti', 'chp¤', 'asgari ücret',
  'trump', 'franț', 'francez', 'italia', 'giorgi[ae]', 'german', 'serbia', 'ungar', 'polon', 'sua¤', 'statele unite', 'spani', 'brazil',
  'трамп', 'сша¤', 'сащ¤', 'конгресс', 'франц', 'итал', 'мелони', 'герман', 'япон', 'кита', 'коре[йия]', 'киргиз', 'казах', 'узбек', 'серб', 'сърб', 'польш', 'венгр', 'унгар', 'угорщ', 'куб[аы]', 'німеч', 'американ',
  'τραμπ', 'ηπα¤', 'γαλλ', 'ιταλ', 'γερμαν', 'κιν(α|εζ)', 'σερβ', 'ισπαν', 'βρεταν',
  'ترامب', 'ترمب', 'ترامپ', 'أميركي', 'أمريكي', 'آمریکا', 'فرنسا', 'فرانسه', 'إيطاليا', 'ماليزي', 'کوبا', 'كوبا', 'الجزائر', 'تونس', 'الكونغو', 'اليابان', 'الصين', 'آلمان', 'ألمانيا', 'السودان¤',
  'ამერიკ', 'ტრამპ', 'ԱՄՆ', 'թրամփ', 'abş¤', 'tramp',
]);
// Haberin siyaset değeri: 0 ise siyaset haberi değildir. Başlıkta geçen söz metinde geçenden ağır basar.
export function siyasetPuani(h, kendi = []) {
  const b = yalin(h.baslik), m = yalin(h.ozet ?? '');
  if (DISI.test(b)) return 0;
  const s = SECIM.test(b), i = IC.test(b), d = DIS.test(b);
  if (!s && !i && !d) return 0;
  if (KUTLAMA.test(b)) return 0;
  const k = kaynakBul.get(h.kaynak), yabanci = yabanciMi(k?.dil), basta = ulkeleriBul(h.baslik, yabanci), hepsi = ulkeleriBul(`${h.baslik}. ${h.ozet ?? ''}`, yabanci), benim = new Set(kendi.map((u) => (/^(Kıbrıs|KKTC)/.test(u) ? 'Kıbrıs' : u)));
  const bizden = basta.some((u) => benim.has(u)), metinde = hepsi.some((u) => benim.has(u)), uzak = UZAK.test(b), yabanBas = uzak || basta.some((u) => !benim.has(u) && u !== 'Türkiye');
  // Uzak bir ülkenin seçimi, kendi ülkemizin adı başlıkta geçmiyorsa konu dışıdır.
  if (uzak && !bizden && (s || !metinde)) return 0;
  // Türkçe yayın yapan yabancı kaynaklar Türkiye'nin iç gündemini de yazar; ülkenin adı geçmiyorsa haber alınmaz.
  if (k?.dil === 'tr' && !benim.has('Kıbrıs') && !metinde) return 0;
  if (yabanBas && !bizden && !metinde) return 0;
  return (s ? 5 : 0) + (i ? 2 : 0) + (d ? 2 : 0) + (SECIM.test(m) ? 1 : 0) + (bizden ? 2 : metinde || !yabanBas ? 1 : 0) + (hepsi.includes('Türkiye') ? 3 : 0);
}

// Başlıktaki sözcüklerin kökleri, her alfabede. Sayılar benzerlik kurmasın diye atılır.
const kokler = (metin) => new Set(yalin(metin).split(/[^\p{L}]+/u).filter((w) => w.length > 3).map((w) => w.slice(0, 6)));
// Okunacak haberler: aynı gelişmeyi yazan kaynak sayısı önemin en iyi göstergesidir. Aynı gelişmeden yalnızca bir haber okunur.
export function adaylar(db, a, azami = SINIR) {
  const kimlik = JSON.stringify(a.kaynaklar.map((k) => k.id));
  const l = db.prepare(`SELECT h.* FROM haber h WHERE h.tarih>=? AND h.olay IS NULL AND h.durum='elendi' AND h.kaynak IN (SELECT value FROM json_each(?)) ORDER BY h.tarih DESC`).all(once(36 * SAAT), kimlik);
  const okunan = db.prepare('SELECT h.baslik FROM siyaset s JOIN haber h ON h.id=s.haber WHERE s.ajan=? AND h.tarih>=?').all(a.id, once(48 * SAAT)).map((x) => kokler(x.baslik));
  const gorulen = new Set(db.prepare('SELECT haber FROM siyaset WHERE ajan=?').all(a.id).map((x) => x.haber));
  const k = [];
  for (const h of l) {
    const p = siyasetPuani(h, a.ulkeler ?? []);
    if (!p) continue;
    const s = kokler(h.baslik), e = k.find((x) => jaccard(x.s, s) >= 0.4);
    if (e) { e.kaynak.add(h.kaynak); e.p = Math.max(e.p, p); e.okundu ||= gorulen.has(h.id); } else k.push({ h, s, p, kaynak: new Set([h.kaynak]), okundu: gorulen.has(h.id) });
  }
  const l2 = k.filter((x) => !x.okundu && !okunan.some((o) => jaccard(o, x.s) >= 0.4)).map((x) => ({ ...x, deger: x.p + Math.min(4, x.kaynak.size - 1) * 2 })).filter((x) => x.deger >= 3)
    .sort((x, y) => y.deger - x.deger || y.h.tarih.localeCompare(x.h.tarih));
  // Kıbrıs'ta iki yönetimin basını ayrı ayrı sıralanır; biri ötekinin yerini tutmasın.
  const taraf = (x) => kaynakBul.get(x.h.kaynak)?.ulke, iki = siyaset.ulkeler.filter((u) => u.ajan === a.id).length > 1;
  const sec = iki ? [...l2.filter((x) => taraf(x) === 'KKTC').slice(0, Math.ceil(azami / 2)), ...l2.filter((x) => taraf(x) !== 'KKTC').slice(0, Math.floor(azami / 2))] : l2.slice(0, azami);
  return sec.map((x) => ({ ...x.h, deger: x.deger, yanki: x.kaynak.size }));
}

// Kıbrıs ajanı iki yönetimin basınını birden okur; haber, sözünü ettiği tarafa yazılır.
const KKTC = /KKTC|Kuzey Kıbrıs|Erhürman|İncirli|Üstel|CTP|UBP|TDP|YDP|Kıbrıs Türk/, GKRY = /GKRY|Güney Kıbrıs|Rum|Hristodulidis|AKEL|DİSİ|DİKO|ELAM|Neofitu|Annita/;
export function haberUlkesi(ajan, ozet, kaynakUlke) {
  const l = siyaset.ulkeler.filter((u) => u.ajan === ajan);
  if (l.length < 2) return l[0]?.id ?? null;
  const k = KKTC.test(ozet), g = GKRY.test(ozet);
  return k !== g ? (k ? 'kktc' : 'gkry') : kaynakUlke === 'KKTC' ? 'kktc' : 'gkry';
}

// Çeviride adı geçen önemli kişi özgün metinde de geçmelidir; model benzer adları karıştırabiliyor.
const KISI = Object.entries({
  'Paşinyan': ['pashinyan', 'pașinian', 'paşinyan', 'пашинян', 'пашінян', 'փաշինյան', 'πασινιαν', 'باشينيان', 'پاشینیان', 'ფაშინიან'], 'Aliyev': ['aliyev', 'əliyev', 'алиев', 'алієв', 'ալիև', 'αλιεφ', 'علييف', 'علی اف', 'علی‌اف', 'ალიევ'],
  'Putin': ['putin', 'путин', 'путін', 'πουτιν', 'بوتين', 'پوتین', 'პუტინ', 'պուտին'], 'Zelenski': ['zelensk', 'зеленск', 'зеленськ', 'ζελενσκ', 'زيلينسكي', 'زلنسکی', 'ზელენსკ', 'զելենսկ'], 'Erdoğan': ['erdogan', 'ərdoğan', 'эрдоган', 'ердоган', 'ερντογαν', 'أردوغان', 'اردوغان', 'ერდოღან', 'էրդողան'],
  'Miçotakis': ['mitsotakis', 'miçotakis', 'μητσοτακ', 'мицотакис', 'міцотакіс', 'ميتسوتاكيس'], 'Çipras': ['tsipras', 'çipras', 'τσιπρ', 'ципрас'], 'Andrulakis': ['androulak', 'andrulak', 'ανδρουλακ'], 'Radev': ['radev', 'радев'], 'Hristodulidis': ['christodoulid', 'hristodulid', 'χριστοδουλιδ'], 'Erhürman': ['erhurman', 'ερχιουρμαν'],
  'Şara': ['sharaa', 'al-shara', 'şara', 'الشرع', 'шараа', 'σαρα'], 'Zeydi': ['zaidi', 'zeydi', 'الزيدي', 'الزيـدي', 'زیدی'], 'Pezeşkiyan': ['pezeshkian', 'pezeşkiyan', 'پزشکیان', 'بزشكيان', 'пезешкиан'], 'Kobakhidze': ['kobakhidze', 'кобахидзе', 'კობახიძ'], 'Koçaryan': ['kocharyan', 'кочарян', 'քոչարյան'],
  'Netanyahu': ['netanyahu', 'نتنياهو', 'نتانیاهو', 'нетаньяху', 'нетаняху', 'νετανιαχου'], 'Trump': ['trump', 'tramp', 'трамп', 'τραμπ', 'ترامب', 'ترمب', 'ترامپ', 'ტრამპ', 'թրամփ'], 'Macron': ['macron', 'makron', 'макрон', 'μακρον', 'ماكرون', 'ماکرون'], 'Fidan': ['fidan', 'фидан', 'φινταν', 'فيدان', 'فیدان'],
}).map(([ad, l]) => [new RegExp(`(?<!\\p{L})${ad}(?!\\p{L})`, 'u'), derle(l)]);
export const kisilerTutuyorMu = (ceviri, h) => { const n = yalin(`${h.baslik} ${h.ozet ?? ''}`); return KISI.every(([tr, oz]) => !tr.test(ceviri) || oz.test(n)); };
// Romence veya Azerbaycan Türkçesine özgü harf, çevrilmemiş sözcük kaldığını gösterir.
const YABANCI_HARF = /[țșăəƏȚȘĂ]|\b(Prezident|Republica|President)\b/u;
// Yarım kalan cümle ve kimin konuştuğunu söylemeyen cümle kullanılmaz.
const YARIM = /(?<!\p{L})(yönelik|için|ile|ve|veya|olan|göre|karşı|dair)$|^Bir (kişi|yazar|uzman)(?!\p{L})/u;
// Model çıktısı da güvenilmez: çeviri özgün metinle denetlenir. Türkçe haberde kaynağın başlığı kullanılır.
const EKSIK = /\b(the|with|from|and|government|minister|election)\b/i;
export function siyasetTemizle(b, h) {
  const dil = kaynakBul.get(h.kaynak)?.dil;
  const c = dil === 'tr' ? yansizBaslik(h.baslik) : yonDuzelt(adDuzelt(String(b?.ozet ?? '').replace(/Əliyev/g, 'Aliyev').replace(/\s+/g, ' ').trim().slice(0, 320)), h);
  const tutar = dil === 'tr' || (c.length > 20 && !EKSIK.test(c) && !YABANCI_HARF.test(c) && !YARIM.test(c.replace(/\.$/, '')) && !/^(Metin|Bu metin|Haber(de)?|Başlık)\b/.test(c) && kisilerTutuyorMu(c, h) && ceviriTutuyorMu(c, h));
  // Başlığında seçim, anket, koalisyon gibi bir söz geçen haber seçim haberidir; model bunu sık sık iç siyaset sayıyor.
  return { ilgili: b?.ilgili === true, tur: SECIM.test(yalin(h.baslik)) ? 'secim' : SIYASET_TUR.includes(b?.tur) ? b.tur : 'ic', ozet: tutar ? c.replace(/\.$/, '') : '' };
}

export async function siyasetOku(db, a, { azami = SINIR, ilerleme = () => {}, okuyucu = model.siyasetOku, cevir = model.yabanciCevir, denetle = model.ceviriDenetle } = {}) {
  if (!a.ulkeler) return 0;
  const l = adaylar(db, a, azami), yaz = db.prepare('INSERT OR REPLACE INTO siyaset VALUES (?,?,?,?,?,?,?,?)');
  const ad = siyaset.ulkeler.filter((u) => u.ajan === a.id).map((u) => u.ad).join(' ve '), terim = siyaset.adlar[a.id] ?? '';
  const saglam = async (cumle, h, sozluk) => !!cumle && (await denetle({ baslik: h.baslik, ozet: h.ozet, cumle, terim: sozluk }).catch((e) => { if (e.cause?.code === 'ECONNREFUSED') throw e; return { dogru: false }; })).dogru === true;
  for (const [i, h] of l.entries()) {
    ilerleme(i + 1, l.length);
    const k = kaynakBul.get(h.kaynak), g = { kaynakAd: k?.ad ?? h.kaynak, baslik: h.baslik, ozet: h.ozet };
    try {
      const b = siyasetTemizle(await okuyucu({ ...g, ulke: ad, dil: DIL_ADI[k?.dil] ?? 'İngilizce', terim }), h);
      // Çeviri denetimden kalırsa yalnızca çeviri için bir kez daha sorulur. İkinci çeviri de kalırsa haber siteye konmaz.
      if (b.ilgili && k?.dil !== 'tr' && !(await saglam(b.ozet, h, terim))) {
        b.ozet = siyasetTemizle({ ozet: (await cevir(g, DIL_ADI[k?.dil] ?? 'İngilizce', [terim, TERIM[k?.dil]].filter(Boolean).join(', '))).baslik }, h).ozet;
        if (!(await saglam(b.ozet, h, terim))) b.ozet = '';
      }
      yaz.run(h.id, a.id, b.ilgili && b.ozet ? 'islendi' : b.ilgili ? 'cevrilemedi' : 'elendi', haberUlkesi(a.id, b.ozet, k?.ulke), b.tur, b.ozet, h.deger, new Date().toISOString());
    } catch (e) {
      if (e.cause?.code === 'ECONNREFUSED') throw e;
      yaz.run(h.id, a.id, 'hata', null, null, '', h.deger, new Date().toISOString()); console.error(`Siyaset haberi okunamadı (haber ${h.id}): ${e.message}`);
    }
  }
  return l.length;
}

const TARIH = (t) => (t.length === 7 ? `${t}-01` : t);
// Kalan gün, yerel güne göre hesaplanır. Yalnızca ayı bilinen olayda ayın son günü geçmeden "geçti" sayılmaz.
const kalan = (t, an) => Math.round((Date.parse(`${TARIH(t)}T00:00:00+03:00`) - Date.parse(`${an.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' })}T00:00:00+03:00`)) / GUN);
const gectiMi = (t, an) => (t.length === 7 ? t < an.toLocaleDateString('sv-SE', { timeZone: 'Europe/Istanbul' }).slice(0, 7) : kalan(t, an) < 0);

export function siyasetHaberleri(db, gun = 4) {
  const l = db.prepare("SELECT s.*, h.url, h.baslik, h.tarih, h.kaynak FROM siyaset s JOIN haber h ON h.id=s.haber WHERE s.durum='islendi' AND h.tarih>=? ORDER BY h.tarih DESC").all(once(gun * GUN))
    .map((x) => ({ id: x.haber, ulke: x.ulke, tur: x.tur, onem: x.onem, okundu: x.zaman, ozet: ekranYazi(x.ozet), ozgun: x.baslik, dil: DIL_ADI[kaynakBul.get(x.kaynak)?.dil] ?? '', tarih: x.tarih, url: x.url, kaynak: kaynakBul.get(x.kaynak)?.ad ?? x.kaynak, kaynakTur: '', konu: null }));
  return siyaset.ulkeler.flatMap((u) => haberKumele(l.filter((x) => x.ulke === u.id)));
}

export function siyasetVerisi(db, an = new Date()) {
  const kanit = ([id, neden]) => ({ ...siyaset.kanitlar[id], neden }), kaynak = (ids) => ids.map((id) => siyaset.kanitlar[id]), haber = siyasetHaberleri(db);
  const madde = (l) => l.map(([metin, ids]) => ({ metin, kaynak: kaynak(ids) }));
  const ad = new Map(siyaset.ulkeler.map((u) => [u.id, u.ad]));
  return {
    yazar: siyaset.yazar, guncelleme: siyaset.guncelleme, bakis: siyaset.bakis.map((b) => ({ ...b, ulkeler: b.ulkeler.map((id) => ({ id, ad: ad.get(id) })) })),
    takvim: siyaset.takvim.filter((t) => !gectiMi(t.tarih, an)).sort((x, y) => TARIH(x.tarih).localeCompare(TARIH(y.tarih))).map((t) => ({ ...t, ulkeAd: ad.get(t.ulke), kalan: kalan(t.tarih, an), kaynak: siyaset.kanitlar[t.kaynak] })),
    ulkeler: siyaset.ulkeler.map((u) => ({
      ...u, ic: madde(u.ic), dis: madde(u.dis), turkiye: madde(u.turkiye), grafik: u.grafik && { ...u.grafik, kaynak: siyaset.kanitlar[u.grafik.kaynak] }, secim: { ...u.secim, kalan: u.secim.tarih && !gectiMi(u.secim.tarih, an) ? kalan(u.secim.tarih, an) : null },
      senaryolar: u.senaryolar.map((s) => ({ ...s, aralik: aralik(s.olasilik), destek: s.destek.map(kanit), karsi: s.karsi.map(kanit) })), haberler: haber.filter((h) => h.ulke === u.id).slice(0, 25),
    })),
  };
}

// Tahmin karnesine giden biçim: süre, sorunun kendi son günüdür.
export function siyasetTahminleri() {
  const verildi = new Date(`${siyaset.guncelleme}T12:00:00+03:00`);
  return siyaset.ulkeler.map((u) => ({ id: `siyaset:${u.id}:${siyaset.guncelleme}`, kaynak: 'siyaset', konu: `siyaset-${u.id}`, ad: `Siyaset: ${u.ad}`, soru: u.soru, verildi: verildi.toISOString(), ufuk: Math.round((Date.parse(`${u.bitis}T12:00:00+03:00`) - verildi) / GUN), senaryolar: u.senaryolar.map((s) => ({ ...s, sablon: s.id })) }));
}
