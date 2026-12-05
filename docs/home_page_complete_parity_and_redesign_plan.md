# TOURSALES Ana Səhifə (http://localhost:5173/) Dərin Analiz, Paritet və Yenidənqurma Planı

**Tarix:** 10 Oktyabr 2026  
**Hədəf URL:** `http://localhost:5173/` (`HomePage.tsx`, `HomePage.css`, əlaqəli komponentlər və backend servisləri)  
**Status:** Analiz Tamamlandı — İcra Mərhələlərinə Hazır  

---

## 1. Şəkildə Aşkar Olunan Dizayn, Yerləşmə və Vizual Problemlər (Sətirbəsətir Təhlil)

İstifadəçinin təqdim etdiyi skrinşot əsasında aşkar edilən bütün qüsurlar:

### 1.1. Reklam Başlığı və Mətn Keyfiyyəti (Hero Banner)
- **Problem:** Ekranda nəhəng 54px ölçüdə `wsrvnlkwrnv • AzTour Travel & Tourism MMC` və alt başlıqda `wsrvnlkwrnv — Xüsusi partnyor təklifi` yazılır.
- **Səbəb:** [`HomePage.tsx:L107-L115`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L107-L115) daxilində vendor tərəfindən test üçün daxil edilmiş mənasız `ad.title` heç bir təmizlənmə, yoxlama və ya tur adı ilə əvəzlənmə olmadan birbaşa ekrana verilir.
- **Mətn Kontrastı Zəifliyi:** [`HomePage.css:L58`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.css#L58) qradiyenti `linear-gradient(90deg, rgba(15,23,42,0.9) 0%, rgba(15,23,42,0.4) 60%, transparent 100%)` sağa doğru tam şəffaf olur. Ağ rəngli otel binasının fasadı fonunda ağ başlıq mətni kontrastını itirir və oxunması çətinləşir.
- **Hərəkətə Çağırış (CTA) Düyməsinin Yoxluğu:** Slaydda heç bir düymə ("Turu İncələ →", "Rezervasiya Et") yoxdur; istifadəçi yalnız təsadüfən fon şəklinə klikləyərək turun səhifəsinə keçə bilər.

### 1.2. Üst-üstə Düşən Elementlər və Qırılmalar (Overlap Bug)
- **Problem:** Axtarış panelinin sol yuxarı küncündə qəribə bənövşəyi dairəvi kontur görünür.
- **Səbəb:** [`HomePage.tsx:L362-L375`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L362-L375) daxilində `<div className="web-hero-ai-bar">` çağırılır, lakin [`HomePage.css`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.css) daxilində bu sinif üçün **HEÇ BİR CSS QAYDASI YOXDUR (0 sətir)**! Nəticədə bu blok təmiz formatlanmadan slayderlə axtarış paneli arasına düşür və mütləq yerləşən (`position: absolute; bottom: -45px`) axtarış qutusu ilə toqquşaraq arxadan çıxır.
- **Slayder Nöqtələrinin Toqquşması:** [`HomePage.css:L141-L149`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.css#L141-L149) daxilində `.web-slider-dots` `bottom: 75px; left: 50%;` mövqeyindədir. Şəkildə göründüyü kimi 3 nöqtə birbaşa axtarış panelinin `İSTİQAMƏT` və `TARİX ARALIĞI` başlıqlarının düz üstündə yerləşir.

### 1.3. Axtarış Qutusunun Ekranın Aşağısında Kəsilməsi (Fold Cut-off)
- **Problem:** Səhifə açılan kimi istifadəçi axtarış formasını tam görə bilmir; yalnız `İSTİQAMƏT`, `TARİX ARALIĞI`, `SƏRNİŞİN SAYI` sözləri görünür, daxiletmə sahələri və "Axtar" düyməsi ekranın alt xəttindən aşağıda qalır (istifadəçi dərhal scroll etməyə məcbur olur).
- **Səbəb:** Navbar hündürlüyü (88px) + Hero slayder (560px) + marja (16px) = 664px. Standart noutbuk ekranlarında (1366x768 və ya 1920x1080) brauzer panelləri çıxıldıqda faydalı hündürlük ~650px olur. Slayder 560px olduqda və axtarış paneli onun 45px aşağısında asıldıqda forma ekran kənarından kəsilir.

### 1.4. Üzən Düymələrin (Floating Widgets) Bloklaması
- Ekranın sol aşağısında `AI Köməkçi` bənövşəyi düyməsi, sağ aşağısında isə yaşıl `WhatsApp` düyməsi yerləşir. Bu düymələr səhifə scroll edildikdə aşağıdakı elementlərin və kartların üzərini örtür.

---

## 2. Backend və Databaza ilə Əlaqəsiz / Statik Qalan Hissələr

| Bölmə | Sətir / Fayl | Mövcud Problem | Olmalı Olan Həll |
| :--- | :--- | :--- | :--- |
| **Populyar İstiqamətlər (Bento Grid)** | [`HomePage.tsx:L52-L57`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L52-L57) | Kodda 100% statik 4 istiqamət yazılıb: `İstanbul`, `Quba & Şahdağ`, `Dubay`, `Qəbələ & İsmayıllı`. Saylar isə süni mətnlərdir: `"Populyar"`, `"Həftəsonu"`. | Databazada olan real `TourRegion` (Şuşa, Xankəndi, Şəki, Lənkəran, Göygöl) və `destinationCountry` (Türkiyə, Gürcüstan, BƏƏ, Misir) əsasında aktiv tur sayları ilə dinamik gətirilməlidir. |
| **Sadiqlik Kartı Balansı** | [`HomePage.tsx:L680`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L680) | Virtual kartın üzərində statik olaraq **1,420 XAL** yazılıb. Halbuki şəkildə göründüyü kimi daxil olmuş istifadəçinin real balansı navbarda **20 XAL** göstərilir. | Əgər istifadəçi daxil olubsa, `user.loyaltyPoints` (20 XAL) göstərilməli, qonaq rejimindədirsə qeydiyyat təşviqi edilməlidir. |
| **Öz Turunu Yarat (B2B Tender) Vitrini** | [`HomePage.tsx:L560-L583`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L560-L583) | Önizləmə kartı tamamilə statik mətndir (`Bakı ➔ Şəki ➔ Qax`, `5 Agentlik Təklif Etdi`, `1,250 AZN-dən`). | Databazada olan real `CustomTourRequest` və `CustomTourBid` statistikası və ya canlı simulyasiya göstərilməlidir. |
| **Otellər Bölməsinin Tam Yoxluğu** | [`HomePage.tsx`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx) | Sistemdə böyük otel modulu (`/hotels`, `Hotel`, `Room` cədvəlləri) olmasına baxmayaraq, ana səhifədə tək bir otel kartı belə yoxdur. | Ana səhifəyə "Seçilmiş Otellər və Rezortlar" bölməsi və axtarış qutusuna "Otellər" tabı əlavə edilməlidir. |

---

## 3. Vendor Paneldə Daxil Edilən, Lakin Ana Səhifədə GÖSTƏRİLMƏYƏN Məlumatlar (Paritet Matrisi)

Vendorlar tur yaradarkən və ya idarə edərkən zəngin məlumatlar qeyd edirlər, lakin ana səhifədəki [`renderTourCard`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/pages/HomePage/HomePage.tsx#L223-L298) bu məlumatların 80%-ni gizlədir:

| Vendor Sahəsi | Baza Sahəsi (`Tour` modeli) | Ana Səhifədəki Vəziyyət | Tələb olunan Dəyişiklik |
| :--- | :--- | :--- | :--- |
| **0% Faizsiz Taksit** | `allowInstallments`, `maxInstallmentMonths` | **Göstərilmir** | Karta FinTech nişanı: `💳 12 Ayadək 0% Taksit` (Birkart / Tamkart) |
| **30% İlkin Depozit** | `allowDeposit`, `depositPercentage` | **Göstərilmir** | Karta depozit nişanı: `💰 30% İlkin Ödənişlə` |
| **Aviabilet Daxildir** | `flightIncluded: Boolean` | **Göstərilmir** | Xarici turlar üçün: `✈️ Aviabilet Daxil` göy rəngli nişan |
| **Otel Ulduzu & Yemək** | `hotelCategory`, `hotelName` | **Göstərilmir** | Xarici turlar üçün: `🏨 5* Ultra All Inclusive` və ya `4* Otel` |
| **Nəqliyyat Növü** | `transportType`, `busCapacity` | **Göstərilmir** | Daxili turlar üçün: `🚌 VIP Neoplan` və ya `🚐 Mercedes Sprinter` |
| **Rayon Adları** | `regions: TourRegion[]` | **Göstərilmir** | Şuşa, Şəki, Quba, Qəbələ və s. teq kimi kartın üstünə yazılmalıdır |
| **Dinamik Endirim Qiyməti** | `dynamicPrice`, `price` | **Göstərilmir** | Əgər erkən rezervasiya endirimi varsa: `120 ₼` (üstü xətli) `96 ₼` (yaşıl) |
| **Düymə Mətni Xətası** | `type: 'DOMESTIC' / 'FOREIGN'` | **Bütün turlara "Yer Seç" yazılır** | Xarici turda avtobus yeri olmadığı üçün `"Rezervasiya Et"`, daxili turda `"Yer Seç"` yazılmalıdır |

---

## 4. Ana Səhifəyə Əlavə Ediləcək Yeni və Müasir Funksiyalar

1. **Çoxmodullu Axtarış Mühərriki (Multi-Tab Search Engine):**
   - Axtarış panelinin yuxarısında 3 tab:
     - `🚌 Daxili Turlar` (İstiqamət, Tarix, Nəfər sayı)
     - `✈️ Xarici Turlar (Uçuş)` (Ölkə/Şəhər, Uçuş tarixi, Sərnişin sayı)
     - `🏨 Otellər və Rezortlar` (Şəhər/Otel adı, Giriş/Çıxış tarixi, Otaq/Qonaq sayı)
2. **Hero Bannerində Şəkil və Mətn İntellekti:**
   - Vendor test adı yazsa belə, `ad.tour?.title` əsasında cəlbedici başlıq generasiyası.
   - Slayder üzərində birbaşa interaktiv kart: `Qiymət: 185 AZN-dən` və `Turu İncələ →` CTA düyməsi.
   - Arxa fonda yüksək kontrast üçün ikiqat şüşəli qoruyucu qradiyent.
3. **Hero Hündürlüyünün Tənzimlənməsi (Zero Cut-Off):**
   - Slayder hündürlüyü 560px-dən 480px-ə endirilir.
   - Axtarış qutusu slayderin daxilinə və ya tam altına təbii axınla inteqrasiya olunur, beləliklə bütün forma və "Axtar" düyməsi ilk baxışda 100% ekranda görünür.
4. **Dinamik İstiqamətlər Bölməsi (Real Database Regions):**
   - Baza məlumatları əsasında: Şuşa, Şəki, Quba, Lənkəran, İstanbul, Dubay, Kapadokya.
   - Hər birinin üstündə real aktiv turların sayı (`12 Tur`, `8 Tur`).
5. **Populyar Otellər və Rezortlar Vitrini:**
   - Shamakhi Palace, Qafqaz Riverside, Shahdag Hotel & Spa, Rixos Quba kartları.
6. **Fleş Təkliflər və Erkən Rezervasiya Sayğacı:**
   - Turun çıxışına az qalmış 20% endirimlər və ya son 3 yer qalmış təcili turlar üçün geri sayım indikatoru.

---

## 5. Mərhələli İcra Planı (Implementation Roadmap)

### Mərhələ 1: Hero Banner, Axtarış Paneli və Ekran Overlap Problemlərinin Həlli
- `HomePage.css`:
  - `web-slider-container` hündürlüyünü 480px-ə optimallaşdırmaq.
  - `web-hero-ai-bar` sinfinə tam müasir CSS tətbiq etmək və ya axtarış panelinin yuxarı tabına zərif şəkildə inteqrasiya etmək (toqquşmanı aradan qaldırmaq).
  - `web-slider-dots` mövqeyini axtarış qutusu ilə toqquşmayacaq şəkildə yuxarı/sağ tərəfə yerləşdirmək.
  - `web-slide-overlay` qradiyentini gücləndirmək, ağ arxa fonda başlıqların aydın oxunmasını təmin etmək.
- `HomePage.tsx`:
  - Vendor reklamlarının başlıq və alt başlıqlarını sanitizasiya etmək (əgər başlıq `wsrvnlkwrnv` kimi anlamsızdırsa, turun rəsmi adını və cəlbedici şüarını göstərmək).
  - Slayd üzərinə `Turu İncələ →` və qiymət nişanı əlavə etmək.

### Mərhələ 2: Çoxfunksiyalı Axtarış Mühərriki (Daxili / Xarici / Otellər)
- `HomePage.tsx` və `HomePage.css`:
  - Axtarış panelinin üstünə 3 tab əlavə etmək: `Daxili Turlar`, `Xarici Turlar (Uçuşlar)`, `Otellər`.
  - Seçilən taba uyğun daxiletmə sahələrini dəyişmək.
  - Tarix sahəsinə real `type="date"` seçimi və sərnişin sayğacı quraşdırmaq.

### Mərhələ 3: Tur Kartlarında Vendor Məlumatlarının Tam Pariteti
- `renderTourCard`:
  - Xarici turlar üçün: `✈️ Aviabilet Daxil`, `🏨 5* Otel` nişanları.
  - Daxili turlar üçün: `🚌 VIP Neoplan` / `Mercedes Sprinter` nişanları.
  - Bütün turlar üçün: `💳 0% Taksit` və `💰 30% Depozit` nişanları.
  - Endirim olduqda köhnə qiymətin üstünün xətlənməsi (`120 ₼` -> `96 ₼`).
  - Düymə mətninin düzəldilməsi: Xarici turlarda `"Rezervasiya Et"`, daxili turlarda `"Yer Seç"`.

### Mərhələ 4: Backend / Databaza İnteqrasiyasının Dərinləşdirilməsi
- `back/modules/tours/tours.controller.js` və `tours.service.js`:
  - Real istiqamətlər və regionlar üzrə aktiv tur saylarını qaytaran `getTrendingDestinations` metodu təmin etmək.
  - Ana səhifədəki hardcoded `TRENDING_DESTINATIONS` massivini databazadan gələn canlı məlumatla əvəz etmək.
- Sadiqlik kartında istifadəçinin real `user.loyaltyPoints` (məs: 20 XAL) balansını əks etdirmək.
- Ana səhifəyə "Seçilmiş Otellər və Rezortlar" karuselini əlavə etmək.

### Mərhələ 5: Terminal Testləri və Yekun Yoxlama
- Backend sintaksis və API cavab testləri (`node -c`).
- Frontend TypeScript typecheck (`npm run typecheck --workspace=apps/web`).
- Production Vite build (`npm run build --workspace=apps/web`).
- Brauzer vizual təsdiqi və istifadəçiyə hesabat.

---
*Bu plan təsdiq edildikdən sonra mərhələ-mərhələ, hər mərhələ bitdikdə test edilərək və təsdiq alınaraq icra olunacaqdır.*
