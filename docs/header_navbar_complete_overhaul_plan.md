# TOURSALES Header (Navbar) Hərtərəfli Analiz, Səliqəyə Salma və Təkmilləşdirmə Planı

**Tarix:** 10 Oktyabr 2026  
**Fayllar:** `front/apps/web/src/shared/components/Navbar/Navbar.tsx`, `Navbar.css`  
**Status:** Dərin Analiz Tamamlandı — İcra Mərhələlərinə Hazır  

---

## 1. Mövcud Vəziyyətin Dərin Təhlili və Aşkar Edilən Qüsurlar

Aparılan kod və vizual təhlil nəticəsində header-də (navbar) aşağıdakı ciddi problemlər aşkar edilmişdir:

### 1.1. Üfüqi Sıxlıq və Həddindən Artıq Element Yığılması (Horizontal Overcrowding)
- **Problem:** Navbarda eyni anda **11 müxtəlif interaktiv element** yerləşdirilib:
  - *Sol:* Loqo (`TOUR SALES` + MapPin ikonu)
  - *Mərkəz (6 element):* `Daxili Turlar`, `Xarici Turlar`, `Otellər`, `Kampaniyalar`, `Öz Turunu Yarat`, `Tərəfdaşlıq (B2B)`
  - *Sağ (5 element):* `AI Planlayıcı` düyməsi, `AZN / AZ` dil/valyuta, `Səyahət Xalları` həbi, `Seçilmişlər` (uzun mətnli həb), `Profil menyusu / Daxil ol` düyməsi.
- **Nəticə:** 1024px – 1360px diapazonunda (əksər standart noutbuk və planşet ekranları) mərkəzi naviqasiya sağ blokla toqquşur, elementlər sıxılır və səliqəsiz təsir bağışlayır.

### 1.2. Funksional Təkrarlanma və Artıq Qalan Elementlər (Duplicates)
- **AI Planlayıcı Düyməsi:** Ekranda onsuz da daimi görünən `FloatingAiConciergeButton` (sağ/sol aşağıda) və Hero hissəsində AI axtarışı mövcuddur. Navbarda əlavə bənövşəyi AI düyməsinin olması navbarı təmiz naviqasiya başlığı deyil, alətlər paneli (toolbar) kimi göstərir və 115px qiymətli yer tutur.
- **Tərəfdaşlıq (B2B) Linki:** Birbaşa istehlakçıların (B2C müştərilərin) tur menyusunda `http://localhost:5174` xarici linkinin durması dünya standartlarına ziddir. Bu keçid ya istifadəçi profil menyusunda, ya da zərif üst mikro-link kimi təqdim olunmalıdır.
- **Seçilmişlər Mətni:** Ürək ikonasının yanında uzun `Seçilmişlər` mətni yazılıb. Halbuki dünya təcrübəsində (Airbnb, Booking) sadəcə ikon və üzərində qırmızı say göstəricisi (badge) yetərlidir.

### 1.3. Kod və Məlumat Xətaları
- **Statik Balans Xətası (Mobile):** `Navbar.tsx:L317`-də mobil menyuda `Səyahət Xalları (1,420 Xal)` statik yazılıb, istifadəçinin real balansı göstərilmir.
- **Qarışıq İnline CSS:** `Öz Turunu Yarat` linkində `style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#6366f1', fontWeight: 600 }}` kimi səliqəsiz inline kodlar var.
- **Aktiv Link Xətaları:** `NavLink` yalnız birbaşa `/domestic` və `/foreign` üçün aktiv olur, istifadəçi axtarışdan `/tours?category=DOMESTIC` və ya `/tours?type=FOREIGN` ünvanına gəldikdə isə menyuda aktivlik indikatoru sönür.
- **Profil Dropdown-unun Yoxsulluğu:** Açılan istifadəçi menyusunda istifadəçinin adı, e-poçtu və statusu (məs: *İlkin Bayramov, Standart / Gold Üzv*) yoxdur; dərhal quru linklər sıralanır. Həmçinin daxil olan istifadəçi Vendor və ya Admin olarsa, idarəetmə panelinə keçid linki yoxdur.

---

## 2. Nələri Çıxarmalı və ya Yerin Dəyişməliyik?

| Element | Mövcud Yeri | Yeni Qərar | Səbəb / Üstünlük |
| :--- | :--- | :--- | :--- |
| **AI Planlayıcı Düyməsi** | Sağ əməliyyatlar bloku | ❌ **Navbardan çıxarmaq** | Ekranda onsuz da üzən `FloatingAiConciergeButton` mövcuddur; navbarda 115px yer qənaət olunur. |
| **Tərəfdaşlıq (B2B)** | Mərkəzi müştəri menyusu | 🔄 **Profil menyusuna və ya mobil altlığa köçürmək** | Müştəri tur seçərkən B2B linkinin turlarla yanaşı durması çaşqınlıq yaradır. |
| **"Seçilmişlər" Mətni** | İstək siyahısı həbi | 🔄 **Mətni silmək, yalnız ikon + say qalmaq** | Zərif minimalist ürək ikonu və say nişanı (badge) kifayətdir, 70px yer qazanılır. |
| **İnline Stiller** | `Öz Turunu Yarat` linki | ❌ **Təmizləmək** | Xüsusi `.web-nav-pill-sparkle` CSS sinfinə köçürmək. |

---

## 3. Nələri Əlavə Etməli və Yaxşılaşdırmalıyıq?

### 3.1. İstifadəçi Profil Menyusunun Premiumlaşdırılması (User Card Header)
Dropdown açıldıqda ən üstdə premium kart bloku:
- İstifadəçinin avatarı, Tam Adı və E-poçtu
- Sadiqlik dərəcəsi nişanı: `⭐ 20 Xal (Gümüş Üzv)`
- Əgər istifadəçi vendordursa: `🏢 Vendor Kabineti (B2B) ➔` sürətli keçid düyməsi
- Sifarişlər, Biletlər, Fərdi Turlar, İstək siyahısı və Dəstək müraciətləri

### 3.2. Səhifə Scroll Olunduqda Yığcam Axtarış Həbi (Smart Floating Search Capsule)
- İstifadəçi səhifəni 280px-dən çox aşağı endirdikdə, hero axtarış paneli ekrandan çıxır.
- Bu zaman navbarda mərkəzdə zərif şüşəvari (glassmorphism) axtarış həbi görünür:
  `🔍 İstənilən istiqamət • İstənilən tarix • Qonaqlar`
- Bu düyməyə kliklədikdə səhifə dərhal rəvan animasiya ilə yuxarı axtarış qutusuna fokuslanır və ya sürətli axtarış dialoqu açır.

### 3.3. Tema Keçiricisi (Dark / Light Mode Toggle)
- Layihədə `ThemeContext` mövcuddur, lakin navbarda keçirici yoxdur.
- Dil/Valyuta və ya profil menyusunun içinə günəş/ay (`Sun` / `Moon`) keçiricisi əlavə etmək.

### 3.4. Rezervasiya Kodunu Yoxla (Check Booking / PNR)
- Qeydiyyatdan keçməyən və ya qonaq istifadəçilər üçün birbaşa bilet/vauçer yoxlama düyməsi:
  `Biletini Yoxla (Vauçer)`

### 3.5. Mərkəzi Menyu İntellekti (Smart Active Links)
- `Daxili Turlar`: həm `/domestic`, həm də `/tours?category=DOMESTIC` və ya `/tours?type=DOMESTIC` olanda aktiv qalır.
- `Xarici Turlar`: həm `/foreign`, həm də `/tours?category=FOREIGN` və ya `/tours?type=FOREIGN` olanda aktiv qalır.
- `Öz Turunu Yarat`: zərif qradiyent çərçivə və qığılcım ikonu ilə premium vurğulanma.

---

## 4. Yeni Header-in Struktur Arxitekturası

```
+----------------------------------------------------------------------------------------------------------------+
| [📍 TOUR SALES]       [ 🚌 Daxili ] [ ✈️ Xarici ] [ 🏨 Otellər ] [ ✨ Öz Turunu Yarat ] [ 🔥 Kampaniyalar ]     |
|                                                                                                                |
|                        (Scroll olduqda: [ 🔍 İstiqamət axtar... | Tarix | Qonaqlar ])                          |
|                                                                                                                |
|                              [ ₼ AZN / AZ ▾ ]   [ 🎁 20 Xal ]   [ ❤️ (2) ]   [ 👤 İlkin B. ▾ ] / [ Daxil Ol ]   |
+----------------------------------------------------------------------------------------------------------------+
```

---

## 5. Mərhələli İcra Planı (Implementation Steps)

### Mərhələ 1: Təmizlənmə və Artıq Elementlərin Çıxarılması
1. Navbardan təkrarlanan `AI Planlayıcı` düyməsini çıxarmaq.
2. Mərkəzi menyudan xarici `Tərəfdaşlıq (B2B)` linkini çıxarıb profil menyusuna və mobil altlığa köçürmək.
3. `Seçilmişlər` həbindən uzun mətni çıxarıb yalnız minimalist ürək ikonu və canlı say nişanı (badge) saxlamaq.
4. Inline CSS stillərini təmizləyib modular CSS siniflərinə köçürmək.

### Mərhələ 2: Mərkəzi Naviqasiyanın və Axtarış Həbinin Müasirləşdirilməsi
1. Mərkəzi 5 əsas sütunu nizamlayıb marşrut intellekti (query param aktivliyi) ilə təmin etmək.
2. Scroll olunduqda (yəni istifadəçi aşağı düşdükdə) açılan `Smart Compact Search` həbini əlavə etmək.
3. Şüşəvari (backdrop-filter) səliqəli keçid animasiyası vermək.

### Mərhələ 3: Sağ Əməliyyat Blokunun və Profil Dropdown-unun Yenilənməsi
1. Profil menyusuna `User Header` bloku (ad, email, status nişanı) əlavə etmək.
2. Vendor/Admin rolları üçün `Vendor Kabinetinə Keçid` linki inteqrasiya etmək.
3. Dil/Valyuta menyusuna zərif dizayn və `Dark/Light Mode` keçiricisi inteqrasiya etmək.
4. Sadiqlik balansı nişanını həm desktop, həm də mobil menyuda 100% dinamik etmək (`1,420` qalıq xətasını silmək).

### Mərhələ 4: Responsivlik və Mobil Menyusunun Yenidən Qurulması
1. 1024px, 1200px və 1360px ekranlar üçün media sorğularını optimallaşdırmaq (heç bir sıxılma və toqquşma olmaması üçün).
2. Mobil menyu açıldıqda zərif kateqoriyalı çəkməcə (drawer), ikonalar və təmiz B2B bölməsi qurmaq.

### Mərhələ 5: Terminal Testləri və Keyfiyyət Təsdiqi
1. Frontend typecheck (`npm run typecheck --workspace=apps/web`).
2. Frontend build (`npm run build --workspace=apps/web`).
3. Kodun tam səliqəli və xətasız olduğunu təsdiqləmək.
