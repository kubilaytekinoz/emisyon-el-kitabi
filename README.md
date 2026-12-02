# EgeTest Kalite ve Eğitim Portalı

(Teknik ad: LABCORE — servis, klasör ve veritabanı adları değişmedi.)

Köprü ile **aynı alan adı altında ama tamamen ayrı uygulama**: LABCORE, `https://SUNUCU/rehber/` yolunda çalışır. Eski `https://SUNUCU/kopru` adresi korunur. Kullanıcı adı ve şifreyle giriş vardır; hesapları yalnızca admin oluşturur.

## Ayrı servis ve SQLite veritabanları

| | Köprü | LABCORE |
| --- | --- | --- |
| Uygulama klasörü | `/opt/kopru` | `/opt/emisyon-el-kitabi` |
| systemd servisi | `kopru.service` | `labcore.service` |
| Linux kullanıcısı | `kopru` | `labcore` |
| SQLite | `/opt/kopru/veritabani.db` | `/var/lib/labcore/labcore.sqlite` |
| Web yolu | `/kopru` | `/rehber/` |

LABCORE Node servisi sadece localhost `127.0.0.1:4100` dinler. Ortak Nginx HTTPS sunucusuna **mevcut /kopru kuralına dokunmadan** yeni /rehber yönlendirmesi eklenir. LABCORE systemd servisi `InaccessiblePaths=/opt/kopru` ile Köprü dosyalarından izole edilir.

## Hazır özellikler

- React + Express + SQLite WAL, PostgreSQL yok.
- Admin/personel kullanıcı adı ve şifre, bcrypt şifre özeti, httpOnly oturum çerezi, sunucu rol kontrolü.
- Admin: kullanıcı oluşturma, şifre değiştirme, hesap açma/kapatma, yöntem düzenleme.
- 15 yöntem taslağı ve beş aşamalı kontrol listeleri.
- Saha oturumu: tesis, numune noktası, notlar, kontroller, tamamlanma; metot sürümünü sabitleme.
- Temel audit kayıtları, yöntem sürüm çakışması kontrolü, mobil panel.
- SQLite güvenli çevrimiçi yedekleme.

## Eğitim ve sınav modülü

Şirket içi online eğitim platformu LABCORE'a entegredir; aynı kullanıcı adı/şifre ile girilir.

| Rol | Yapabilecekleri |
| --- | --- |
| **Personel** | "Eğitimlerim": atanan eğitimleri izler/okur, tamamlar, eğitim sonu sınavına girer, kendi sonuçlarını görür. |
| **Kalite sorumlusu** (`quality`) | Eğitim oluşturur (metin, video, PDF slayt, görsel slayt, ek dosya), sınav hazırlar, personele son tarihli atar, eğitim arar, personel bazında rapor ve sınav cevaplarını görür, CSV (Excel) indirir. Kullanıcı hesabı açamaz. |
| **Yönetici** (`admin`) | Kalite yetkilerine ek olarak kullanıcı oluşturur, şifre/rol/sicil/departman yönetir. |

- **İçerik türleri:** metin (`# başlık`, `- madde`), MP4/WebM video, PDF, **Word (DOCX/DOC/ODT/RTF), PowerPoint (PPTX/PPT/ODP), Excel (XLSX/XLS/ODS)**, PNG/JPG slayt görselleri (oklarla gezilen slayt gösterisi), MP3.
- **Office belgeleri sayfada açılır, indirme gerekmez.** Sunucuda LibreOffice kuruluysa belge yüklenirken birebir görünümle PDF'e çevrilir. Kurulu değilse Word (.docx) dosyaları metin, tablo ve resimleriyle gösterilir; PowerPoint/Excel ise indirme olarak kalır. Orijinal dosya her durumda "İndir" ile alınabilir.
- PDF ve dönüştürülmüş belgeler tarayıcı eklentisi yerine sayfa içinde (pdf.js) çizilir; Android ve iPhone dahil her cihazda tüm sayfalar görünür.
- **Takip:** görüntüleme sayısı, sekme açıkken geçirilen süre, ilk/son erişim, tamamlama tarihi. Video içeren eğitim ancak videolar (ileri sarılmadan) %90 izlendiğinde tamamlanabilir.
- **Sınav:** çoktan seçmeli ve doğru/yanlış sorular, geçme notu, süre sınırı (süre dolunca otomatik gönderim), deneme hakkı, soru/şık karıştırma, "önce eğitimi tamamla" kuralı. Doğru cevaplar personele gönderilmez; puanlama sunucuda yapılır. Cevaplar ara kaydedilir, bağlantı koparsa kaybolmaz. Sınav sorusu değişse de geçmiş denemeler o anki sorularla saklanır.
- **Birimler:** Laboratuvar, Raporlama, Analiz, Numune Alımı – Emisyon, Numune Alımı – Su, İSG varsayılan gelir; kalite/yönetici ekler, adını değiştirir, siler. Bir personel birden fazla birimde olabilir. Eğitim birime, birkaç birime veya "Herkes"e atanabilir; bu atama kalıcı kuraldır ve birime sonradan katılan personele de otomatik uygulanır. Kural kaldırılırsa yapılmış atamalar ve kayıtlar korunur. Birimler sayfasında birim veya personel adıyla arama, birim bazında tamamlanma takibi vardır. Eski "departman" değerleri ilk açılışta birime dönüştürülür.
- **Tekrar eğitim:** Kalite, personelde yanlış uygulama görürse eğitimi gerekçeyle yeniden atar (katılım tablosundan, personel kartından veya ana sayfadaki "Dikkat gerektirenler" listesinden). Önceki tamamlama ve sınav sonucu silinmez, personelin geçmişine yazılır; personel eğitimi baştan alır, sınava yeniden girer, deneme hakkı sıfırlanır.
- **Metodu zorunlu kılma:** Metot kütüphanesinde "Personele zorunlu kıl" ile seçili personele metot kartı okutulur ve onaylatılır. Metoda bağlı eğitim yoksa otomatik oluşturulur; bu eğitime dosya ve sınav da eklenebilir. Kalite sorumlusu metot ekleyip düzenleyebilir.
- **Ana sayfa:** Kalite için tamamlanma oranı, gecikenler, sınav başarısı, departman bazında durum, aksiyon listesi ve son hareketler; çalışan için sıradaki eğitimler, son tarihler, tekrar eğitim bildirimi ve sınav sonuçları.
- **Raporlar:** personel listesi (atanan/tamamlanan/geciken, ortalama puan, toplam süre), personel eğitim kartı (yazdır/PDF), eğitim bazında katılım, tüm verinin CSV dışa aktarımı. Tüm işlemler audit kaydına yazılır.
- **Dosyalar** web kökü dışında `UPLOAD_DIR` (varsayılan `/var/lib/labcore/uploads`) altında tutulur ve yalnızca oturum açmış, eğitimi görme yetkisi olan kullanıcıya sunulur. Büyük video yüklemesi için Nginx örneğindeki yükleme `location` bloğu eklenmelidir. `npm run backup` eğitim dosyalarını da yedekler.
- Eski kurulumlarda kullanıcı tablosu ilk açılışta otomatik olarak `quality` rolü ve sicil/departman alanlarıyla güncellenir (veriler korunur). Yine de güncelleme öncesi yedek alın.

## Kurulum

**[Mevcut Köprü sunucusuna /rehber kurulumu](docs/LINUX_KURULUM.md)**

**[Ayrı systemd servisi](deploy/labcore.service.example)**

**[Mevcut Nginx server bloğuna eklenen /rehber yönlendirmesi](deploy/nginx-labcore.conf.example)**

**Köprü uygulaması, servisi veya veritabanı değiştirilmez.** Yalnızca ortak Nginx yönlendirmesine /rehber kuralı eklenir; mevcut konfigürasyon önceden incelenip yedeklenmelidir. Uygulama henüz Linux'a kurulmuş değildir.

## Yerel geliştirme

Node.js 20+ gereklidir.

1. `npm install`
2. `.env.example` içeriğini `.env` dosyasına kopyala, ilk `ADMIN_USERNAME` ve en az 10 karakterli `ADMIN_PASSWORD` ayarla.
3. `npm run dev`
4. `http://localhost:5173/rehber/` adresinden gir.

Üretim için `APP_ORIGIN` yalnızca HTTPS + host olarak ayarlanmalıdır; /rehber içermez.

## Komutlar

- `npm run dev`: Vite frontend + API
- `npm run build`: /rehber/ kök URL'li React dağıtımı
- `npm start`: ayrı LABCORE servisi
- `npm test`: API, SQLite, eğitim/sınav iş akışı testleri
- `npm run backup`: SQLite çevrimiçi yedek
- `npm run demo:build`: sunucusuz, örnek verili tek dosyalık arayüz demosu (`dist-demo/labcore-demo.html`); rol değiştirerek çalışan, kalite ve yönetici ekranları gezilebilir

## Teknik sınırlar

Public GitHub repo yalnız kaynak kodunu barındırır; şifreler, kullanıcılar ve saha kayıtları repoya yüklenmez. **Metot kartları eğitim taslağıdır:** güncel laboratuvar SOP'si veya standardın yerine geçmez.

Canlıya çıkmadan önce HTTPS, Nginx /kopru /rehber davranışı, yedekleme, yetki kontrolü ve saha metotları doğrulanmalıdır.
