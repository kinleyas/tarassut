# Tarassut

Türkiye ve çevresindeki askerî, diplomatik ve siyasi gelişmeleri açık kaynaklardan toplayan, güvenilirliğini puanlayan ve olası gidişatları gösteren yerel web uygulaması. Yapay zekâ kendi bilgisayarında çalışır.

![Arz sayfası](gorseller/1-arz.png)

## Kurulum (Windows)

1. [Node.js](https://nodejs.org/) 24 veya üstünü kur (26 ile denendi).
2. [Ollama](https://ollama.com/download) kur, sonra modeli indir (birkaç GB):
   ```
   ollama pull gemma4:e4b-it-qat
   ```
3. Bu depoyu indir ve `baslat.cmd` dosyasına çift tıkla. Sayfa http://localhost:4173 adresinde açılır.

İlk açılışta haber yoktur; "Güncelle" düğmesine bas. İlk tur uzun sürebilir. Ollama olmadan da haberler toplanır, ancak çevrilip özetlenmez.

Ayrıntılı anlatım: [BENIOKU.md](BENIOKU.md). Resimli kullanım kılavuzu: [Tarassut-nasil-kullanilir.pdf](Tarassut-nasil-kullanilir.pdf).

## Bilmen gerekenler

- Yalnızca açık kaynak kullanılır. Birlik, personel, gemi veya sevkiyat takibi yapılmaz.
- Senaryolar, yüzdeler ve öneriler değerlendirmedir; resmî görüş değildir.
- Çeviriler hata içerebilir. Önemli bir haberde özgün kaynağı aç.
- Anahtar dosyalarını (`x-anahtar.txt`) bu depoya ekleme.
