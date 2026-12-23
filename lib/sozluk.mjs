// Ucuz ön eleme: modele gitmeden önce haberin askeri olup olmadığına ve bölgeye bakar.
import { yalin, derle, yabanciAskeriMi, YER, DENIZ_ADI, OLUM, SAYI_YABANCI } from './diller.mjs';
export const kucuk = (s) => s.replace(/İ/g, 'i').replace(/I(?=[a-zçğıöşü])/g, 'i').toLowerCase().normalize('NFC');
export const sade = (s) => kucuk(s).replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Kök olarak aranır (kelime başında eşleşir). Metin "sade" biçimde karşılaştırılır.
const ASKERI = [
  // Türkçe
  'asker', 'ordu(su|lar|nun|ya|dan)?\\b', 'savas', 'catisma', 'fuze', 'muhimmat', 'bombard', 'bombala', 'hava saldiri', 'saldiri', 'insansiz hava', 'iha\\b', 'iha\'', 'siha', 'ihalar',
  'savunma', 'tatbikat', 'ateskes', 'donanma', 'firkateyn', 'denizalti', 'savas ucag', 'hava sahas', 'general', 'genelkurmay', 'tugay', 'silah', 'isgal', 'operasyon', 'nato\\b', 'nato\'', 'terorist', 'pkk', 'ypg', 'cephe', 'nukleer', 'balistik', 'milli savunma', 'msb\\b', 'tsk\\b',
  'patlama', 'hava ussu', 'sabotaj', 'explosion', 'blast', 'air ?base', 'sabotage', 'sanctions?\\b.*(arms|weapon)',
  // İngilizce
  'militar', 'army', 'armies', 'navy', 'naval', 'air force', 'airstrike', 'air strike', 'strikes?\\b', 'troops?\\b', 'soldier', 'missile', 'drone', 'uav', 'warship', 'frigate', 'destroyer', 'submarine', 'fighter jet', 'f-16', 'f-35', 's-400', 'eurofighter',
  'ceasefire', 'truce', 'defen[cs]e', 'weapon', 'arms\\b', 'ammunition', 'artillery', 'shelling', 'shelled', 'bomb', 'invasion', 'offensive', 'frontline', 'front line', 'nuclear', 'ballistic', 'idf\\b', 'irgc', 'hezbollah', 'hamas', 'houthi', 'wagner', 'war\\b', 'warfare', 'combat', 'brigade', 'battalion', 'deploy', 'airspace', 'intercept', 'militant', 'militia', 'peacekeep',
];
const ASKERI_RE = new RegExp(`(?<![a-z0-9])(?:${ASKERI.join('|')})`, 'i');
export const askeriMi = (metin, yabanci = false) => ASKERI_RE.test(sade(metin)) || (yabanci && yabanciAskeriMi(metin));

// Bölge ülkeleri: standart ad ve metinde aranacak karşılıkları.
export const BOLGE = {
  'Türkiye': ['turkiye', 'turkey', 'turkish', 'turk\\b', 'ankara', 'istanbul'],
  'Yunanistan': ['yunan', 'greece', 'greek', 'athens', 'atina', 'aegean', 'ege\\b'],
  'Kıbrıs': ['kibris', 'cyprus', 'cypriot', 'kktc', 'gkry', 'nicosia', 'lefkosa'],
  'Suriye': ['suriye', 'syria', 'damascus', 'halep', 'aleppo', 'idlib', 'sam yonetim'],
  'Irak': ['irak', 'iraq', 'bagdat', 'baghdad', 'erbil', 'kerkuk', 'kirkuk'],
  'İran': ['iran', 'tahran', 'tehran', 'irgc', 'hurmuz', 'hormuz'],
  'İsrail': ['israil', 'israel', 'idf\\b', 'netanyahu', 'tel aviv'],
  'Filistin': ['filistin', 'palestin', 'gazze', 'gaza', 'hamas', 'bati seria', 'west bank'],
  'Lübnan': ['lubnan', 'leban', 'hizbullah', 'hezbollah', 'beyrut', 'beirut'],
  'Mısır': ['misir\\b', 'egypt', 'kahire', 'cairo', 'sina\\b', 'sinai'],
  'Libya': ['libya', 'trablus', 'tripoli', 'bingazi', 'benghazi'],
  'Ürdün': ['urdun', 'jordan', 'amman'],
  'Yemen': ['yemen', 'husi', 'houthi', 'kizildeniz', 'red sea'],
  'Suudi Arabistan': ['suudi', 'saudi', 'riyad'],
  'BAE': ['birlesik arap', 'uae\\b', 'emirat', 'bae\\b'],
  'Katar': ['katar', 'qatar', 'doha'],
  'Rusya': ['rus\\b', 'ruslar', 'rusya', 'russia', 'moskova', 'moscow', 'kremlin', 'putin'],
  'Ukrayna': ['ukrayna', 'ukrain', 'kiev', 'kyiv', 'kirim', 'kerc', 'crimea', 'donetsk', 'kherson', 'odesa', 'odessa', 'zelensk'],
  'Romanya': ['romanya', 'romania', 'rumen'],
  'Bulgaristan': ['bulgar'],
  'Moldova': ['moldov', 'transdinyester', 'transnistria'],
  'Gürcistan': ['gurcistan', 'tiflis', 'tbilisi', 'abkhazia', 'abhazya', 'georgian'],
  'Ermenistan': ['ermeni', 'armenia', 'yerevan', 'erivan'],
  'Azerbaycan': ['azerbaycan', 'azerbaijan', 'baku', 'karabag', 'karabakh', 'nahcivan', 'nakhchivan', 'zengezur', 'zangezur'],
};
const BOLGE_RE = Object.entries(BOLGE).map(([ad, k]) => [ad, new RegExp(`(?<![a-z0-9])(?:${k.join('|')})`)]);
const YER_RE = new Map(Object.entries(YER).map(([ad, k]) => [ad, derle(k)]));
export function ulkeleriBul(metin, yabanci = false) {
  const m = sade(metin), n = yabanci ? yalin(metin) : '';
  return BOLGE_RE.filter(([ad, re]) => re.test(m) || (yabanci && YER_RE.get(ad)?.test(n))).map(([ad]) => ad);
}

// Haberin başka bir ajanstan alındığını gösteren ifadeler. Kopya haber tek kaynak sayılır.
const AJANS = [
  ['Reuters', /\breuters\b/i], ['AFP', /\bafp\b/i], ['AP', /\bassociated press\b|\(AP\)/], ['AA', /\banadolu (agency|ajansı)\b/i], ['TASS', /\btass\b/i],
  ['Interfax', /\binterfax\b/i], ['RIA', /\bria novosti\b/i], ['IRNA', /\birna\b/i], ['Mehr', /\bmehr news\b/i], ['Fars', /\bfars news\b/i], ['Tasnim', /\btasnim\b/i], ['Axios', /\baxios\b/i], ['Bloomberg', /\bbloomberg\b/i], ['WSJ', /\bwall street journal\b|\bwsj\b/i], ['NYT', /\bnew york times\b/i], ['SANA', /\bSANA\b/], ['Ukrinform', /\bukrinform\b/i],
  ['TimesOfIsrael', /\btimes of israel\b/i], ['AlJazeera', /\bal[ -]jazeera\b/i], ['ArabNews', /\barab news\b/i], ['TheTimes', /\bby the times\b|\bthe times (report|news)/i],
];
export const alintiAjans = (metin) => AJANS.find(([, re]) => re.test(metin))?.[0] ?? null;

const DURAK = new Set('ve ile bir bu icin olarak de da den dan the a an of in on to for and is are was were by with from at as that after over its his her said says icinde sonra gore ise ki daha en cok var olan oldu etti edildi yeni new'.split(' '));
export function kelimeler(metin) {
  // Türkçe ekleri kabaca atmak için ilk 6 harf alınır.
  return new Set(sade(metin).replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !DURAK.has(w)).map((w) => w.slice(0, 6)));
}
export function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let k = 0;
  for (const x of a) if (b.has(x)) k++;
  return k / (a.size + b.size - k);
}

// Modelin çevirmeden bıraktığı adlar kodla düzeltilir.
const AD = [[/\b(the )?houthi(s|ler)?\b/gi, 'Husiler'], [/\bhezbollah\b/gi, 'Hizbullah'], [/\b[İi]?hormuz\b/gi, 'Hürmüz'], [/\bcrimean?\b/gi, 'Kırım'], [/\bjeddah\b/gi, 'Cidde'], [/\bjazan\b/gi, 'Cizan'], [/\bbeirut\b/gi, 'Beyrut'], [/\blebanon\b/gi, 'Lübnan'], [/\btehran\b/gi, 'Tahran'], [/\bgaza\b/gi, 'Gazze'],
  [/\bkherson\b/gi, 'Herson'], [/\bzaporizhzhia\b|\bzaporozhye\b/gi, 'Zaporijya'], [/\bkharkiv\b|\bkharkov\b/gi, 'Harkiv'], [/\bodessa\b/gi, 'Odesa'], [/\bkyiv\b/gi, 'Kiev'], [/\bmoscow\b/gi, 'Moskova'], [/\bdnepropetrovsk\b|\bdnipropetrovsk\b/gi, 'Dnipropetrovsk'], [/\bdeir (al|el)-balah\b/gi, 'Deyr el-Belah'], [/\b(uavs?|drones?)\b/gi, 'İHA'], [/[İI]RGC|\bIRGC\b/g, 'Devrim Muhafızları'],
  [/\b(Bashar )?(al-)?Assad\b/gi, 'Esad'], [/\bsaudi\b/gi, 'Suudi'], [/\bkerch\b/gi, 'Kerç'], [/\bchernihiv\b/gi, 'Çernihiv'], [/Kırım'ya/g, "Kırım'a"], [/blokajı(?=n|\b)/gi, 'ablukası'], [/blokaj/gi, 'abluka'], [/Kırmızı Deniz/g, 'Kızıldeniz'], [/\bKıvı\b/g, 'Kiev'], [/\bUAE\b/g, 'BAE'], [/\bjedda\b/gi, 'Cidde'], [/\b(jizan|cazan)\b/gi, 'Cizan'], [/\bharkov\b/gi, 'Harkiv'], [/\bteheran\b/gi, 'Tahran'], [/\bzaporizhzhya\b/gi, 'Zaporijya'], [/\brebel (?=sald)/gi, 'İsyancı '], [/\bpiersine\b/g, 'iskelesine'], [/\binfanteri\b/g, 'piyade'], [/Birleşmiş Arap/g, 'Birleşik Arap'],
  [/\b(?:Dhi|Thi) Qar\b/gi, 'Zikar'], [/\b(?:el|al)-Zaidi\b/gi, 'ez-Zeydi'], [/(?<!\p{L})Za[yi]di(?!\p{L})/gu, 'Zeydi'], [/(?<!\p{L})(?:Mohsen|Muhsin) Rezae?i(?!\p{L})/gu, 'Muhsin Rızai'], [/(?<!\p{L})Rezaei(?!\p{L})/gu, 'Rızai'], [/ŭ/g, 'ı'], [/Halk (?:Mobilizasyon|Seferberlik) (?:Güçleri|Kuvvetleri)/gu, 'Haşdi Şabi'], [/(?<!\p{L})[Aa]ntinav\p{L}+/gu, 'Koramiral'], [/korporalar/g, 'kolordular'], [/(?<!\p{L})Cezana?(?!\p{L})/gu, 'Cizan'], [/(?<!\p{L})Makron(?!\p{L})/gu, 'Macron'], [/(?<=(?:sınırına|bölgesine|bölgeye|güneyine) yeniden konuş)(?=ma)/g, 'lan'], [/(?<!\p{L})Kıbrıs Cumhuriyeti(?!\p{L})/gu, 'GKRY']];
// Yazım kuralları (TDK Güncel Türkçe Sözlük). Çevirilere ve ekrandaki bütün başlıklara uygulanır; veritabanındaki özgün başlık değişmez.
const ULKE_ADI = "(?:Türkiye|Türk|Yunanistan|Yunan|Kıbrıs|Rusya|Rus|Ukrayna|İsrail|İran|Irak|Suriye|Lübnan|Yemen|Mısır|Ürdün|Libya|Suudi Arabistan|Birleşik Arap Emirlikleri|BAE|Katar|Kuveyt|ABD|Fransa|Fransız|Almanya|Alman|İngiltere|İngiliz|Polonya|Romanya|Kanada|Danimarka|Nepal|Ermenistan|Azerbaycan|Gürcistan|Pakistan|Çin)";
const buyut = (s) => s.replace(/(^| )(\p{Ll})/gu, (_, b, h) => b + h.toLocaleUpperCase('tr'));
const YAZIM = [
  // Ülke adıyla birlikte geçen kurum, makam ve bölge adları büyük harfle başlar.
  [new RegExp(`(?<=(?<!\\p{L})${ULKE_ADI}(?:['’]\\p{L}+)? )(?:dışişleri|içişleri|savunma|eğitim|enerji|sağlık|maliye) bakan(?:ı|lığı| yardımcısı)(?!\\p{L}{4})`, 'gu'), buyut],
  [new RegExp(`(?<=(?<!\\p{L})${ULKE_ADI}(?:['’]\\p{L}+)? )(?:başbakanı|cumhurbaşkanı|(?:silahlı|hava|kara|deniz) kuvvetleri)`, 'gu'), buyut],
  [new RegExp(`(?<!\\p{L})(?:güney|kuzey|doğu|batı)(?= (?:${ULKE_ADI}|Gazze|Kafkasya|Kudüs|Akdeniz)(?!\\p{L}))`, 'gu'), buyut],
  [/(?<=(?:Kerç|Kırım) )köprüsü/gu, buyut], [/(?<=BM )barış gücü/gu, buyut],
  [/(?<!\p{L})([Tt])arihi(?= (?:bir|adım|karar|zirve|ziyaret|fırsat|anlaşma) )/gu, '$1arihî'],
  [/(?<!\p{L})(?:Kataib|Kataeb|Kata'ib) Hizbullah/gu, 'Ketaib Hizbullah'], [/(?<!\p{L})Cazan(?!\p{L})/gu, 'Cizan'], [/(?<=\p{L} )Şehri'n/gu, "şehrin"],
  [/(?<!\p{L})([Dd])ini(?= (?:tören|lider|azınlı|özgürlü|inanç|bayram|bir|ve))/gu, '$1inî'],
  [/(?<!\p{L})([Hh])ükümet/gu, '$1ükûmet'], [/(?<!\p{L})([Rr])esmi(?!\p{L})/gu, '$1esmî'], [/(?<!\p{L})([Mm])illi(?!\p{L})/gu, '$1illî'], [/(?<!\p{L})([Gg])ayri ?resm[iî](?!\p{L})/gu, '$1ayriresmî'],
  [/(?<!\p{L})([Hh])al(?=(?:e|ine|inde|indeki|de)(?!\p{L}))/gu, '$1âl'], [/(?<!\p{L})([Zz])eka(?=(?:n[ıi]n|s[ıi]|y[ıi]|ya|yla)?(?!\p{L}))/gu, '$1ekâ'],
  [/([İi])mkan(?=\p{L}|\b)/gu, '$1mkân'], [/([Gg])üzergah/g, '$1üzergâh'], [/([Mm])ahkum/g, '$1ahkûm'], [/(?<!\p{L})([Dd])ahil(?!\p{L})/gu, '$1âhil'], [/([Dd])emiryolu/g, '$1emir yolu'], [/([Kk])arayolu/g, '$1ara yolu'],
  [/([Kk])arasular/g, '$1ara sular'], [/([İi])şbirli/g, '$1ş birli'], [/([Ee])şgüdüm/g, '$1ş güdüm'], [/(?<!\p{L})([Aa])rabulucu/gu, '$1ra bulucu'], [/([Yy])ayınla(?=[dmny])/g, '$1ayımla'],
  [/Hizbullah'n[ıi]n/g, "Hizbullah'ın"], [/(?<!\p{L})Huti(?=ler)/gu, 'Husi'], [/(?<!\p{L})Husiler'(?=\p{Ll})/gu, 'Husiler'], [/(?<=\p{Ll}*[bcçdfgğhjklmnprsştvyz])'n(?=[ıiuü]n(?!\p{L}))/gu, "'"], [/Hürmüz'd(?=a(?:n|ki)?(?!\p{L}))a/gu, "Hürmüz'de"], [/Hizbullah'ya/g, "Hizbullah'a"], [/iskeleyy/g, 'iskeley'], [/Kırım'e(?!\p{L})/gu, "Kırım'a"], [/Zelenskyy?(?!\p{L})/gu, 'Zelenski'],
  [/(\d)\.(\d{1,2})(?= (?:bin|milyon|milyar))/g, '$1,$2'], [/Suudi(?: Arabistan)? liderli /g, 'Suudi Arabistan öncülüğündeki '],
  [/brigadier general|brig\. gen\./gi, 'Tuğgeneral'], [/major general/gi, 'Tümgeneral'], [/Cezan(?= liman)/g, 'Cizan'], [/petrol tanker deniz/g, 'petrol tankeri deniz'],
  // Belirli bir tarih bildirmeyen ay adı küçük yazılır, eki kesmeyle ayrılmaz: "geçen kasımda", ama "20 Kasım'da".
  [/(?<=\p{Ll} )(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)'(?=\p{Ll})/gu, (_, a) => a.toLocaleLowerCase('tr')],
  // Gün adı tarihle birlikte değilse küçük yazılır.
  [/(?<=[\p{L}\d,;] )(Pazartesi|Salı|Çarşamba|Perşembe|Cuma|Cumartesi|Pazar)(?= gün)/gu, (g) => g.toLocaleLowerCase('tr')],
  // Kurum adlarına gelen ekler kesmeyle ayrılmaz.
  [/(Bakanlığı|Başkanlığı|Genelkurmayı|Kuvvetleri|Muhafızları|Kongresi|Konseyi|Komisyonu|Kurumu|Donanması|Filosu|Ordusu|İstikrar Gücü|Avrupa Birliği)'(?=\p{Ll})/gu, '$1'],
];
// "Türk askeri" (asker) ile "askerî tesis" (askerlikle ilgili) farklı yazılır.
const ASKERI_AD = /^\s+(?:tesis|üs|üss|hedef|birlik|birim|istihbarat|operasyon|varlı|güc|güç|yetkili|ekipman|donan|iş birli|harek|hastane|değer|şef|malzeme|unsur|sözcü|komutan|yardım|temas|yönetim|yük|saldır|personel|müdahale|üretim|çatışma)/;
const askeriYaz = (s) => s.replace(/(?<!\p{L})([Aa])skeri(?!\p{L})/gu, (tam, a, i) => (/(?:Türk|Rus|İsrail|Ukrayna|Pakistan|İran|ABD|Nepal|Nepalli|gücü|Gücü|\d|bin|fazla|yedek) $/.test(s.slice(0, i)) && !ASKERI_AD.test(s.slice(i + 6)) ? tam : `${a}skerî`));
export const yazimDuzelt = (s) => askeriYaz(YAZIM.reduce((x, [re, y]) => x.replace(re, y), s));
// Ekrana yazılan her başlık ve özet buradan geçer: kesme işareti tek biçime getirilir, yazım düzeltilir.
export const ekranYazi = (s) => (s ? yazimDuzelt(s.replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()) : s);
export const adDuzelt = (s) => yazimDuzelt(AD.reduce((x, [re, y]) => x.replace(re, y), s));
// Türkçe yayın yapan bazı kaynaklar (BRT gibi) akışa İngilizce haber de koyar; Türkçe sayılıp çevrilmeden gösterilmesin.
export const ingilizceMi = (s) => /\b(the|to|of|and|with|from|says?|after)\b/i.test(s) && !/(?<!\p{L})(ve|ile|bir|bu|için|da|de|mi|mı)(?!\p{L})|\p{L}{2}(?:lar|ler|dan|den|nda|nde|dı|di|du|dü|tı|ti|tu|tü|yor|acak|ecek|'\p{Ll}+)(?!\p{L})/u.test(s);
export const latinMi = (s) => !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{M}\s]/u.test(s);
// Türkçe başlıklardaki yüklü sıfatlar ekranda gösterilmez; özgün başlık haber listesinde aynen durur.
export const yansizBaslik = (s) => {
  const t = s.replace(/(^|[\s"“'‘])(?:(?:Soykırımcı|Katil|Haydut|İşgalci|Terörist|Siyonist)\s+)+(?=İsrail|Rus|Ukrayna|İran|ABD)/giu, '$1').trim();
  return t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
};
const SAYI = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12 };
const rakamlar = (s) => sade(yalin(s)).replace(/(\d)[.,](?=\d)/g, '$1').match(/\d+/g) ?? [];
// Özetteki her rakam kaynakta (rakam ya da yazıyla) geçmelidir. Geçmiyorsa özet kullanılmaz.
export function sayilarTutuyorMu(ozet, kaynak) {
  const var_ = new Set([...rakamlar(kaynak), ...sade(kaynak).split(/[^a-z]+/).filter((w) => Object.hasOwn(SAYI, w)).map((w) => String(SAYI[w])),
    ...yalin(kaynak).split(/[^\p{L}]+/u).filter((w) => Object.hasOwn(SAYI_YABANCI, w)).map((w) => SAYI_YABANCI[w])]);
  // "7.000" -> "7 bin" yazımı da kabul edilir.
  return rakamlar(ozet).every((r) => var_.has(r) || (/\bbin\b/.test(sade(ozet)) && var_.has(r + '000')));
}
const ULKE = { 'yunan': 'Yunanistan', 'rus': 'Rusya', 'turk': 'Türkiye', 'kuzey kibris': 'Kıbrıs', 'amerika': 'ABD', 'amerika birlesik devletleri': 'ABD', 'usa': 'ABD', 'us': 'ABD', 'united states': 'ABD', 'lebanon': 'Lübnan', 'gazze': 'Filistin', 'gazze seridi': 'Filistin', 'hamas': 'Filistin', 'houthi': 'Yemen', 'houthis': 'Yemen', 'husiler': 'Yemen', 'hizbullah': 'Lübnan', 'birlesik krallik': 'İngiltere', 'birlesik arap emirlikleri': 'BAE', 'israel': 'İsrail', 'birlesmis arap emirlikleri': 'BAE', 'saudi arabistan': 'Suudi Arabistan', 'saudi arabia': 'Suudi Arabistan', 'somalya': 'Somali', 'husniler': 'Yemen', 'syria': 'Suriye', 'russia': 'Rusya', 'ukraine': 'Ukrayna', 'kktc': 'Kıbrıs', 'kibris cumhuriyeti': 'Kıbrıs', 'baku': 'Azerbaycan', 'londra': 'İngiltere', 'kirim': 'Ukrayna', 'rumenya': 'Romanya', 'moskova': 'Rusya', 'tahran': 'İran', 'atina': 'Yunanistan', 'erivan': 'Ermenistan', 'gkry': 'Kıbrıs', 'guney kibris': 'Kıbrıs', 'guney kibris rum yonetimi': 'Kıbrıs', 'rum yonetimi': 'Kıbrıs', 'cyprus': 'Kıbrıs', 'georgia': 'Gürcistan', 'abhazya': 'Gürcistan', 'abkhazia': 'Gürcistan', 'guney osetya': 'Gürcistan', 'liban': 'Lübnan', 'iraq': 'Irak', 'greece': 'Yunanistan', 'turkey': 'Türkiye', 'egypt': 'Mısır', 'jordan': 'Ürdün', 'armenia': 'Ermenistan', 'azerbaijan': 'Azerbaycan', 'nahcivan': 'Azerbaycan', 'avrupa': 'AB', 'avrupa birligi': 'AB' };
const RESMI = new Map(Object.keys(BOLGE).map((a) => [sade(a), a]));
export const ulkeAdi = (u) => ULKE[sade(u)] ?? RESMI.get(sade(u)) ?? u;

// Adli haberler (dava, soruşturma, tutuklama emri) askeri olay sayılmaz.
const ADLI = /(sorusturma|mahkeme|yargilan|tutuklama emri|tutuklanmasi|\bcourt\b|\bprobe\b|\btrial\b|\bindict|arrest warrant|\barrests? (?:ex-|former))/;
export const adliMi = (baslik) => ADLI.test(sade(baslik));

// Olay bir konu dosyasına giriyor mu? Ülke gruplarından birinin bütün ülkeleri ya da bir anahtar sözcük yeter.
export function ilgiliMi(dosya, o) {
  const metin = kucuk(`${o.ozet} ${o.yer ?? ''}`);
  return dosya.ulkeler.some((g) => g.every((u) => o.ulkeler.includes(u))) || dosya.kelimeler.some((k) => new RegExp(`(?<!\\p{L})${k}`, 'u').test(metin));
}

const DENIZ = [[/karadeniz/, /black sea|karadeniz/, 'karadeniz'], [/kizildeniz|kizil deniz/, /red sea|kizildeniz|kizil deniz/, 'kizildeniz'], [/akdeniz/, /mediterranean|akdeniz/, 'akdeniz'], [/hazar/, /caspian|hazar/, 'hazar'], [/hurmuz/, /hormuz|hurmuz/, 'hurmuz'], [/basra korfezi/, /gulf|basra/, 'basra']];
const DENIZ_RE = Object.fromEntries(Object.entries(DENIZ_ADI).map(([ad, k]) => [ad, derle(k)]));
// Çeviride, kaynakta hiç geçmeyen bir ülke veya deniz varsa çeviriye güvenilmez.
// Yerel basın kendi ülkesinin adını çoğu zaman yazmaz; bu yüzden kaynağın ülkesi (kendi) de kabul edilir.
export function adlarTutuyorMu(ceviri, kaynak, { yabanci = false, kendi = null } = {}) {
  const k = new Set([...ulkeleriBul(kaynak, yabanci), kendi]), c = sade(ceviri), a = sade(kaynak), n = yabanci ? yalin(kaynak) : '';
  return ulkeleriBul(ceviri).every((u) => k.has(u)) && DENIZ.every(([tr, en, ad]) => !tr.test(c) || en.test(a) || (yabanci && DENIZ_RE[ad].test(n)));
}

// Başlıkta ölüm varsa çeviride de olmalıdır; "11 killed" bir kez "11 kişiye zarar verdi" diye çevrildi.
export const olumTutuyorMu = (ceviri, baslik, yabanci = false) => !(/\b(kill(s|ed|ing)?|dead|dies|died|deaths?|deadly)\b/i.test(baslik) || (yabanci && OLUM.test(yalin(baslik)))) || /öl|hayat|can (kayb|ver)|yaşam|şehit|katle|cinayet/i.test(ceviri);
