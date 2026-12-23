# Tarassut

Açık kaynak izleme ve öngörü uygulaması. "Tarassut" gözetleme demektir.

Türkiye ve çevresindeki askerî gelişmeleri kamuya açık haber kaynaklarından toplayan, aynı olayın haberlerini eşleştiren ve kanıt gücünü puanlayan yerel web uygulaması. Yapay zekâ bu bilgisayarda çalışır; token ücreti yoktur, haberler bir yapay zekâ servisine gönderilmez.

## Kullanım

1. Ollama uygulamasının açık olduğundan emin ol (saatin yanındaki simge).
2. `baslat.cmd` dosyasına çift tıkla. Tarayıcıda http://localhost:4173 açılır; sayfa hemen gelmezse birkaç saniye sonra yenile.
3. Uygulama açık kaldıkça ülke ajanları 30 veya 60 dakikada bir kendi basınını tarar. Kapatmak için siyah pencereyi kapat.
4. Sayfaların ne işe yaradığını ve terimleri menünün altındaki "Nasıl kullanılır?" düğmesi anlatır. Menü soldadır; yanında ok olan sayfalar tıklayınca alt başlıklarına ayrılır. Telefonda "Menü" düğmesiyle açılır. Dört grup vardır: Arz (özet); Haberler, Ülke ajanları, Mavi Vatan, Siber, Sosyal medya, Resmî kayıtlar (gündem); Senaryolar, Tahmin karnesi, Anlaşmalar (değerlendirme); Kaynaklar.

Gerekenler: Node.js 24 veya üstü, Ollama ve `gemma4:e4b-it-qat` modeli. Başka paket kurulmaz.

**Yalnızca kamuya açık bilgi kullan.** Birlik, görev veya hizmete özel hiçbir bilgiyi bu sisteme girme.

Kullanım sunumu: `Tarassut-nasil-kullanilir.pdf`

## Telefondan erişim (ağ modu)

Normalde site yalnızca bu bilgisayarda açılır. Aynı Wi-Fi'deki telefondan açmak için `baslat.cmd` yerine `baslat-ag.cmd` dosyasına çift tıkla.

1. Bilgisayardaki sayfada, sol menünün altında "Telefondan aç" düğmesi çıkar. Telefonda yazılacak adresi ve erişim kodunu gösterir. Aynı bilgi siyah pencerede de yazar.
2. Telefonda adresi aç, kodu gir. Telefon, sunucu kapanana kadar kodu yeniden sormaz.
3. Kod her açılışta değişir. On yanlış denemeden sonra kapı kapanır; sunucuyu yeniden başlatınca yeni kod verilir.

Güvenlik:
- Yalnızca yerel ağ adreslerinden (192.168.x.x, 10.x.x.x, 172.16-31.x.x) gelen isteklere cevap verilir; internetten erişilemez.
- Kod ve telefon adresi yalnızca bu bilgisayardaki sayfaya gösterilir, telefona gönderilmez.
- Windows Güvenlik Duvarı'nda "Tarassut (TCP 4173, ozel ag)" kuralı gerekir. Kural yalnızca "Özel" olarak işaretli ağlarda ve aynı alt ağdan gelen bağlantılarda geçerlidir. Ev Wi-Fi'si Windows'ta "Genel" görünüyorsa Ayarlar > Ağ ve İnternet > Wi-Fi > ağın özellikleri bölümünden "Özel ağ" seçilmelidir.
- **Ağ modunu kurum ağında, otelde veya kafede açma.** Kurumun izni olmadan bu yazılımı kurum ağına açma.

## Yöntem

| Adım | Kim yapar | Ne yapar |
|---|---|---|
| Topla | Ülke ajanları (kod) | 317 kaynağı sırayla okur, son 48 saati alır |
| Ön eleme | Kod | Askerî sözcük ve bölge ülkesi geçmeyen haberi eler |
| Ayıkla | Model | Tür, ülke, yer, silah ve konuşanı çıkarır; yabancı dildeki haberi Türkçeye çevirir |
| Denetle | Kod | Kaynakta olmayan ülke, deniz veya sayı içeren, ölümü atlayan ya da bozuk karakterli çeviriyi atar, özgün başlığı gösterir |
| Eşleştir | Kod + model | 36 saat içindeki benzer haberlerden aynı olayı anlatanları birleştirir |
| Puanla | Kod | Aşağıdaki formülü uygular |
| Günün özeti | Model + kod | 35 ve üstü puanlı olayları konu konu özetler; kaynakta olmayan sayı içeren özet yerine olayın başlığı gösterilir |
| Eğilim | Model + kod | Model, 45 ve üstü puanlı yeni olayın hangi senaryoyu güçlendirdiğini seçer; yüzdeyi formül hesaplar, haberlerin etkisi en fazla %30'dur |
| Senaryo | Claude (elle) veya model | Her konu için birbirini dışlayan 3-5 senaryo yazar |
| Karşıt görüş | Claude (elle) veya model | Her senaryonun en zayıf yanını arar; yerel akışta kendi olasılığını da verir |
| Senaryo denetimi | Kod | Var olmayan kanıtı siler; destekleyen ve zayıflatan kanıtı olmayan senaryoyu atar; yerel akışta iki olasılığın ortalamasını alır |

Türkçe haberler yeniden yazılmaz, kaynağın kendi başlığı kullanılır. Yalnızca "katil", "soykırımcı" gibi yüklü sıfatlar olay başlığından çıkarılır; özgün başlık haber listesinde aynen durur.

### Güven puanı

Kaynak ağırlıkları: A 0,60, B 0,45, C 0,30, D 0,15, E 0,05, F 0,10.

`puan = 100 × (1 − Π(1 − ağırlık))`, yalnızca bağımsız kaynaklar üzerinden. Aynı yayın grubu veya aynı ajansı alıntılayanlar tek kaynaktır. Sonra:

- resmî kurum yayını varsa +8
- haberlerin çoğu tek tarafın açıklamasına dayanıyorsa ×0,8, söylentiye dayanıyorsa ×0,6
- haberlerin çoğu bir tarafın açıklamasını aktarıyorsa puan en fazla 74 olur; kaynak sayısı ne kadar çok olursa olsun olay "Teyit edildi" sayılmaz
- yalnızca taraf olan tek ülkenin kaynakları varsa ×0,8
- kaynaklar çelişiyorsa −20 (şu an kapalı, aşağıya bak)
- en fazla 95

Ağırlıklar ve kaynak notları başlangıç varsayımıdır, ölçülmüş değildir. "Haberler" sayfasındaki Doğru / Yanlış düğmeleriyle verdiğin değerlendirmeler ileride bunları ayarlamak için saklanır.

## Ülke ajanları

Her komşu ülkenin kendi ajanı vardır. 14 ajan toplam 317 kaynağı (93 tanesi yerel) ve 56 gazeteci veya yorumcuyu izler. Kaynakların tam listesi, harf notları ve son okuma zamanı sitedeki "Ülke ajanları" ve "Kaynaklar" sayfalarındadır.

| Ajan | Tarama aralığı | Ulusal ve genel | Yerel | Gazeteci ve yorumcu | Yerel basının bölgeleri |
|---|---|---|---|---|---|
| Yunanistan | 30 dk | 16 | 23 | 6 | Gümülcine, Meriç, Dedeağaç, Batı Trakya, Sakız, Midilli, Rodos, Kumçiftliği, İskeçe, Limni, Sisam, İstanköy, İleryoz, Girit, Hanya, Selanik |
| Kıbrıs | 30 dk | 18 | 1 | 1 | Mağusa |
| Bulgaristan | 60 dk | 9 | 12 | 3 | Burgaz, Kırcaali, Varna, Şumnu, Svilengrad, Elhovo, Filibe |
| Romanya | 60 dk | 11 | 5 | 3 | Köstence, Tulça, Kalas |
| Suriye | 30 dk | 13 | 5 | 4 | Halep, Humus, Haseke, Dera |
| Lübnan | 60 dk | 12 | 2 | 3 | Güney Lübnan, Trablusşam |
| Irak | 30 dk | 22 | 6 | 5 | Erbil, Musul, Kerkük, Kerbela |
| İran | 30 dk | 23 | 9 | 8 | Batı Azerbaycan (Urmiye), Erdebil, Kirmanşah, Tebriz, Kürdistan (Senendec), Hürmüzgan (Bender Abbas), Bender Abbas, Huzistan (Ahvaz) |
| Ermenistan | 60 dk | 13 | 2 | 4 | Gümrü (Şirak) |
| Azerbaycan | 60 dk | 18 | 2 | 4 | Gence, Karabağ |
| Gürcistan | 60 dk | 6 | 3 | 2 | Samtshe-Cavaheti (Ahılkelek), Abhazya |
| Rusya | 30 dk | 13 | 10 | 5 | Kuzey Kafkasya, Çeçenistan, Krasnodar, Stavropol, Novorossiysk, Soçi, Rostov, Dağıstan, İnguşetya |
| Ukrayna | 30 dk | 16 | 13 | 8 | Odesa, Herson, Mıkolayiv, İzmail, Zaporijya, Kırım |
| Türkiye ve dünya | 30 dk | 34 | 0 | 0 | - |

Ajan her turda sırayla şunları yapar:

1. Kendi ülkesinin ulusal ve yerel basınını tarar, son 48 saatin yeni haberlerini alır.
2. Gazeteci ve yorumcuların herkese açık mesleki hesaplarını tarar.
3. En çok 40 haberi ve 15 paylaşımı yerel modele okutur. Okunmamış haber kalırsa beş dakika sonra yeniden sıraya girer.
4. Haberleri öteki ülkelerin haberleriyle eşleştirir ve puanlar.
5. O ülkeyi ve Türkiye'yi ilgilendiren en önemli üç haberden ülke raporunu yazar. Her cümle tek haberden yazılır ve yanında özgün haberin bağlantısı durur. Sayı, ülke veya ölüm bilgisi değişmişse o cümle kullanılmaz, sıradaki habere geçilir.
6. Yanıt vermeyen kaynağı bildirir. Art arda beş kez yanıt vermeyen kaynağa altı saatte bir bakılır.

- **Sıra:** Bilgisayarda tek model çalıştığı için ajanlar aynı anda değil, sırayla çalışır. Yoğun saatlerde tur, tablodaki aralıktan uzun sürebilir. "Güncelle" düğmesi bütün ajanları sıraya koyar.
- **Sıra:** Zamanı gelen ajanlar en çok dörderli gruplar hâlinde, birbiri ardına çalışır; böylece günlük özet ve senaryolar gecikmez. Okunmamış haberi kalan ajan beş dakika sonra yeniden sıraya girer.
- **Uyku:** Bilgisayar uyku moduna geçince ajanlar durur, uyanınca kaldıkları yerden sürer. Kesintisiz izleme için Ayarlar > Sistem > Güç bölümünde uyku süresini uzat.
- **Diller:** Türkçe ve İngilizcenin yanında Yunanca, Bulgarca, Rusça, Ukraynaca, Arapça, Farsça, Ermenice, Azerbaycan Türkçesi ve Rumence okunur. Yerel model haberi önce Türkçeye çevirir, sonra Türkçe metinden sınıflandırır.
- **Denetim:** Özgün başlıkta geçen ülke çeviride yoksa, sayı veya ölüm bilgisi değişmişse ya da kaynakta geçmeyen bir Türk şehri yazılmışsa çeviri atılır. Bu dillerde özgün başlığa dönülmez, haber kullanılmaz. Denemede görülen anlam hataları için ayrı kurallar vardır (ör. "Kıbrıs'ın güneyinde" ile "Güney Kıbrıs'ta"). Kod her anlam hatasını yakalayamaz; önemli bir haberi özgün sayfasından doğrula.
- **Menşe:** BBC Farsça, DW Romence, RFI România gibi yayınlar anlattıkları ülkenin ajanına bağlıdır, ama güven puanında kendi ülkelerinin yayını sayılır.
- **Notlar:** Harf notları ve sahiplik bilgilerinin çoğu başlangıç değerlendirmesidir, ölçülmüş değildir. Aynı sahibin yayınları tek kaynak sayılır; birbirini teyit etmiş olmaz.
- **Süzgeç:** Haberler sayfasındaki "Kaynağın ülkesi" süzgeci, seçilen ülkenin basınının yazdığı olayları gösterir.

### Gazeteciler ve yorumcular

- Kişiler `data/sosyal.json` dosyasındadır. Bluesky, YouTube ve kendi yazılarının akışı okunur. Listede muhabirlerin yanında analist ve akademisyenler de vardır; her birinin neyi yazdığı sayfada belirtilir.
- Her kişinin kimliği, dosyadaki `dogrulama` adresinden görülebilir. Kimliği doğrulanamayan, adını gizleyen veya birlik yeri paylaşan hesaplar alınmadı. Görevdeki askerler izlenmez.
- Paylaşımlar haber sayılmaz ve güven puanını değiştirmez. Konuyla ilgisiz paylaşımın metni saklanmaz.
- **X:** Gazetecilerin X hesapları taranmaz, yalnızca bağlantısı verilir. X, izinsiz otomatik okumayı yasaklar.

### Alınamayanlar

- **Otomatik okumayı reddedenler:** BTA, Agerpres, Armenpress, AZERTAC, INA, Kathimerini (Yunanca), El-Ahbar, L'Orient Today, İzvestiya, Suspilne ve başka birçok site 403 yanıtı verdi. Bu engel aşılmaya çalışılmaz.
- **Çalışan akışı bulunamayanlar:** Yunan ajansı AMNA, Türk Ajansı Kıbrıs, Lübnan ajansı NNA, Rudaw, Tesnim, Fars, Kırcaali Haber, Batumelebi (yalnızca Gürcüce).
- **Yerel basın boşlukları:** Nahçıvan, Sünik, Batum, İdlib, Rakka, Deyrizor, Lazkiye, Süveyda, Basra, Anbar, Süleymaniye ve Duhok için düzenli bir yerel akış bulunamadı. Bu yerler ulusal basından izlenir.
- **Gürcüce kapalı:** Denemede "yakma girişimi önlendi" haberi "yaktığını açıkladı" diye çevrildi. Gürcistan, İngilizce ve Rusça yayınlardan izlenir.

## Anlaşmalar ve senaryolar

`data/anlasmalar.json` içindeki anlaşma ve kriz kayıtları 21 Aralık 2026'da web kaynaklarından elle derlendi. Her kaydın kaynak bağlantısı var. Liste eksiksiz değildir ve kendiliğinden güncellenmez; yeni bir anlaşma olunca aynı biçimde eklenmelidir. Eski anlaşmaların çoğunda kaynak Vikipedi'dir, akademik kullanımda asıl metne bakılmalıdır.

`data/dosyalar.json` izlenen yedi konuyu, her konunun ülkelerini, anahtar sözcüklerini ve bağlı anlaşma kayıtlarını tutar.

Senaryolara yalnızca güven puanı 45 ve üstü haberler girer. "Yanlış" veya "Haberler farklı olaylar" dediğin olaylar kullanılmaz. Olasılıklar yargıdır, istatistik değildir; bu yüzden aralık olarak gösterilir. Senaryolar stratejik düzeyde kalır, hedef veya harekât planı içermez.

Ekrandaki ana sürümü Claude 21 Aralık 2026'da yazdı. **Senaryo metinleri kendiliğinden yenilenmez**, yalnızca yüzdeler yeni haberlerle sınırlı ölçüde değişir. Yeni sürüm `data/senaryo-claude.json` dosyasından `node senaryo.mjs ekle data/senaryo-claude.json` ile yüklenir. Eski senaryolar silinmez; ileride gerçekleşenle karşılaştırmak için saklanır.

Senaryo yazmada yalnızca qwen3:8b denendi. Beş konuda yetersiz kaldı: haberlerde olmayan siber saldırılardan söz etti, dayanaksız iddialar yazdı ve kendisiyle çelişti. Bu yüzden günlük üretimi kapalıdır. Bu denemeler sitede gösterilmez. Yeniden denemek için `node senaryo.mjs` çalıştırılır; her gün çalışması için sunucu `YEREL_SENARYO=1` ortam değişkeniyle açılır.

### Olasılıklar nasıl verildi?

- Beş senaryonun yüzdeleri toplamı her konuda 100'dür. Süre konuya göre 30, 60 veya 90 gündür.
- Önce bugünkü durumun ne kadar zamandır sürdüğüne ve benzer olayların ne sıklıkta yaşandığına bakıldı. Güncel kanıt bu başlangıcı yukarı veya aşağı çekti.
- Her senaryoda "Neden bu oran?" (`gerekce`) ve "Gerçekleşmesi için ne gerekir?" (`kosul`, en çok üç madde) alanları vardır.
- Yalnızca sayfası açılıp okunan kaynaklar kullanıldı. Yüzdeler yargıdır, ölçüm değildir; isabeti Tahmin karnesi gösterir.
- Senaryo sayfasında dört bölüm vardır: Değerlendirme, Türkiye ne yapmalı?, Hareket çizelgesi, Haritadaki yerler.

## Sosyal medya

"Sosyal medya" sayfası son üç günün herkese açık paylaşımlarını altı soruda toplar. Hesaplar, etiketler ve taraflar `data/sosyal.json` dosyasındadır.

| Soru | Nasıl yanıtlanır |
|---|---|
| Hangi konu olağandan çok konuşuluyor? | Mastodon'un verdiği günlük hesap sayısı önceki günlerin ortalamasıyla karşılaştırılır. En az 20 hesap ve ortalamanın 1,5 katı olunca uyarı çıkar |
| Taraflar aynı konuyu nasıl anlatıyor? | Kod, her sözü konuşana göre tarafına ayırır. Yerel model aynı olaya ait iki sözü seçer ve farkı yazar; sözler değiştirilmeden gösterilir. Bir tarafın sözü yoksa veya sözler farklı olaylardansa karşılaştırma yapılmaz |
| Resmî kurumlar ne dedi? | Kurumların kendi siteleri, YouTube ve Bluesky paylaşımları (anahtar varsa X de); model özetler, haberlerle eşleştirir |
| Hangi iddialar doğrulanmadı? | En az üç kez paylaşılmış, ama güven puanı 55 ve üstü bir haberle eşleşmeyen Mastodon iletileri |
| Uzmanlar ne yorum yaptı? | Düşünce kuruluşlarının paylaşımları. Haber sayılmaz |
| Gazeteciler ve yorumcular ne yazıyor? | Komşu ülkeleri yazan kişilerin herkese açık mesleki paylaşımları. Ülke ülke görmek için "Ülke ajanları" sayfasına bak |

- **Puana girmez.** Sosyal medya bilgisi haberlerin güven puanını ve senaryo yüzdelerini değiştirmez.
- **Kişi izlenmez.** Askerlerin kişisel hesapları aranmaz. Yalnızca kimliği doğrulanmış gazeteci ve yorumcuların mesleki hesapları okunur. Koordinat veren veya baskın ve birlik hareketini anlık bildiren iletiler kaydedilmez ya da elenir. Mastodon'da yazanın adı ve elenen iletilerin metni saklanmaz; öteki iletiler bir hafta sonra silinir.
- Hesaplar, YouTube'un veya Bluesky'nin doğrulama işaretine, kurumun kendi alan adına ya da hesabın açıklamasına bakılarak seçildi. X hesaplarının adı kurumun kendi sitesindeki bağlantıdan alındı. İran, Yunanistan, Suriye, Lübnan ve Ermenistan resmî sitelerinden veya devlet ajanslarından okunur. Husiler için emin olunan hesap bulunamadı.
- Telegram, Facebook, Instagram, TikTok ve VK taranmaz. [Telegram](https://telegram.org/tos) yapay zekâ kullanılmasa bile veri kazımayı yasaklar. "Telegram'daki resmî kanallar" bölümü, izin verilen [gönderi kutusunu](https://core.telegram.org/widgets/post) kullanır: Kullanıcının yapıştırdığı tek gönderi gösterilir, kaydedilmez ve yapay zekâya verilmez. Gönderi açılınca Telegram bu bilgisayarın IP adresini görür. [Meta](https://developers.facebook.com/terms/) verisinin millî güvenlik amacıyla işlenmesini yasaklar. TikTok araştırma izni ister. VK, Temmuz 2026'da [AB yaptırım listesine](https://eur-lex.europa.eu/eli/reg_impl/2026/1708/oj/eng) alındı; hesap açmak güvenlik riski taşıdığı için bağlanmadı.
- X, ücretli resmî arayüzden okunur ve anahtar konana kadar kapalıdır. Aşağıdaki "X'i açmak" bölümüne bak.
- YouTube'dan yalnızca kanalların RSS akışı okunur. YouTube'un genel koşulları otomatik erişimi kısıtlar ve RSS için açık bir hüküm bulunamadı; kurumsal kullanımdan önce bu konu netleştirilmelidir.
- "Haber kaynaklarımızda bulunamadı" sözü, iddianın yanlış olduğunu göstermez. Eşleştirme de gözden kaçırabilir.
- Mastodon kitlesi küçüktür, Türkiye'deki kamuoyunu göstermez.
- Kapatmak için sunucu `SOSYAL=0` ortam değişkeniyle açılır.

### X'i açmak

1. [X geliştirici sayfasında](https://console.x.com) hesap aç, kullanım amacını olduğu gibi yaz ve kredi yükle.
2. Bir uygulama oluştur ve "Bearer Token" anahtarını kopyala.
3. Bu klasörde `x-anahtar.txt` adında bir dosya oluştur, içine yalnızca anahtarı yapıştır ve kaydet. Anahtarı kimseyle paylaşma, sohbete yazma.
4. "Güncelle" düğmesine bas. Sunucuyu yeniden başlatmak gerekmez.

- **Ücret:** Okunan her ileti [0,005 dolar](https://docs.x.com/x-api/getting-started/pricing). Program günde en çok 100 ileti okur; bu, günde en çok 0,50 dolar eder. Hesapların numarası bir kez sorulur ve yaklaşık 0,17 dolar tutar. X'in panelinden de harcama sınırı koy.
- **Kapsam:** Yalnızca 17 kurum hesabı okunur, her birine altı saatte bir bakılır. Kelime araması ve kişi hesabı yoktur; X'in [kullanım sınırları](https://docs.x.com/developer-terms/restricted-use-cases) gözetimi, kullanıcı izlemeyi ve hassas olayların takibini yasaklar. Kurumda kullanmadan önce X'ten yazılı onay alınmalıdır.
- X iletileri üç gün sonra silinir.
- Kapatmak için `x-anahtar.txt` dosyasını sil.

## Siber

"Siber" sayfası haberleri, ihtimalleri, senaryoları, Türkiye'nin seçeneklerini, saldıran grupları, kullanılan açıkları ve resmî uyarıları ayrı başlıklarda gösterir.

- **Haberler:** 15 kaynağın RSS akışı okunur (CERT-EU, CISA, NCSC, CERT-UA, güvenlik şirketleri ve siber basın). Yerel model haberi sınıflandırır ve Türkçe özetler. Kod, kaynakta olmayan sayı veya ülke içeren özeti atar.
- **İhtimaller ve senaryolar:** `data/siber.json` dosyasındadır, Claude 21 Aralık 2026'da yazdı. Yüzdeler yargıdır ve haberlerle değişmez. Metinler kendiliğinden yenilenmez.
- **Kullanılan açıklar:** ABD Siber Güvenlik Ajansının [listesinden](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) gelir, [Siber Güvenlik Başkanlığının](https://siberguvenlik.gov.tr/guvenlik-bildirimleri) duyurularıyla açık numarasına göre eşleştirilir. Yalnızca başkanlığın son 80 bildirimine bakılır; "Eşleşen duyuru bulunamadı" sözü duyuru olmadığını kanıtlamaz.
- **Yalnızca savunma:** Hiçbir sistem taranmaz, hiçbir açık denenmez, saldırı yöntemi anlatılmaz.
- BleepingComputer, SecurityWeek ve SOCRadar otomatik okumayı reddettiği için listede yok.

## Komşu siyaseti

"Komşu siyaseti" sayfası 14 yönetimin (13 ülke ajanı; Kıbrıs'ta KKTC ve GKRY ayrı) iç ve dış siyasetini, Türkiye ile ilişkisini, seçim takvimini ve olası seçim sonuçlarını gösterir.

- Değerlendirmeler, kanıtlar, takvim ve yüzdeler `data/siyaset.json` dosyasındadır. Claude 22 Aralık 2026'da açık kaynaklardan yazdı; kendiliğinden güncellenmez. Yüzdeler yargıdır, resmî görüş değildir.
- Haberler kendiliğinden yenilenir. Her ülke ajanı kendi turunda en çok 10 siyaset haberi seçer; önce seçim, hükûmet ve Türkiye ile ilgili olanları, birden çok kaynağın yazdıklarını alır. Uzak ülkelerin seçimleri, spor, kutlama ve taziye haberleri alınmaz.
- Çeviriyi yerel model yapar, ikinci bir soruyla kendi çevirisini özgün metinle karşılaştırır. Önemli kişilerin adı ayrıca sabit kuralla denetlenir. İki kez kalan haber sayfaya konmaz. Yine de yanlış çeviri kalabilir; önemli haberde özgün kaynağı aç.
- Türkçe haberlerde kaynağın kendi başlığı kullanılır.
- Siyaset haberleri güven puanına ve yüzdelere girmez.
- Her ülkenin tahmini Tahmin karnesine kendi süresiyle kaydedilir; süre dolunca sonucu sen işaretlersin.

## Mavi Vatan

"Mavi Vatan" sayfası, Türkiye'nin deniz yetki alanlarıyla ilgili her şeyi ayrı başlıklarda toplar: son durum, Mavi Vatan nedir, dokuz anlaşmazlık başlığı, haberler, ihtimaller, Türkiye ne yapmalı, önümüzdeki tarihler ve kaynaklar.

- Eski "Ege, Doğu Akdeniz ve Libya" konusu "Mavi Vatan: Ege, Doğu Akdeniz ve Libya" adıyla yeniden yazıldı. Senaryolar, seçenekler ve harita bu konudan gelir; ayrı bir kopya yoktur.
- Başlıklar `data/mavivatan.json` dosyasındadır, Claude 21 Aralık 2026'da açık kaynaklardan derledi; kendiliğinden güncellenmez. Yeni kayıtlar (A40, K11-K14) `data/anlasmalar.json` dosyasındadır.
- Haberler, son yedi günün güven puanı 35 ve üstü olaylarından konunun ülke ve sözcük listesiyle seçilir. Türü belirsiz haber yalnızca denizle ilgili bir söz geçiyorsa alınır.
- Haritada deniz yetki alanı sınırı çizilmez; ilan edilen hatların resmî koordinatları doğrulanmadı.
- Yunan ve Türk sitelerinin bir kısmı otomatik okumayı reddettiği için yalnızca açılabilen sayfalar kaynak alındı. Ege'deki hava sahası ihlallerinin sayıları doğrulanamadığı için kullanılmadı.

## Tahmin karnesi

"Tahmin karnesi" sayfası, sistemin verdiği tahminlerin ne kadar isabetli olduğunu ölçer.

- Claude'un yazdığı yedi konu ve beş siber konu, yayımlandığı anda `tahmin` tablosuna kaydedilir. Yerel modelin denemeleri karneye girmez.
- Süre dolunca sayfa, hangi senaryonun gerçekleştiğini sorar. Bunu yapay zekâ değil sen işaretlersin; "Hiçbiri" de seçilebilir.
- Puan Brier yöntemiyle hesaplanır: 0 kusursuz, 2 tamamen yanlış. Her senaryoya eşit olasılık veren tahminin puanı karşılaştırma için gösterilir.
- İlk yüzde ve haberlerle güncellenen son yüzde ayrı puanlanır. Böylece haberlerle düzeltmenin işe yarayıp yaramadığı görülür.
- Aynı gün düzeltilen tahmin eskisinin yerine geçer. Daha sonraki bir gün yenisi yazılırsa eskisi de karnede kalır.
- İlk süreler 20 Ocak 2027'de dolar. Anlamlı bir sonuç için en az 20 işaretli tahmin gerekir.

## Dünden bu yana ne değişti?

Arz sayfasında haritanın altındaki bölüm, son 24 saatte yeni olanları sayfalara göre sıralar:

- Senaryo yüzdelerinde 3 puan ve üstü değişim, en olası gidişatın değişmesi ve yeniden yazılan tahminler
- Güven puanı 60 ve üstü yeni olaylar ve Mavi Vatan ile ilgili yeni olaylar
- Komşu ülkelerden okunan yeni siyaset haberleri ve önümüzdeki yedi günün siyasi tarihleri
- Yeni siber saldırı ve casusluk haberleri, Türkiye'nin yeni siber uyarıları, saldırılarda kullanılan yeni açıklar
- Yeni BM açıklamaları, yaptırımlar, silah satışı bildirimleri, deniz uyarıları ve Resmî Gazete başlıkları
- Brent petrolde bir günde yüzde 3 ve üstü değişim
- UCDP'nin yeni aylık çatışma verisi
- Süresi dolup işaretlenmeyi bekleyen tahminler

Yüzdelerin dünkü hâli, o zamana kadar gelen haber kararlarıyla yeniden hesaplanır. Bir kaydın yeni olup olmadığı, uygulamanın onu ilk gördüğü zamana göre belirlenir.

## Resmî kayıtlar

| Başlık | Kaynak | Nasıl seçilir |
|---|---|---|
| Birleşmiş Milletler ve Atom Enerjisi Ajansı | BM, BM Haber Merkezi, UAEA | Bölge ülkesi geçen açıklamalar, model özetler |
| Yaptırımlar | ABD Hazine Bakanlığı (OFAC), AB Konseyi | OFAC başlıkları sözlükle çevrilir, AB kararlarını model özetler |
| ABD'nin silah satışı bildirimleri | Federal Register | Son 180 gün; alıcı, ürün ve tutar bildirimin metninden kodla alınır |
| Deniz güvenliği uyarıları | MARAD | Geçerli uyarılar, sözlükle çevrilir |
| Petrol fiyatı | [EIA](https://www.eia.gov/dnav/pet/hist/RBRTED.htm) | Brent, birkaç gün gecikmeli |
| Çatışma verileri | [UCDP](https://ucdp.uu.se/downloads/) | Bölgedeki 26 ülke; ülke ve ay toplamı, anahtar gerekmez |
| Resmî Gazete | resmigazete.gov.tr | Son 21 günün başlıkları, sözcük süzgeciyle |
| TBMM | tbmm.gov.tr | Otomatik akış yok, yalnızca bağlantı verilir |

- BM, UAEA, AB Konseyi ve basın sitelerinin kullanım koşulları otomatik olarak okunamadı. Kurumsal kullanımdan önce bu koşullar kontrol edilmelidir.
- Siber ve Resmî kayıtlar sayfalarının veri toplamasını kapatmak için sunucu `KAYIT=0` ortam değişkeniyle açılır.

### Çatışma verileri (UCDP)

Uppsala Üniversitesinin çatışma veri programı, silahlı çatışmalarda ölenleri olay olay sayar. Uygulama, indirme sayfasına 12 saatte bir bakar ve yalnızca yeni çıkan dosyayı indirir. Üç aylık toplu sürüm çıkınca aylık sürümlerin yerine geçer.

- Olay başına ülke, il, ay, taraflar ve can kaybı tahmini saklanır. Koordinat ve haber metni saklanmaz; ekranda yalnızca ülke ve ay toplamı gösterilir.
- Aylık veri ön sürümdür. "Netleşmiş" kayıtta taraflar, yer ve kaynak bellidir; "denetlenen" kayıtta en az biri belirsizdir ve kayıt sonradan değişebilir.
- Birkaç aya yayılan olay, bittiği aya yazılır. Aynı olay iki dosyada varsa bir kez sayılır.
- UCDP, Gazze ve Batı Şeria'yı İsrail ile aynı ülkede sayar. Yemen'de başkenti elinde tutan Husileri hükûmet sayar; ekranda taraf adları anlaşılır biçimde yazılır.
- Sayılar güven puanına ve senaryo yüzdelerine girmez.
- Yıllık toplamlar (1989-2025) `data/ucdp-yillik.json` dosyasındadır ve kendiliğinden güncellenmez. Yeni yıllık sürüm çıkınca indirme sayfasından "Country-Year" CSV dosyasını al ve `node arac/ucdp-yillik.mjs <dosya>` komutunu çalıştır.
- Lisans CC BY 4.0. Sürüm numarası ve kaynak gösterimi sayfada yazılıdır.

### CISA kayıtları

CISA'nın sitesi otomatik okumayı reddediyor. Saldırılarda kullanılan açıklar ve güvenlik uyarıları bu yüzden kurumun GitHub'daki resmî depolarından okunur: [kev-data](https://github.com/cisagov/kev-data) ve [CSAF](https://github.com/cisagov/CSAF).

### UCDP ve ReliefWeb başvurusu

İkisi de ücretsizdir. Başvuruyu kendin yapmalısın; görev veya birlik bilgisi yazma.

- **UCDP (isteğe bağlı):** Veri artık dosyalardan alındığı için anahtar gerekmez. Arayüzü de kullanmak istersen mertcan.yilmaz@pcr.uu.se adresine "UCDP API Access Request" konulu e-posta gönder. Ad, kurum, görev ve projenin amacını yaz. Yanıt süresi 3-5 iş günüdür. Sayfada 14 Aralık 2026 tarihli bir bakım notu var; arayüz geçici olarak kapalı olabilir. Ayrıntı: [UCDP API sayfası](https://ucdp.uu.se/apidocs/). Veri dosyaları [başvurusuz da indirilebilir](https://ucdp.uu.se/downloads/).
- **ReliefWeb:** [API sayfasındaki](https://apidoc.reliefweb.int/) kısa formu doldurup "appname" onayı iste. Onay e-postayla gelir.
- Gelen anahtarı sohbete yazma.

## Harita

Harita internet gerektirmez. "Haberler" sayfasında haberlerin yerini, "Senaryolar" sayfasında seçilen senaryoda önem kazanan 52 noktayı gösterir. Noktalar `data/konumlar.json` dosyasındadır ve 21 Aralık 2026'da elle derlendi; kendiliğinden güncellenmez.

| İşaret | Anlamı | Sayı |
|---|---|---|
| Kaynakla biliniyor | Açık kaynak, sistemin veya birliğin orada olduğunu yazıyor | 25 |
| Bildirildi, doğrulanmadı | Tek kaynak veya tek tarafın iddiası | 7 |
| Olası yer (değerlendirme) | Gözlem değil. Claude'un senaryodan ve bağlı kayıtlardan çıkardığı sonuç | 20 |

- Koordinatlar bilerek kabadır (en ince adım 0,05 derece, yaklaşık 5 km). Mevzi, menzil veya hedef bilgisi içermez. Test, daha ayrıntılı koordinatı reddeder.
- Yeri açıklanmamış Türk birlik ve sistemleri haritaya konmaz; yalnızca resmen veya basında açıklanan geniş bölgeler gösterilir.
- Mart 2026'daki konuşlanmaların (Kerpe, Baf, KKTC, Malatya) bugün sürdüğü doğrulanamadı.
- `"ozetten": true` olan noktalarda en az bir kaynağın tam metni açılamadı, arama özetine dayanıldı.
- Haberin yeri, modelin yazdığı yer adından bulunur. Ad kaynak metinde geçmiyorsa haber haritaya konmaz. Yer adı listesi `data/yerler.json` dosyasındadır.
- Sınırlar Natural Earth'ün Türkiye görünümünden alındı (kamu malı). Altlığı yeniden üretmek için: `node arac/altlik-hazirla.mjs ne_10m_admin_0_countries_tur.geojson`

### Hareket şeması

"Senaryolar" sayfasında Claude'un yazdığı 35 senaryonun her biri, haritada üç aşamalı bir hareket şemasıyla canlandırılır. Senaryo seçilince aşamalar sırayla oynar; aşama düğmesine basınca oynatma durur ve o aşama gösterilir. "Baştan oynat" yeniden başlatır.

| İşaret | Anlamı |
|---|---|
| Mavi dikdörtgen ve ok | Türkiye'nin olası karşılığı |
| Kırmızı baklava ve ok | Karşı tarafın olası hareketi |
| Sarı daire | Gerilimin yoğunlaştığı risk alanı |
| Kesikli ince ok | Diplomatik temas veya ulaşım ve tedarik |

- Haritada yalnızca kısa kodlar (M1, K1, R1) yazar; ne olduğu altındaki "Hareket çizelgesi"nde açıklanır.
- Şemalar değerlendirmedir, gözlem değildir. Oklar yön ve niyeti gösterir; birlik büyüklüğü, zaman veya hedef bilgisi içermez.
- Türkiye için yalnızca açık kaynaklarda adı geçen yerler ve savunma, gözetleme, tahliye, refakat, diplomasi gibi duruş değişiklikleri kullanılır.
- Şemalar `data/hareket.json` dosyasındadır, Claude 22 Aralık 2026'da yazdı; kendiliğinden güncellenmez. Yerel modelin yazdığı senaryolarda şema gösterilmez.

## Sınav

`node sinav/sinav.mjs 1`, `node sinav/sinav.mjs 2`, `node sinav/yon.mjs ayar`, `node sinav/yon.mjs kontrol`. Modeli `MODEL` ortam değişkeni seçer.

Etiketleri Claude, modeller çalışmadan önce verdi. Senin de gözden geçirmen gerekir. Belirsiz haberler puana katılmadı.

| Ölçüm (21 Aralık 2026) | qwen3:8b (eski) | qwen3.5:9b | gemma4:e4b-it-qat (kullanılan) |
|---|---|---|---|
| Askerî haberi ayırma (iki küme) | 73/76 | 70/76 | 69/76 |
| Haber türü | 52/60 | 48/55 | 53/61 |
| Aynı olayı eşleştirme | 23/27 | 19/27 | 21/27 |
| Kusursuz çeviri (35 haber) | 17 | 24 | 27 |
| Anlamı bozan çeviri (35 haber) | 9 | 7 | 3 |
| Hangi senaryoyu güçlendiriyor, ayar kümesi | 22/32 | 26/32 | 29/32 |
| Aynı ölçüm, kontrol kümesi | 17/29 | sınanmadı | 25/29 |
| Haber başına süre | 2,9 sn | 3,2 sn | 2,1 sn |

- Çevirileri Claude, hangi modelin yazdığını görmeden puanladı.
- Eğilim ölçümünde model her habere "durum" deseydi ayar kümesinde 17/32, kontrol kümesinde 16/29 alırdı.
- gemma4 hiçbir askerî haberi kaçırmadı, ama 7 askerî olmayan haberi (çoğu Lübnan'daki gösteriler) askerî saydı.
- Talimatlar qwen3:8b'nin iki sınav kümesindeki hatalarına bakılarak ayarlanmıştı. Bu yüzden ilk üç satır onun lehinedir.

## Bilinen sınırlar

- İngilizce haberlerin makine çevirisi hatalı olabilir. Önemli bir olayda mutlaka özgün habere bak.
- Kaynaklar arası çelişki denetimi kapalıdır. qwen3:8b ilk gerçek veride işaretlediği olaylarda yanıldı (sayı farkını veya çeviri hatasını çelişki saydı); gemma4 bu işte sınanmadı. Çelişkiyi haber listesinden kendin görmelisin.
- Tek başlıkta iki olay anlatan haber yanlış birleşebilir ve haritada yanlış yere düşebilir. Örnek: Cizan ve Hürmüz'ü birlikte anlatan bir haber "Hürmüz limanı" diye çevrildi.
- Olayların yarısından fazlasında belirli bir yer adı yoktur, bunlar yalnızca listede görünür.
- Yalnızca başlık ve RSS özeti okunur, haberin tamamı okunmaz.
- Türkiye, Kafkasya ve Doğu Akdeniz konularında 48 saatlik akışta az haber bulunur; bu konularda senaryolar daha çok anlaşma kayıtlarına dayanır.
- Aynı gün benzer iki olay (ör. Hürmüz'de iki ayrı tanker patlaması) birleşebilir. "Haberler farklı olaylar" düğmesi bunu işaretler ama ayırmaz.
- Guardian, Times of Israel, ISW ve Armenpress otomatik okumayı reddettiği için listede yok. MSB sitesine de bağlanılamadı.
- Puan, olayın kesin doğruluğunu değil eldeki açık kaynak kanıtının gücünü gösterir.

## Dosyalar

- `data/kaynaklar.json`: kaynak listesi ve notlar
- `data/haberler.db`: toplanan haberler ve değerlendirmelerin
- `data/anlasmalar.json`, `data/dosyalar.json`, `data/senaryo-claude.json`: anlaşmalar, konular, Claude senaryoları
- `data/konumlar.json`, `data/yerler.json`, `public/altlik.json`: harita noktaları, yer adları, ülke sınırları
- `senaryo.mjs`: senaryo akışı (`node senaryo.mjs kanit` her konunun kanıtlarını listeler)
- `data/sosyal.json`, `sosyal.mjs`: izlenen sosyal medya hesapları ve akışı
- `data/siber.json`, `kayit.mjs`: siber senaryolar, siber haberler ve resmî kayıtlar
- `data/siyaset.json`, `siyaset.mjs`: komşu siyaseti değerlendirmeleri ve siyaset haberlerini okuyan bölüm
- `data/mavivatan.json`: Mavi Vatan sayfasının başlıkları ve tarihleri
- `data/hareket.json`: senaryo haritasındaki mavi ve kırmızı hareket şemaları
- `ajan.mjs`, `data/ajanlar.json`: ülke ajanları, baktıkları ülkeler ve tarama aralıkları
- `lib/karne.mjs`: tahmin karnesi ve puan hesabı
- `lib/puan.mjs`: puan formülü
- `lib/model.mjs`: modele verilen talimatlar
- `test/`: `node --test` ile çalışan testler

## Arz sayfası ve Türkiye'nin seçenekleri

- Arz sayfası açılış sayfasıdır. "Yazdır veya PDF kaydet" düğmesi A4 düzeninde yazdırır.
- Seçenekler `data/secenekler.json` dosyasındadır. Açık kaynaktan yapılmış değerlendirmedir, resmî görüş değildir. Değişiklikten sonra uygulamayı yeniden başlat.
