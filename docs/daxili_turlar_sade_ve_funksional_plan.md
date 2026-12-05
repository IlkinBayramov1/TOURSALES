# TOURSALES Daxili Turlar Bölməsi: Kompleks Analiz və Praktik İnkişaf Planı

**Sənəd Növü:** Texniki Analiz və Sadə İstifadəçi Funksiyaları Planı  
**Tarix:** 23 Oktyabr 2026  
**Hədəf Modul:** Daxili Turlar (`/domestic` və `/domestic-tours`)  
**Əlaqəli Layihələr:** `front/apps/web/`, `back/modules/tours/`, `back/prisma/schema.prisma`  

---

## 1. Giriş və Məqsəd

Bu sənəd TOURSALES platformasında **"Daxili Turlar"** bölməsinin mövcud vəziyyətini, kod və verilənlər bazası strukturunu, aktiv funksiyalarını, eləcə də çatışmayan cəhətlərini hərtərəfli şəkildə təhlil edir.

Əsas məqsəd: **Qəliz və mürəkkəb funksiyalardan qaçaraq, həm gənclərin, həm ailələrin, həm də yaşlı nəslin heç bir çətinlik çəkmədən dərhal anlayıb istifadə edə biləcəyi ən sadə, ən faydalı və real həyat ehtiyaclarına cavab verən funksiyaları müəyyən etmək və onların tətbiq planını hazırlamaqdır.**

---

## 2. Daxili Turlar Bölməsində Hazırda NƏLƏR VAR? (Mövcud Vəziyyət)

Platformanın frontend və backend kodları araşdırıldıqda daxili turlar üzrə artıq mövcud olan imkanlar aşağıdakılardır:

### 2.1. Frontend Vitrini (`DomesticToursPage` və Komponentlər)
1. **Hero Banner (`DomesticHeroBanner`):**
   - Vizuallaşdırılmış şüşəvari arxa fon, cəlbedici şüarlar ("2026 Zəfər Marşrutları").
   - FinTech və təhlükəsizlik zolağı: *14+ Bölgə*, *Canlı Oturacaq Seçimi*, *12 Ayadək 0% Taksit*, *30% Depozit Zəmanəti*.
   - **Sürətli Region Keçidi Çipləri (Quick Chips):** Şuşa & Qarabağ, Şahdağ & Qusar, Şəki & Qəbələ, Lənkəran & Lerik, Quba & Xınalıq, Göygöl & Gəncə.
2. **Axtarış və Süzgəc Konsolu (`DomesticSearchToolbar`):**
   - Açar söz və məkan üzrə sərbəst axtarış inputu.
   - Çıxış tarixi üzrə tarix seçicisi (`input[type="date"]`).
   - Müddət filtri: *1 Günlük (Günübirlik)*, *Həftəsonu (Şənbə/Bazar)*, *Çoxgünlük (Gecələmə ilə)*.
   - Nəqliyyat növü: *Mercedes Sprinter (18-20 yer)*, *Böyük Avtobus (48-55 yer)*.
   - Sıralama menyusu: *Ən Yenilər*, *Qiymət: Ucuzdan Bahaya*, *Qiymət: Bahadan Ucuza*, *Reytinqə Görə*, *Ən Populyar*, *Tarix: Ən Yaxın Çıxış*.
   - Aktiv süzgəclərin sayğacı və 1 kliklə "Bütün filtrləri sıfırla" düyməsi.
3. **Qarabağ Tarixi & Zəfər Marşrutları (`KarabakhSpotlight`):**
   - Şuşa, Xankəndi, Laçın, Ağdam, Kəlbəcər turlarını avtomatik aşkar edib fərqləndirən xüsusi blok.
   - Rəsmi portal icazəsi zəmanəti nişanı.
   - Aktiv tur olmadıqda "Fərdi / Qrup Qarabağ Turu Sifarişi" və ilkin qeydiyyat kartı.
4. **Dinamik Region Tabları (`RegionFilterTabs`):**
   - 8 istiqamət: *Bütün Daxili Turlar*, *Şuşa & Qarabağ*, *Qusar (Şahdağ)*, *Quba & Xınalıq*, *Şəki & Qəbələ*, *Lənkəran & Lerik*, *Şamaxı & İsmayıllı*, *Göygöl & Gəncə*.
   - Hər bir tabın üzərində bazada olan aktiv turların canlı sayğacı (Badge pill).
5. **1 Günlük Həftəsonu Səyahətləri (`WeekendGetawaysList`):**
   - Şənbə və Bazar günləri çıxışlı turların vitrini.
   - Məlumat nişanları: *Gənclik m/s toplanış*, *Mercedes Sprinter*, *Səhər yeməyi & çay süfrəsi*.
6. **Tur Kartı (`TourCard`):**
   - Şəkil, Qiymət, Endirim faizi, Tələbat indikatoru, Seçilmişlərə əlavə (Wishlist), Qalan yer sayı ("Son 3 yer!"), Tur şirkətinin adı və reytinqi, "Yer Seç" düyməsi.
7. **Boş Vəziyyət (`DomesticEmptyState`):**
   - Axtarış və ya filtr üzrə heç bir tur tapılmadıqda səliqəli məlumatlandırma və filtrləri sıfırlama seçimi.

### 2.2. Detal və Rezervasiya Funksionallığı
1. **Tur Detalları (`TourDetailsPage`):**
   - Qalereya modalı, Proqram xətti (Itinerary), Daxildir / Daxil deyil siyahısı, Toplanış xəritəsi və ünvanı (`TourMeetingLocation`), Şirkət profili və Rəylər.
   - Dinamik Otel Kross-satışı (`TourHotelCrossSell`).
2. **Oturacaq Seçimi və FinTech (`BusSeatPicker` & `BookingPage`):**
   - Sprinter (1+2) və Standart Neoplan (2+2) canlı oturacaq sxemi.
   - 10 dəqiqəlik canlı oturacaq kilidləmə taymeri.
   - 30% depozitlə sifariş və ya 12 aylıq faizsiz taksit (Birkart, Tamkart).
   - WhatsApp vasitəsilə bilet vauçeri və xatırlatmaların göndərilməsi (`whatsapp.provider.js`).

---

## 3. NƏLƏR YOXDUR? (Real İstifadəçi Baxımından Çatışmazlıqlar)

Mövcud sistem güclü texniki infrastruktura malik olsa da, **Azərbaycanda daxili tura gedən adi vətəndaşın gündəlik tələbatları və sualları** nəzərə alındıqda ciddi boşluqlar üzə çıxır:

| Çatışmayan Cəhət | Niyə Problem Yaradır? |
| :--- | :--- |
| ❌ **Birbaşa WhatsApp Əlaqəsi Yoxdur** | Azərbaycanda insanların 90%-i saytdan dərhal kartla ödəmək əvəzinə öncə WhatsApp-la yazıb "Yer var?", "Uşağa neçəyə olar?" deyə soruşur. Kartda və ya detallarda 1 kliklə WhatsApp düyməsi yoxdur. |
| ❌ **Bakıda Toplanış Yeri Filtri Yoxdur** | İnsanlar bilmək istəyir: "Mənə yaxın olan yerdən (Gənclik, 28 May, yoxsa Koroğlu) hansı turlar çıxır?". Kartda çıxış yeri dərhal görünmür. |
| ❌ **Qayıdış Saatı Görünmür** | Şənbə/Bazar günü tura gedən hər kəsin birinci sualı: "Axşam saat neçədə Bakıda oluruq?". Saytda bu məlumat ya gizlidir, ya da dəqiq yazılmayıb. |
| ❌ **Qidalanma Filtri Yoxdur** | Kimisi 18-20 AZN yeməksiz büdcəli tur axtarır, ailələr isə "Səhər yeməyi restoranda daxil" turları sevir. Yemək növünə görə süzgəc yoxdur. |
| ❌ **Sürətli Büdcə Seçimi Yoxdur** | İstifadəçilər cibindəki pula görə ("25 AZN-dək", "30-50 AZN") 1 kliklə filtrləyə bilmir. |
| ❌ **Məkanın Canlı Havası Yoxdur** | Təbiət gəzintisində ən həlledici amil havadır ("Bazar günü Şahdağda qar var?", "Qubaya yağış yağacaq?"). Saytda hava məlumatı yoxdur. |
| ❌ **"Özünüzlə Nə Götürməli?" Yaddaş Kitabçası Yoxdur** | Səyahətə çıxan hər kəs tərəddüd edir: nə geyinim, nağd pul lazımdırmı, çantamda nə olsun? |
| ❌ **"Dostunla / Qrupla Paylaş" Düyməsi Yoxdur** | Daxili tura heç kim tək getmir. İnsanlar turları WhatsApp ailə və ya dost qrupuna atmaq istəyir. |
| ❌ **Ailəvi / Uşaq Uyğunluğu Nişanı Yoxdur** | Valideynlər bilmir: bu tur 4 yaşlı uşaq üçün rahatdır, yoxsa qayalıqda 4 km piyada yol var? |
| ❌ **Qarabağ İcazəsi Sadə Bələdçisi Yoxdur** | Çox adam portal icazəsinin necə alındığını bilmədiyi üçün Qarabağ turu almaqdan çəkinir. |

---

## 4. Təklif Olunan Sadə və Hamının İstifadə Edə Biləcəyi 10 Funksiya

Bu funksiyaların hər biri **maksimum dərəcədə sadə, aydın və hər bir Azərbaycan vətəndaşının gündəlik həyat vərdişlərinə uyğun** layihələndirilmişdir:

```
┌────────────────────────────────────────────────────────────────────────┐
│             HƏR KƏSİN RAHAT İSTİFADƏ EDƏCƏYİ 10 SADƏ FUNKSİYA         │
├────────────────────────────────────────────────────────────────────────┤
│ 1. 🟢 1 Kliklə WhatsApp-la Sual Ver / Sifariş Et                      │
│ 2. 📍 Bakıda Toplanış Yeri Filtri (Gənclik / 28 May / Koroğlu)        │
│ 3. ⏰ Aydın Çıxış və Qayıdış Saatı Göstəricisi                        │
│ 4. 🍳 Qidalanma Filtri (Səhər Yeməyi / Naharla / Yeməksiz)            │
│ 5. 💸 1 Kliklə Büdcə Çipləri (25 AZN-dək / 30-50 AZN / 50+ AZN)       │
│ 6. 🌤️ Tur Məkanının Sadə Hava Proqnozu Göstəricisi                    │
│ 7. 🎒 "Özünüzlə Nə Götürməli?" Yaddaş Kitabçası (Checklist)           │
│ 8. 📲 "WhatsApp Qrupuna Göndər" Paylaşım Düyməsi                      │
│ 9. 👨‍👩‍👧‍👦 Ailəvi / Uşaq Uyğunluğu Nişanı (Rahat vs Aktiv Yürüşlü)       │
│ 10. 🛡️ Qarabağ Turları üçün 3 Addımlıq Sadə Portal Bələdçisi          │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 4.1. Funksiya 1: 🟢 1 Kliklə WhatsApp-la Sual Ver / Sifariş Et
- **Təsvir:** Həm hər bir tur kartının üzərində kiçik yaşıl WhatsApp ikonu, həm də tur detalları səhifəsində "WhatsApp ilə Əlaqə" düyməsi yerləşdirilir.
- **İstifadəçi Təcrübəsi:** Düyməyə basıldıqda telefon və ya veb WhatsApp birbaşa açılır və avtomatik olaraq bu mesaj yazılmış olur:
  > *"Salam! TOURSALES platformasında gördüyüm '[Turun Adı]' ([Tarix]) turu haqqında məlumat almaq və yer bron etmək istəyirəm."*
- **Faydası:** Onlayn ödənişdən çəkinən və ya dərhal operatorla canlı dəqiqləşdirmə aparmaq istəyən hər kəs 1 saniyəyə şirkətlə əlaqə qurur.

---

### 4.2. Funksiya 2: 📍 Bakıda Toplanış Məntəqəsi Filtri
- **Təsvir:** Axtarış panelinə Bakının 3 əsas toplanış yeri üzrə sürətli seçim çipləri əlavə olunur:
  - `Hamısı`
  - `📍 Gənclik m/s (Stadion tərəf)`
  - `📍 28 May m/s (Cəfər Cabbarlı)`
  - `📍 Koroğlu m/s (Piramida)`
- **İstifadəçi Təcrübəsi:** Əhmədli və ya Qara Qarayevdə yaşayan şəxs "Koroğlu m/s" seçib birbaşa özünə ən yaxın çıxışlı turları görür.

---

### 4.3. Funksiya 3: ⏰ Dəqiq Çıxış və Bakıya Qayıdış Saatı Göstəricisi
- **Təsvir:** Tur kartında və səhifədə aydın iki zaman nişanı göstərilir:
  - `🟢 Çıxış: 06:45 (Toplanış: 06:30)`
  - `🏁 Bakıya çatma: ~21:30`
- **Faydası:** Ertəsi gün işə və ya dərsə gedəcək insanlar günün planını dəqiq qurur, heç bir sürpriz və qeyri-müəyyənlik qalmır.

---

### 4.4. Funksiya 4: 🍳 Qidalanma Növü Filtri və Nişanı
- **Təsvir:** Süzgəc bölməsinə 3 asan seçim əlavə edilir:
  - `🍳 Səhər yeməyi daxil` (Restoranda çay, pendir, qaymaq, bal, yumurta)
  - `🍗 Nahar yeməyi daxil` (Kabab və ya aş süfrəsi)
  - `🥪 Yeməksiz (Ekonom)` (Yeməyi özü ilə gətirənlər üçün)
- **Kart üzərində:** Hər tur kartının küncündə aydın `🍳 Səhər Yeməkli` və ya `🥪 Yeməksiz` nişanı vurulur.

---

### 4.5. Funksiya 5: 💸 1 Kliklə Sürətli Büdcə Çipləri
- **Təsvir:** Mürəkkəb qiymət sürgüləri yerinə dərhal tətbiq olunan 3 büdcə düyməsi:
  - `💸 25 AZN-dək (Tələbə & Ekonom)`
  - `🔥 25 - 45 AZN (Standart 1 Günlük)`
  - `🏨 50+ AZN (Gecələməli / Komfort)`
- **Faydası:** Müştəri vaxt itirmədən cibinə uyğun variantları bir toxunuşla filtrləyir.

---

### 4.6. Funksiya 6: 🌤️ Tur Məkanının Canlı Hava Proqnozu Göstəricisi
- **Təsvir:** Turun keçiriləcəyi bölgə (Qusar/Şahdağ, Quba, Qəbələ, Şuşa, Lənkəran) və çıxış tarixinə uyğun olaraq kiçik hava vidceti:
  - Məsələn: `🌤️ Şahdağ: 8°C, Günəşli və qarlı` | `🌧️ Lənkəran: 16°C, Yağış ehtimalı 20%`
- **Faydası:** İnsanlar təbiət qoynuna gedərkən havanı bilib arxayın şəkildə bilet alır və uyğun geyinir.

---

### 4.7. Funksiya 7: 🎒 "Özünüzlə Nə Götürməli?" Yaddaş Kitabçası (Checklist)
- **Təsvir:** Tur detalları səhifəsində hər kəsin oxuya biləcəyi vizual və sadə 5 maddəlik tövsiyə siyahısı:
  1. 🆔 **Şəxsiyyət vəsiqəsi** (və ya Qarabağ portal icazəsi) – *Mütləqdir*
  2. 👟 **Rahat idman ayaqqabısı** – *Dağ və meşə gəzintisi üçün*
  3. 🧥 **Mövsümə uyğun isti geyim** – *Dağlıq ərazilərdə axşamlar sərin olur*
  4. 💵 **Nağd pul** – *Kənd və dağ restoranlarında POS-terminal zəif işləyə bilər*
  5. 🔋 **Powerbank (şarj cihazı)** – *Xatirə şəkilləri üçün telefonun enerjisi bitməsin*

---

### 4.8. Funksiya 8: 📲 "WhatsApp Qrupuna Göndər / Dostunla Bölüş"
- **Təsvir:** Tur kartında və detallar səhifəsində zərif "Paylaş" düyməsi.
- **İstifadəçi Təcrübəsi:** Basıldıqda dərhal WhatsApp açılır və dost/ailə qruplarına səliqəli hazır mətn göndərilir:
  > *"Dostlar, bu tura baxın: 🌲 Quba Qəçrəş & Çənlibel Turu - 25 AZN (26 Oktyabr, Səhər yeməyi daxil). Baxmaq üçün link: https://toursales.az/tours/T-1002"*
- **Faydası:** Turların qrup şəklində sürətli satılmasına və təbii viral yayılmasına səbəb olur.

---

### 4.9. Funksiya 9: 👨‍👩‍👧‍👦 Ailəvi / Uşaq Uyğunluğu Nişanı
- **Təsvir:** Hər turun xarakterinə görə sadə nişan:
  - `👨‍👩‍👧‍👦 Ailəvi və Rahat` – Piyada məsafə azdır, uşaq arabası və yaşlılar üçün əlverişlidir (məsələn: Nohurgöl, Qəçrəş meşəsi).
  - `🥾 Aktiv / Dağ Yürüşlü` – Daşlıq yollar, şəlalə pilləkənləri və yürüş tələb edir (məsələn: Xınalıq, Laza şəlalələri).
- **Faydası:** Valideynlər uşaqları ilə çətin vəziyyətdə qalmır, özlərinə uyğun turu dərhal tanıyırlar.

---

### 4.10. Funksiya 10: 🛡️ Qarabağ Turları üçün 3 Addımlıq Sadə Portal İzahı
- **Təsvir:** Qarabağ turları bölməsində xüsusi qorxuları aradan qaldıran aydın məlumat bloku:
  - **1. Bilet Alırsınız:** Sifariş zamanı sərnişinlərin FİN kodunu və adını daxil edirsiniz.
  - **2. Şirkət Təsdiqləyir:** Turizm şirkəti dövlət portalından (YolumuzQarabağa) qrup icazənizi rəsmiləşdirir.
  - **3. SMS İcazəniz Gəlir:** Yola düşməyə 24 saat qalmış telefonunuza rəsmi icazə SMS-i göndərilir.

---

## 5. Mərhələli Tətbiq Planı (Roadmap)

Təklif olunan bu funksiyaların tətbiqi üçün 4 mərhələli, heç bir risk yaratmayan icra qrafiki:

```mermaid
gantt
    title Daxili Turlar Sadə Təkmilləşdirmə Qrafiki
    dateFormat  YYYY-MM-DD
    section Mərhələ 1: Sürətli Əlaqə & Paylaşım
    1 Kliklə WhatsApp Düyməsi (Kart + Detallar)  :active, m1_1, 2026-10-24, 2d
    WhatsApp Qrupunda Paylaşma Düyməsi           :active, m1_2, after m1_1, 1d
    section Mərhələ 2: Vaxt və Məkan Dəqiqliyi
    Toplanış Yeri Çipləri (Gənclik/28 May/Koroğlu):m2_1, after m1_2, 2d
    Çıxış və Bakıya Qayıdış Saatı Göstəricisi     :m2_2, after m2_1, 1d
    section Mərhələ 3: Praktik Süzgəclər
    Qidalanma Növü Filtri (Səhər/Nahar/Yeməksiz)  :m3_1, after m2_2, 2d
    Sürətli Büdcə Çipləri (25 AZN / 30-50 AZN)   :m3_2, after m3_1, 1d
    Ailəvi və Uşaq Uyğunluğu Nişanları            :m3_3, after m3_2, 1d
    section Mərhələ 4: Məlumat və İnam
    "Özünüzlə Nə Götürməli?" Yaddaş Kitabçası     :m4_1, after m3_3, 1d
    Hava Proqnozu Sadə Vidceti                    :m4_2, after m4_1, 2d
    Qarabağ 3 Addımlıq Portal Bələdçisi           :m4_3, after m4_2, 1d
```

### Mərhələ 1: Sürətli Əlaqə və Paylaşım (Təxirəsalınmaz Ehtiyac)
1. `TourCard.tsx` və `TourDetailsPage.tsx` daxilinə yaşıl WhatsApp əlaqə düyməsinin əlavə olunması.
2. `TourCard.tsx` üzərində "WhatsApp-da Paylaş" düyməsi ilə hazır mətn formatının qurulması.

### Mərhələ 2: Vaxt və Məkan Dəqiqliyi
1. `DomesticSearchToolbar.tsx` daxilinə toplanış yeri (Gənclik m/s, 28 May m/s, Koroğlu m/s) filtrlərinin əlavəsi.
2. Tur kartı üzərində toplanış saatı və təxmini Bakıya qayıdış vaxtının göstərilməsi.

### Mərhələ 3: Praktik Süzgəclər və Fərqləndirici Nişanlar
1. Qidalanma filtri (`Səhər yeməyi daxil`, `Nahar daxil`, `Yeməksiz`) və kart nişanları.
2. Büdcə çipləri (`25 AZN-dək`, `25-45 AZN`, `50+ AZN`).
3. Tur kartlarında `👨‍👩‍👧‍👦 Ailəvi / Rahat` və ya `🥾 Aktiv Gəzintili` etiketləri.

### Mərhələ 4: Səyahətçi Bələdçisi və Hava Proqnozu
1. Tur detallarında "Özünüzlə Nə Götürməli?" yaddaş kartı (Checklist).
2. Tur məkanına uyğun 3 günlük sadə hava proqnozu vidceti.
3. `KarabakhSpotlight` daxilində "3 Addımlıq Portal İcazəsi İzahı".

---

## 6. Nəticə və Gözlənilən Təsir

Bu sadə təkmilləşdirmələr nəticəsində:
- **İstifadəçi Tərəddüdləri Aradan Qalxacaq:** Müştəri nə vaxt çıxacağını, saat neçədə qayıdacağını, yeməyin olub-olmadığını, havanın necə keçəcəyini və nə geyinməli olduğunu dərhal biləcək.
- **Sifariş və Əlaqə Sayı 2-3 Dəfə Artacaq:** Onlayn almaqda çətinlik çəkənlər birbaşa WhatsApp-la operatora yazıb yer sifariş edə biləcək.
- **Təbii Reklam (Virallıq):** Dostlar və ailələr WhatsApp qruplarında turları bir toxunuşla paylaşacaq.
- **Platformanın Rahatlığı:** Heç bir qarışıq menyu və ya çaşdırıcı addım olmadan 7-dən 70-ə hər kəs turları rahatlıqla seçib səyahət edə biləcək.
