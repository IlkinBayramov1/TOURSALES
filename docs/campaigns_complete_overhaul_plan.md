# TOURSALES — Kampaniyalar və Xüsusi Təkliflər Modulu (`/campaigns`) Əsaslı Təftiş və Yenilənmə Planı

**Tarix:** 14 Oktyabr 2026  
**Hədəf URL:** `http://localhost:5173/campaigns` (və `/offers`)  
**Məqsəd:** Mövcud Kampaniyalar modulunun backend və frontend səviyyəsində audit edilməsi, aşkar edilmiş kritik xətaların (404 yönləndirmə, modal crash xətası, süzgəclərin sıradan çıxması) aradan qaldırılması və istifadəçi tələblərinə tam uyğun müasir, təmiz və funksional sistemin qurulması.

---

## 1. Mövcud Vəziyyətin Analizi və Aşkar Edilən Problemlər

### 1.1. Kritik Xətalar (Fatal Bugs)
1. **Broken `/catalog` Linki (404 Xətası):**
   - `CampaignBanner.tsx` daxilində "Turlara Bax" düyməsi `<Link to="/catalog">` ünvanına yönləndirir. Sistemdə `/catalog` marşrutu mövcud deyil, istifadəçi birbaşa 404 (Səhifə tapılmadı) səhifəsinə düşür.
2. **`PromoCodeModal` Crash Xətası (`TypeError: undefined.map`):**
   - Backend `Campaign` modelində `terms` sütunu mövcud deyil və API `terms: undefined` qaytarır.
   - İstifadəçi kartdakı "Qaydalar" düyməsinə kliklədikdə `offer.terms.map(...)` çağırışı səbəbindən bütün React tətbiqi ağ ekrana (white screen crash) çevrilir.
3. **Kateqoriya Süzgəclərinin Sıradan Çıxması:**
   - Backend `getActiveCampaigns` sorğusu `targetCategory` sahəsini qaytarmır.
   - Nəticədə istifadəçi "Daxili Turlar" və ya "Xarici Turlar" tabına kliklədikdə bütün kampaniyalar yoxa çıxır və hər iki tabda boş vəziyyət göstərilir.
4. **Bazada Zəif Kampaniya Çeşidliliyi:**
   - Hazırda bazada cəmi 1 ədəd aktiv kampaniya (`YAY15`) qalmışdır; digər kampaniyanın (`VIP20`) bitmə tarixi keçmişdir. Daxili, xarici və otellər üzrə zəngin real kampaniyalar çatışmır.

### 1.2. Dizayn və UX Çatışmazlıqları
1. **Axtarış və Filtr Konsolunun Olmaması:**
   - Kampaniyaları promokod, agentlik adı və ya açar sözlə axtarmaq üçün heç bir axtarış paneli yoxdur.
2. **Otellər və Taksit Kateqoriyalarının Çatışmazlığı:**
   - Süzgəclərdə yalnız Daxili və Xarici turlar qeyd olunub, Otellər və Bank taksitləri (BirKart/Tamkart) üçün tablar yoxdur.
3. **Statik Hero Sahəsi:**
   - FinTech təminatları (0% taksit, rəsmi partnyor endirimləri, ani aktivləşmə) çatışmır.

---

## 2. Təkmilləşdirmə Strategiyası

### 2.1. Backend Təkmilləşdirmələri (`back/modules/campaigns/`)
1. **Zənginləşdirilmiş API Modeli (`campaigns.service.js`):**
   - `getActiveCampaigns` metodunda hər kampaniya üçün avtomatik `terms` (qaydalar massivi), `targetCategory` (`DOMESTIC`, `FOREIGN`, `HOTEL`, `ALL`), `minOrderAmount` və `badgeText` generasiyası.
   - Query parametrləri dəstəyi: `category`, `q` (açar söz və ya promokod axtarışı).
2. **Zəngin Kampaniya Toxumları (Database Seed):**
   - Daxili turlar (Qarabağ Zəfər Baharı - 15%), Xarici turlar (Türkiyə və BƏƏ erkən rezervasiya - 20%), Otellər (Tufandağ və Şahdağ dağ kurortları - 25 AZN nağd endirim) və Taksit kampaniyaları üçün aktiv test bazasının formalaşdırılması.

### 2.2. Frontend Təkmilləşdirmələri (`front/apps/web/src/modules/campaign/`)
1. **Crash-Proof API Müqaviləsi (`campaignApi.ts`):**
   - `terms` üçün etibarlı fallback (`offer.terms || []`), həmçinin `targetCategory` təyinatı.
2. **Sadə və Zərif Hero Banner və Axtarış Paneli (`CampaignHeroBanner`):**
   - Aydın başlıq, izah mətni və FinTech nişanları.
   - Promokod və ya açar söz axtarışı (`input` + təmizləmə).
3. **Genişləndirilmiş Kateqoriya Süzgəci:**
   - `Bütün Kampaniyalar`, `Daxili Turlar (Qarabağ & Bölgələr)`, `Xarici Turlar (Türkiyə & Dubay)`, `Otellər & Kurortlar`.
4. **Müasir və Ağıllı Kampaniya Kartları (`CampaignBanner`):**
   - Düzgün marşrutlaşdırma: Daxili üçün `/domestic`, Xarici üçün `/foreign`, Otellər üçün `/hotels` keçidi (404 `/catalog` linki ləğv edilir).
   - Bir kliklə promokod kopyalama və dərhal bildiriş.
   - Endirim növü (faiz və ya nağd AZN) və qalan gün sayı göstəricisi.
5. **Təhlükəsiz Qaydalar Modalı (`PromoCodeModal`):**
   - Ətraflı istifadə şərtləri, minimum sifariş məbləği və etibarlılıq tarixi.
6. **Zərif Boş Vəziyyət (`CampaignEmptyState`):**
   - Nəticə tapılmadıqda filtrləri sıfırlama və fərdi tur sifarişi (`/custom-tour`) təklifi.

---

## 3. Mərhələli İcra Planı və Yekun Status

- **Mərhələ 1: Backend API Təkmilləşdirilməsi və Zəngin Kampaniya Toxumları (Seed) — 100% Tamamlandı**
  - `campaigns.service.js` və `campaigns.controller.js` daxilində `targetCategory`, `terms`, `minOrderAmount` və axtarış parametrləri əlavə edildi.
  - 5 fərqli real kampaniya bazaya daxil edildi (`YAY15`, `QARABAG15`, `SUMMER20`, `HOTEL25`, `VIP20`).
  - Canlı API testləri uğurla keçdi (`http://localhost:5000/api/v1/campaigns/active`).

- **Mərhələ 2: Sadə və Zərif Hero Banner və Promokod Axtarış Konsolu — 100% Tamamlandı**
  - `CampaignHeroBanner` komponenti yaradıldı (ikonsuz, sadə FinTech nişanları, promokod axtarış çubuğu, birbaşa promokod seçimi çipləri).
  - Promokod axtarışı səhifənin süzgəc vəziyyəti ilə əlaqələndirildi.

- **Mərhələ 3: Ağıllı Kateqoriya Süzgəcləri və Siyahı İdarəetməsi — 100% Tamamlandı**
  - `CampaignCategoryTabs`: Bütün, Daxili, Xarici və Otel kateqoriyaları üzrə dinamik sayğaclı ikonsuz tablar yaradıldı.
  - `CampaignResultsBar`: Aktiv kampaniyaların sayı, filtrləri sıfırlama və 3 növ sıralama menyusu tətbiq edildi.

- **Mərhələ 4: Ağıllı Kampaniya Kartları, Qaydalar Modalı və Boş Vəziyyət — 100% Tamamlandı**
  - Broken `/catalog` linki ləğv edildi, hər kateqoriyaya uyğun (`/domestic`, `/foreign`, `/hotels`) dinamik yönləndirmə təmin edildi.
  - `PromoCodeModal` daxilində crash xətası tam aradan qaldırıldı (`terms || []`), bütün ikonlar çıxarıldı və mətn əsaslı kopyalama təmin edildi.
  - `CampaignEmptyState` ikonsuz və minimalist dizaynla hazırlandı, filtrləri sıfırlama və `/custom-tour` sifarişi düymələri əlavə edildi.

- **Mərhələ 5: Terminal Testləri, Canlı Server Yoxlanışı və Yekun Təhvil — 100% Tamamlandı**
  - Backend sintaksis testi (`node -c`): 0 xəta.
  - Frontend TypeScript yoxlanışı (`tsc`): 0 xəta.
  - Production Vite build (`npm run build --workspace=apps/web`): 0 xəta, 5.57 saniyəyə uğurla yığıldı.
  - Canlı URL-lər: `http://localhost:5173/campaigns` və `http://localhost:5173/offers` hər ikisi HTTP 200 OK.

