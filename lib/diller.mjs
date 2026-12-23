// Komşu ülkelerin kendi dillerindeki haberler için sözcük listeleri.
// Yalnızca ön eleme ve çeviri denetiminde kullanılır; çeviriyi yerel model yapar.
export const DIL_ADI = { tr: 'Türkçe', en: 'İngilizce', el: 'Yunanca', bg: 'Bulgarca', ru: 'Rusça', ar: 'Arapça', fa: 'Farsça', ka: 'Gürcüce', hy: 'Ermenice', az: 'Azerbaycan Türkçesi', ro: 'Rumence', uk: 'Ukraynaca' };
// Türkçe ve İngilizce dışındaki kaynak. Bunlarda çeviri denetimden geçmezse haber kullanılmaz: özgün başlığı okuyan anlayamaz.
export const yabanciMi = (dil) => !!dil && dil !== 'tr' && dil !== 'en';

// Modelin sık karıştırdığı sözcükler; çeviri isteğine yalnızca haberin dilindeki liste eklenir.
export const TERIM = {
  ar: "رضائي = Rızai, نشر بعثة = görev gücü konuşlandırma, صاروخ = füze (roket değil), جهاز مكافحة الإرهاب = Terörle Mücadele Teşkilatı, أبو قصرة = Ebu Kasra (Suriye Savunma Bakanı), لجنة التحقيق الدولية = Uluslararası Soruşturma Komisyonu, عجلة = araç (tekerlek değil), ذي قار = Zikar, الناصرية = Nasıriye, القائد العام للقوات المسلحة = Silahlı Kuvvetler Başkomutanı (Irak'ta başbakan), الزيدي = Zeydi, الحشد الشعبي = Haşdi Şabi, كتائب حزب الله = Ketaib Hizbullah, آيزنكوت = Eisenkot, الحرس الثوري = Devrim Muhafızları, قسد = SDG, الأمن العام = Genel Güvenlik, الأمن الداخلي = İç Güvenlik, مخلفات الحرب = savaştan kalma patlayıcı, مسيّرة = İHA, غارة = hava saldırısı, توغل = kara birliklerinin girmesi, جازان = Cizan, نشر قوات = asker konuşlandırma, إدانات عربية = Arap ülkelerinin kınamaları, ماكرون = Macron, ريف = kırsal, هدنة = ateşkes, إقليم كردستان = Irak Kürt Bölgesel Yönetimi, أكسيوس = Axios, القنيطرة = Kuneytra, السويداء = Süveyda, الحسكة = Haseke, حلب = Halep, درعا = Dera",
  fa: "رضایی = Rızai, جان فدای ملت = milleti için canını feda eden, سنگر = mevzi, سپاه پاسداران = Devrim Muhafızları, ارتش = ordu, جاسک = Cask, بندرعباس = Bender Abbas, پدافند = hava savunma, پهپاد = İHA, موشک = füze, کتائب حزب‌الله = Ketaib Hizbullah, تنگه هرمز = Hürmüz Boğazı, رزمایش = tatbikat, آتش‌بس = ateşkes, ناو = savaş gemisi, آیزنکوت = Eisenkot",
  el: "στόχος Patriot = hedefte Patriot var (Patriot ile vurmak değil), νοτίως της Κύπρου = Kıbrıs'ın güneyinde (Güney Kıbrıs'ta değil), στοχοποιήσαμε Patriot = Patriot sistemini hedef aldık, τελεσίγραφο = ültimatom, αντιναύαρχος = koramiral, υποναύαρχος = tümamiral, αντιστράτηγος = korgeneral, αντιπτέραρχος = hava korgeneral, Εμιράτα = BAE, Έβρος = Meriç, Αλεξανδρούπολη = Dedeağaç, Κομοτηνή = Gümülcine, Ξάνθη = İskeçe, Ορεστιάδα = Orestiada, Διδυμότειχο = Dimetoka, Χίος = Sakız, Λέσβος = Midilli, Ρόδος = Rodos, Κως = İstanköy, Σάμος = Sisam, Καστελλόριζο = Meis, Κρήτη = Girit, Αιγαίο = Ege, ΓΕΕΘΑ = Yunanistan Genelkurmayı, Ένοπλες Δυνάμεις = Silahlı Kuvvetler, ΑΟΖ = münhasır ekonomik bölge, υφαλοκρηπίδα = kıta sahanlığı, Κυπριακή Δημοκρατία = GKRY, κατεχόμενα = KKTC, Δένδιας = Dendias",
  bg: "началник на отбраната = Genelkurmay Başkanı (bakan değil), министър на отбраната = Savunma Bakanı, удар = saldırı, въоръжени сили = silahlı kuvvetler, изтребител = savaş uçağı, Черно море = Karadeniz, Кърджали = Kırcaali, Бургас = Burgaz, Хасково = Hasköy, Айзенкот = Eisenkot, Песков = Peskov",
  ru: "Запад = Batı ülkeleri (Batı Ermenistan gibi bir yer adı değil), БПЛА = İHA, ВСУ = Ukrayna ordusu, ВС РФ = Rus ordusu, Минобороны = Savunma Bakanlığı, НПЗ = petrol rafinerisi, Ильский = İlski, участники войны = savaşa katılanlar, ПВО = hava savunma, СВО = Ukrayna'daki savaş, противник = karşı taraf, шины = lastik, Керченский мост = Kerç Köprüsü, Краматорск = Kramatorsk",
  ka: "დრონი = İHA, შავი ზღვა = Karadeniz, აფხაზეთი = Abhazya, ცხინვალი = Tshinvali, ბათუმი = Batum, აჭარა = Acara, საოკუპაციო = işgal, თავდასხმა = saldırı, დანაკარგები = kayıplar",
  hy: "անօդաչու = İHA, ՆԱՏՕ = NATO, Էրդողան = Erdoğan, Փաշինյան = Paşinyan, Սյունիք = Sünik, սահման = sınır, հռչակագիր = bildiri, պաշտպանության նախարարություն = Savunma Bakanlığı",
  az: "olub = idi veya imiş, Rumıniya = Romanya, Ukrayna = Ukrayna, Gürcüstan = Gürcistan, İraq = Irak, dron = İHA, müdafiə = savunma, hərbi = askerî, PUA = İHA, atəşkəs = ateşkes, təlim = tatbikat, baş nazir = başbakan, nazir = bakan, xarici işlər = dışişleri, hücum = saldırı, sazişi = anlaşması",
  uk: "БпЛА = İHA, ЗСУ = Ukrayna ordusu, Сили оборони = Ukrayna savunma güçleri, ППО = hava savunma, РФ = Rusya, росіяни = Ruslar, окупанти = işgal güçleri, обстріл = topçu ateşi, вибух = patlama, ОВА = bölge askerî yönetimi, Чорне море = Karadeniz, Херсон = Herson, Миколаїв = Mıkolayiv, Одеса = Odesa, Запоріжжя = Zaporijya, Крим = Kırım, Туреччина = Türkiye, поранені = yaralılar, загинули = öldü",
  ro: "au dislocat = konuşlandırdı, apărare = savunma, dronă = İHA, rachete = füzeler, Marea Neagră = Karadeniz, MApN = Romanya Savunma Bakanlığı, sistem antidronă = İHA savar sistemi, brațul Sulina = Sulina kolu, armistițiu = ateşkes",
};
// Çeviride adı geçip kaynakta Türkiye'den hiç söz edilmiyorsa model şehri uydurmuştur.
export const TURK_SEHRI = /(sanliurfa|urfa|gaziantep|antep|hatay|antakya|iskenderun|kilis|mardin|diyarbakir|sirnak|hakkari|igdir|\bkars\b|ardahan|artvin|\brize\b|trabzon|samsun|sinop|edirne|kirklareli|tekirdag|canakkale|izmir|mugla|marmaris|bodrum|antalya|mersin|adana|incirlik|kurecik|erzurum|malatya)/;

// Aksan ve hareke farkları silinir, Arapça ve Farsça harflerin iki yazımı tek biçime getirilir.
export const yalin = (s) => s.replace(/İ/g, 'i').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
  .replace(/ı/g, 'i').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/[\u200b-\u200f]/g, ' ')
  .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0));

// Arapçada "ve", "ile", "-e" gibi ekler sözcüğün başına yapışır; bu yüzden Arap harfli sözcükler sözcük içinde de aranır.
const arapMi = (k) => /\p{Script=Arabic}/u.test(k);
export function derle(sozcukler) {
  const l = sozcukler.map((k) => yalin(k).replace('¤', '(?![\\p{L}\\p{N}])')), arap = l.filter(arapMi), diger = l.filter((k) => !arapMi(k));
  return new RegExp([diger.length ? `(?<![\\p{L}\\p{N}])(?:${diger.join('|')})` : '', arap.length ? `(?:${arap.join('|')})` : ''].filter(Boolean).join('|'), 'u');
}
const SON = '¤'; // Sözcük burada bitmelidir.

const ASKERI = derle([
  // Yunanca
  'στρατο', 'στρατι', 'στρατευ', 'πυραυλ', 'πολεμο', 'πολεμικ', 'πολεμου', 'φρεγατ', 'υποβρυχι', 'μαχητικ', 'εθνικης αμυνας', 'αμυντικ', 'εξοπλισμ', 'εξοπλιστικ', 'οπλικ', 'οπλα' + SON, 'οπλων', 'ενοπλ', 'εκεχειρ', 'βομβαρδ', 'βομβ', 'επιθεσ', 'εναεριο χωρο', 'εναεριου χωρου', 'navtex', 'γκριζες ζωνες', 'υφαλοκρηπιδ', 'αοζ' + SON, 'γεεθα', 'γεν' + SON, 'εκρηξη', 'ναρκ(η|ες|ων)' + SON, 'μη επανδρωμεν',
  // Bulgarca, Rusça, Ukraynaca
  'арми', 'армей', 'военн', 'военен', 'военно', 'воиск', 'войн', 'ракет', 'дрон', 'беспилот', 'безпилот', 'бпла', 'обстрел', 'атак', 'удар(и|ил|ила|или|ите|ы|ов|ам|ами)' + SON, 'взрив', 'взрыв', 'оружи', 'въоръж', 'вооруж', 'отбран', 'оборон', 'фрегат', 'изтребител', 'истребител', 'примири', 'перемири', 'прекратяване на огъня', 'прекращени[ея] огня', 'минобороны', 'бомб', 'військ', 'армі', 'безпілот', 'обстріл', 'вибух', 'зброй', 'війн', 'перемир', 'припинення вогню', 'міноборони', 'зсу' + SON, 'ппо' + SON, 'всу' + SON, 'пво' + SON, 'нато' + SON, 'морски мини',
  // Arapça
  'عسكري', 'جيش', 'قوات', 'صاروخ', 'صواريخ', 'طائرة مسيرة', 'طائرات مسيرة', 'مسيّرات', 'قصف', 'غارة', 'غارات', 'هجوم', 'هدنة', 'وقف إطلاق النار', 'اشتباك', 'انفجار', 'سلاح', 'أسلحة', 'الدفاع', 'ميليشيا', 'فصائل', 'عبوة ناسفة', 'قسد', 'داعش', 'توغل', 'الحرب', 'التحالف الدولي',
  // Farsça
  'ارتش', 'سپاه', 'موشک', 'پهپاد', 'حمله', 'حملات', 'نظامی', 'جنگ', 'آتش بس', 'پدافند', 'تسلیحات', 'رزمایش', 'بمب', 'نیروی دریایی', 'ناوشکن', 'ناو هواپیمابر',
  // Gürcüce
  'სამხედრო', 'არმი', 'ჯარ', 'ომ(ი|ის|ში|ს)' + SON, 'რაკეტ', 'დრონ', 'თავდასხმ', 'იარაღ', 'თავდაცვ', 'აფეთქებ', 'ცეცხლის შეწყვეტ', 'დაბომბვ',
  // Ermenice
  'բանակ', 'ռազմ', 'զինված', 'զինվոր', 'զինծառայ', 'հրթիռ', 'դրոն', 'անօդաչու', 'պատերազմ', 'հարձակ', 'սպառազին', 'զենք', 'պաշտպանության', 'հրադադար', 'պայթյուն',
  // Azerbaycan Türkçesi
  'hərbi', 'raket', 'müdafiə', 'atəşkəs', 'pua' + SON, 'pilotsuz', 'hücum', 'döyüş', 'müharibə', 'partlayış',
  // Rumence
  'armat[aăe]', 'armatei', 'rachet', 'dron[aăe]', 'apărar', 'război', 'atac', 'armistiți', 'încetarea focului', 'fregat', 'explozi', 'muniți', 'navă militar', 'mine marine',
]);
export const yabanciAskeriMi = (metin) => ASKERI.test(yalin(metin));

// Ülke adlarının komşu dillerdeki karşılıkları; lib/sozluk.mjs içindeki BOLGE listesini tamamlar.
export const YER = {
  'Türkiye': ['τουρκ', 'αγκυρα', 'κωνσταντινουπολ', 'ερντογαν', 'турци', 'турск', 'турец', 'турок', 'туреччин', 'турецьк', 'анкар', 'истанбул', 'стамбул', 'ердоган', 'эрдоган', 'تركي', 'أنقرة', 'إسطنبول', 'أردوغان', 'ترکیه', 'آنکارا', 'استانبول', 'اردوغان', 'თურქ', 'ანკარ', 'სტამბოლ', 'թուրք', 'անկարա', 'ստամբուլ', 'էրդողան', 'türk', 'ərdoğan', 'turci'],
  'Yunanistan': ['ελλαδ', 'ελλην', 'αθην', 'αιγαι', 'εβρο', 'θρακ', 'δωδεκαν', 'λεσβ', 'χιος', 'χιο' + SON, 'ροδο', 'σαμο', 'καστελοριζ', 'κρητ', 'αλεξανδρουπολ', 'ελληνοτουρκ', 'греці', 'грецьк', 'гърци', 'гръцк', 'греци', 'греческ', 'атин', 'اليونان', 'أثينا', 'یونان', 'საბერძნეთ', 'հունաստան', 'yunan', 'grecia', 'atena'],
  'Kıbrıs': ['κυπρ', 'λευκωσια', 'кіпр', 'кипър', 'кипр', 'قبرص', 'კვიპროს', 'կիպրոս', 'kipr', 'cipru'],
  'Suriye': ['συρια', 'συριακ', 'δαμασκ', 'сирі', 'сири', 'дамаск', 'سوري', 'دمشق', 'حلب', 'إدلب', 'الحسكة', 'الرقة', 'دير الزور', 'السويداء', 'القنيطرة', 'درعا', 'قسد', 'სირი', 'სირიის', 'սիրիա', 'suriya', 'siria'],
  'Irak': ['ιρακ', 'βαγδατ', 'ірак', 'ирак', 'багдад', 'العراق', 'عراق', 'بغداد', 'أربيل', 'كركوك', 'البصرة', 'الموصل', 'الحشد الشعبي', 'ერაყ', 'իրաք', 'iraq', 'i̇raq', 'irak'],
  'İran': ['ιραν', 'τεχεραν', 'ормуз', 'іран', 'иран', 'техеран', 'тегеран', 'إيران', 'ایران', 'طهران', 'تهران', 'هرمز', 'سپاه', 'الحرس الثوري', 'ირან', 'თეირან', 'իրան', 'թեհրան', 'ορμουζ', 'i̇ran', 'teheran', 'tehran'],
  'İsrail': ['ισραηλ', 'νετανιαχου', 'ізраїл', 'израел', 'израил', 'إسرائيل', 'الاحتلال', 'اسرائیل', 'صهیونیستی', 'ისრაელ', 'իսրայել', 'i̇srail', 'israel'],
  'Filistin': ['παλαιστιν', 'γαζα' + SON, 'χαμας', 'палестин', 'газа' + SON, 'сектор газ', 'хамас', 'فلسطين', 'غزة', 'حماس', 'غزه', 'პალესტინ', 'ღაზა', 'պաղեստին', 'գազայ', 'fələstin', 'qəzza', 'fâșia gaza', 'gaza'],
  'Lübnan': ['λιβαν', 'χεζμπολα', 'βηρυτ', 'ліван', 'ливан', 'хизбула', 'хезболла', 'бейрут', 'لبنان', 'بيروت', 'حزب الله', 'بیروت', 'ლიბან', 'լիբանան', 'livan', 'liban'],
  'Mısır': ['αιγυπτ', 'καιρο' + SON, 'єгипет', 'єгипт', 'египет', 'египт', 'مصري', 'القاهرة', 'ეგვიპტ', 'եգիպտոս', 'misir', 'egipt'],
  'Libya': ['λιβυ', 'χαφταρ', 'τριπολ', 'лівії', 'лівія', 'либи', 'ливи[яию]', 'ливийск', 'ليبيا', 'لیبی', 'ლიბი', 'լիբիա', 'liviya', 'libia'],
  'Ürdün': ['ιορδανι', 'йордани', 'иордани', 'الأردن', 'اردن', 'იორდანი', 'հորդանան', 'iordania'],
  'Yemen': ['υεμεν', 'χουθι', 'ερυθρα θαλασσα', 'йемен', 'хути', 'хуси', 'اليمن', 'یمن', 'الحوثي', 'حوثی', 'იემენ', 'եմեն', 'yəmən'],
  'Suudi Arabistan': ['σαουδικ', 'саудит', 'السعودية', 'عربستان', 'საუდ', 'սաուդ', 'səudiyyə', 'arabia saudit'],
  'BAE': ['ηνωμενα αραβικα εμιρατα', 'εμιρατ', 'емирств', 'эмират', 'الإمارات', 'امارات', 'emiratele arabe', 'bəə' + SON],
  'Katar': ['καταρ' + SON, 'катар', 'قطر', 'კატარ', 'կատար' + SON, 'qətər'],
  'Rusya': ['ρωσ', 'μοσχα', 'πουτιν', 'кремл', 'руси[яию]', 'русия', 'руск', 'росси', 'русск', 'москв', 'москов', 'путин', 'путін', 'росі', 'рф' + SON, 'روسي', 'روسيا', 'روسیه', 'روس' + SON, 'موسكو', 'مسکو', 'بوتين', 'پوتین', 'რუს', 'მოსკოვ', 'პუტინ', 'ռուս', 'մոսկվա', 'պուտին', 'rusiya', 'rusia', 'moscova', 'kreml'],
  'Ukrayna': ['ουκραν', 'κιεβ', 'κριμαι', 'ζελενσκ', 'украин', 'украйн', 'україн', 'київ', 'києв', 'зеленськ', 'одещин', 'херсон', 'миколаїв', 'миколаєв', 'запоріж', 'киев', 'крым', 'крим' + SON, 'зеленск', 'одес', 'أوكراني', 'اوکراین', 'უკრაინ', 'კიევ', 'ყირიმ', 'ուկրաինա', 'ukrayna', 'ucrain', 'zelenski', 'crimee'],
  'Romanya': ['ρουμανι', 'румун', 'румъни', 'румыни', 'رومانيا', 'რუმინ', 'ռումինիա', 'români', 'bucurești', 'rumıniya'],
  'Bulgaristan': ['βουλγαρ', 'българ', 'болгар', 'софия', 'بلغاريا', 'ბულგარეთ', 'բուլղարիա', 'bolqarıstan'],
  'Moldova': ['μολδαβι', 'молдов', 'приднестр', 'მოლდოვ', 'transnistri'],
  'Gürcistan': ['γεωργιανικ', 'грузі', 'тбілісі', 'грузи', 'тбилиси', 'абхази', 'جورجيا', 'گرجستان', 'საქართველ', 'ქართულ', 'აფხაზეთ', 'თბილის', 'ცხინვალ', 'վրաստան', 'gürcüstan'],
  'Ermenistan': ['αρμενι', 'вірмен', 'армени', 'армян', 'ереван', 'أرمينيا', 'ارمنستان', 'სომხეთ', 'ერევან', 'հայաստան', 'երևան', 'հայկական', 'ermənistan'],
  'Azerbaycan': ['αζερμπαιτζαν', 'азербайджан', 'баку' + SON, 'карабах', 'أذربيجان', 'جمهوری آذربایجان', 'آذربایجان', 'აზერბაიჯან', 'ბაქო', 'ադրբեջան', 'արցախ', 'ղարաբաղ', 'azərbaycan', 'bakı', 'naxçıvan', 'qarabağ'],
};

export const DENIZ_ADI = {
  karadeniz: ['μαυρη θαλασσα', 'μαυρης θαλασσας', 'черно(е|м|го)? мор', 'чорн(е|ого|ому) мор', 'البحر الأسود', 'دریای سیاه', 'შავი ზღვ', 'შავ ზღვა', 'սև ծով', 'qara dəniz', 'marea neagră', 'mării negre'],
  kizildeniz: ['ερυθρα θαλασσα', 'ερυθρας θαλασσας', 'червено море', 'червон(е|ого|ому) мор', 'красн(ое|ом|ого) мор', 'البحر الأحمر', 'دریای سرخ', 'წითელ', 'կարմիր ծով', 'qırmızı dəniz', 'marea roșie'],
  akdeniz: ['μεσογει', 'средиземн', 'середземн', 'البحر المتوسط', 'المتوسط', 'مدیترانه', 'ხმელთაშუა', 'միջերկրական', 'aralıq dənizi', 'mediteran'],
  hazar: ['κασπια', 'каспи', 'قزوين', 'خزر', 'კასპი', 'կասպից', 'xəzər'],
  hurmuz: ['ορμουζ', 'ормуз', 'هرمز', 'ჰორმუზ', 'ორმუზ', 'հորմուզ', 'hörmüz', 'ormuz'],
  basra: ['περσικο', 'персийск', 'персидск', 'الخليج', 'خلیج فارس', 'البصرة', 'სპარსეთის ყურ', 'պարսից ծոց', 'fars körfəzi', 'golful persic'],
};

// Başlıkta ölüm bildirildiğini gösteren sözcükler.
export const OLUM = derle(['νεκρ', 'σκοτω', 'πεθαν', 'убит', 'убив', 'загин', 'погиб', 'вбит', 'вбив', 'помер', 'умер', 'смърт', 'мъртв', 'смерт', 'مقتل', 'قتلى', 'قتيل', 'استشهاد', 'شهيد', 'شهداء', 'وفاة', 'کشته', 'شهید', 'جان باخت', 'დაიღუპ', 'მოკლ', 'გარდაიცვ', 'զոհվ', 'սպանվ', 'մահաց', 'həlak', 'şəhid', 'öldürül', 'morți', 'uciși', 'ucis', 'decedat']);

// Yazıyla verilen sayılar; çeviride rakamla yazılabilir.
export const SAYI_YABANCI = Object.fromEntries(Object.entries({
  1: ['ενας', 'ενα', 'μια', 'един', 'една', 'один', 'одна', 'یک', 'واحد', 'ერთი', 'մեկ', 'bir', 'un', 'o'], 2: ['δυο', 'два', 'две', 'двама', 'двое', 'дві', 'двоє', 'двох', 'دو', 'اثنان', 'اثنين', 'شخصان', 'شخصين', 'قتيلان', 'قتيلين', 'جنديان', 'جنديين', 'مدنيين', 'ორი', 'երկու', 'iki', 'doi', 'doua'],
  3: ['τρεις', 'τρια', 'три', 'трима', 'трое', 'трех', 'троє', 'трьох', 'سه', 'ثلاثة', 'ثلاث', 'სამი', 'երեք', 'üç', 'trei'], 4: ['τεσσερις', 'τεσσερα', 'четири', 'четирима', 'четыре', 'четверо', 'чотири', 'чотирьох', 'چهار', 'أربعة', 'أربع', 'ოთხი', 'չորս', 'dörd', 'patru'], 5: ['πεντε', 'пет', 'петима', 'пять', 'пятеро', 'пятьох', 'پنج', 'خمسة', 'خمس', 'ხუთი', 'հինգ', 'beş', 'cinci'],
  6: ['εξι', 'шест', 'шестима', 'шесть', 'шість', 'шестеро', 'شش', 'ستة', 'ست', 'ექვსი', 'վեց', 'altı', 'sase'], 7: ['επτα', 'εφτα', 'седем', 'семь', 'сім', 'семеро', 'هفت', 'سبعة', 'سبع', 'შვიდი', 'յոթ', 'yeddi', 'sapte'], 8: ['οκτω', 'οχτω', 'осем', 'восемь', 'вісім', 'هشت', 'ثمانية', 'ثمان', 'რვა', 'ութ', 'səkkiz', 'opt'],
  9: ['εννεα', 'εννια', 'девет', 'девять', 'نه', 'تسعة', 'تسع', 'ცხრა', 'ինը', 'doqquz', 'noua'], 10: ['δεκα', 'десет', 'десять', 'ده', 'عشرة', 'عشر', 'ათი', 'տասը', 'on', 'zece'],
}).flatMap(([n, l]) => l.map((k) => [yalin(k), n])));

// Aynı biçimde: Basra yazıyorsa kaynakta da geçmelidir (Basra Körfezi ayrı denetlenir).
export const BASRA = derle(['البصرة', 'بصره', 'βασρα', 'басра', 'ბასრა', 'բասրա', 'bəsrə', 'basra']);
