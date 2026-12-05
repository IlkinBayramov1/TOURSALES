# TOURSALES Daxili Turlar (http://localhost:5173/domestic) Dərin Analiz və Yenidənqurma Planı

**Tarix:** 10 Oktyabr 2026  
**Hədəf URL:** `http://localhost:5173/domestic` və `/domestic-tours`  
**Fayllar:**  
- **Frontend:** `front/apps/web/src/modules/tour/pages/DomesticToursPage/` (`DomesticToursPage.tsx`, `DomesticToursPage.css`, `components/DomesticHeroBanner/`, `components/KarabakhSpotlight/`, `components/RegionFilterTabs/`, `components/WeekendGetawaysList/`), `TourCard.tsx`
- **Backend:** `back/modules/tours/tours.service.js`, `back/modules/tours/tours.controller.js`, `back/modules/tours/tours.routes.js`, `back/prisma/schema.prisma`

---

## 1. Kod Səviyyəsində Aşkar Edilən Bütün Qüsurlar və Çatışmazlıqlar

### 1.1. Region Filtrinin Tamamilə İşləməməsi (Region Filter Bug)
- **Problem:** [`RegionFilterTabs.tsx:L9-L16`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/DomesticToursPage/components/RegionFilterTabs/RegionFilterTabs.tsx#L9-L16) daxilində tabların ID-ləri ingiliscə yazılıb: `Sheki`, `Shusha`, `Qusar`, `Quba`, `Lankaran`.
- **Səbəb:** Databazada `TourRegion` cədvəlində region adları Azərbaycan əlifbası ilə qeyd olunub: `Şəki`, `Qəbələ`, `Şuşa`, `Lənkəran`. Backenddə [`tours.service.js:L90`](file:///c:/Users/lenovo/Desktop/TOURSALES/back/modules/tours/tours.service.js#L90) `{ regions: { some: { name: { contains: region } } } }` yoxlaması aparır. Nəticədə `Sheki` `Şəki` ilə uyğunlaşmır və istifadəçi taba kliklədikdə **0 nəticə tapılır**!

### 1.2. Qarabağ Bölməsinin Heç Vaxt Görünməməsi (Dead Code in KarabakhSpotlight)
- **Problem:** [`KarabakhSpotlight.tsx:L12-L14`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/DomesticToursPage/components/KarabakhSpotlight/KarabakhSpotlight.tsx#L12-L14) daxilində kod belə yazılıb:
  ```ts
  const karabakhTours = tours.filter((t) => t.isKarabakh || ['Shusha', 'Khankendi', 'Lachin', 'Aghdam'].includes(t.region));
  if (karabakhTours.length === 0) return null;
  ```
- **Səbəb:** 
  1. Databazada və TypeScript tipində `t.isKarabakh` adlı sahə **yoxdur**!
  2. `t.region` adlı tək sahə **yoxdur** (regionlar massivdir: `t.regions: TourRegion[]`).
  3. `Shusha`, `Khankendi` ingiliscə yazılıb, bazada isə `Şuşa`, `Xankəndi`dir.
  - Nəticədə `karabakhTours` həmişə boş massiv olur və bütün bu Qarabağ bölməsi **100% ekrandan gizlənir (ölü koddur)**!

### 1.3. İctimai İstifadəçilərə Arxivlənmiş və Test Turlarının Göstərilməsi (Backend Security & Filter Bug)
- **Problem:** [`tours.service.js:L55-L57`](file:///c:/Users/lenovo/Desktop/TOURSALES/back/modules/tours/tours.service.js#L55-L57) daxilində əgər `status` göndərilmirsə, heç bir status filtri qoyulmur.
- **Nəticə:** B2C müştərilər `Archived` olmuş, vaxtı keçmiş və ya vendorlar tərəfindən test üçün yazılmış mənasız başlıqlı (`slfnvklsfnd`, `svkjnvsklvnsldv`) turları görürlər. İctimai sorğular üçün mütləq `where.status = 'Active'` məcburi olmalıdır.

### 1.4. Həftəsonu Bölməsinin Təkrarçılığı (Duplicate Tours in WeekendGetawaysList)
- **Problem:** [`DomesticToursPage.tsx:L18`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/DomesticToursPage/DomesticToursPage.tsx#L18) sadəcə `tours.slice(0, 4)` götürür.
- **Nəticə:** Əsas kataloqda göstərilən eyni 4 tur dərhal səhifənin aşağısında yenidən təkrar göstərilir. Heç bir çıxış tarixi, 1 günlük tur müddəti və ya həftəsonu (Şənbə/Bazar) yoxlanışı aparılmır.

### 1.5. Axtarış, Tarix və Sıralama Süzgəclərinin Tam Yoxluğu
- `http://localhost:5173/domestic` səhifəsində tək bir axtarış inputu, qiymət aralığı seçimi, tarix seçimi və sıralama düyməsi yoxdur. Müştəri 50 tur içərisindən istədiyi rayonu və ya büdcəni axtara bilmir.

### 1.6. Hero Banner və Səhifə Dizaynının Sadəliyi
- `DomesticHeroBanner` heç bir arxa fon şəkli olmayan, quru mətn qutusudur. Azərbaycanın füsunkar təbiətini əks etdirən canlı vizual, oturacaq seçimi indikatoru və FinTech nişanları vitrində əks olunmur.

---

## 2. Nələri Əlavə Etməli və Dəyişməliyik?

### 2.1. Backend Təkmilləşdirmələri (`back/modules/tours/tours.service.js`)
1. **İctimai Turların Təhlükəsizliyi:**
   - İctimai istifadəçilər üçün sorğuda `status` göstərilməyibsə və `companyId` yoxdursa, avtomatik `where.status = 'Active'` tətbiq olunur.
2. **Ağıllı Region və Sinonim Axtarışı:**
   - `Sheki` = `Şəki`, `Shusha` = `Şuşa`, `Gabala`/`Qebele` = `Qəbələ`, `Lankaran` = `Lənkəran`, `Quba`, `Qusar` sinonim xəritəsi.
   - Region üzrə filtr həm `regions.some.name`, həm `destinationCountry`, həm də `title` daxilində uyğunluq axtarır.
3. **Müddət və Nəqliyyat Filtri:**
   - 1 günlük turlar (`duration = 1`), həftəsonu turları, nəqliyyat növü (`STANDARD_48`, `SPRINTER`).
4. **Sıralama İntellekti:**
   - `price_asc` (ucuzdan bahaya), `price_desc` (bahadan ucuza), `rating` (ən yüksək reytinq), `newest` (ən yeni).

### 2.2. Frontend Təkmilləşdirmələri (`DomesticToursPage` və Komponentlər)
1. **Müasir Premium Hero Banner (`DomesticHeroBanner`):**
   - Şahdağ, Şuşa və Göygöl mənzərəli şüşəvari hero fonu.
   - Sürətli vitrin nişanları: `🏔️ 14+ Region`, `🚌 Canlı Oturacaq Seçimi`, `💳 12 Ayadək 0% Taksit`, `💰 30% Depozit`.
   - İnteraktiv daxili axtarış paneli (Region, Tarix, Nəqliyyat).
2. **Dinamik Region Tabları (`RegionFilterTabs`):**
   - Azərbaycan əlifbası ilə real regionlar: `Bütün Daxili Turlar`, `👑 Şuşa & Qarabağ`, `⛷️ Qusar (Şahdağ)`, `🌲 Quba & Xınalıq`, `🏺 Şəki & Qəbələ`, `🍃 Lənkəran & Lerik`, `🍇 Şamaxı & İsmayıllı`, `🏞️ Göygöl & Gəncə`.
   - Hər bir regionun qarşısında bazadakı aktiv turların sayı.
3. **İnteraktiv Süzgəc və Sıralama Paneli (Domestic Filter Bar):**
   - Açar sözlə dərhal axtarış (tur adı, rayon, şirkət).
   - Qiymət və ya sıralama seçimi (Ucuzdan-Bahaya, Bahadan-Ucuza, Reytinqə görə).
   - Tarix filtri (Yalnız gələn həftəsonu / Seçilmiş tarix).
   - Nəqliyyat filtri: `Hamısı`, `Mercedes Sprinter`, `Komfort Neoplan Avtobus`.
4. **Qarabağ Tarixi & Zəfər Marşrutları Bölməsinin Canlandırılması (`KarabakhSpotlight`):**
   - Real `t.regions` yoxlanışı (Şuşa, Xankəndi, Laçın, Ağdam, Kəlbəcər).
   - `🛡️ Rəsmi Giriş İcazəsi Dəstəyi`, `📍 Cıdır Düzü & Şuşa Qalası` nişanları.
   - Əgər həmin an aktiv Qarabağ turu yoxdursa, "Növbəti Şuşa Zəfər Turu üçün İlkin Qeydiyyat" kartı göstərilir.
5. **1 Günlük Həftəsonu Turları Bölməsinin Dəqiqləşdirilməsi (`WeekendGetawaysList`):**
   - Yalnız 1 günlük / həftəsonu çıxışlı turların filtrlənməsi.
   - Toplanış məntəqəsi (`📍 Gənclik m/s`, `⏰ 07:00`) və bələdçi məlumatı.
6. **Zərif Boş Vəziyyət (Empty State):**
   - Nəticə tapılmadıqda səliqəli "Axtarışınıza uyğun tur tapılmadı" məlumatı və "Filtrləri sıfırla" düyməsi.

---

## 3. Mərhələli İcra Planı (Status: 100% Tamamlandı ✅)

- **Mərhələ 1: Backend Region və Təhlükəsizlik Filtrlərinin Həlli** [TAMAMLANDI ✅]
  - `tours.service.js` daxilində ictimai turlar üçün avtomatik `Active` statusunun təmini (arxivlənmiş test turlarının təmizlənməsi).
  - Region sinonim xəritəsinin (`Sheki` <-> `Şəki`, `Shusha` <-> `Şuşa`, `Qebele` <-> `Qəbələ` və s.) inteqrasiyası.
  - Müddət, nəqliyyat və reytinq üzrə sıralama dəstəyi.

- **Mərhələ 2: Hero Banner və İnteraktiv Axtarış Panelinin Qurulması** [TAMAMLANDI ✅]
  - `DomesticHeroBanner` dizaynının zənginləşdirilməsi, arxa fon və FinTech mikro-nişanları.
  - Səhifəyə açar söz, tarix və nəqliyyat növü üzrə axtarış toolbar-ının əlavə edilməsi.

- **Mərhələ 3: Region Tablarının və Qarabağ Bölməsinin Bərpası** [TAMAMLANDI ✅]
  - `RegionFilterTabs` daxilində ID-lərin düzəldilməsi və aktiv sayların göstərilməsi.
  - `KarabakhSpotlight` daxilindəki ölü kodun təmizlənib real `t.regions` (Şuşa, Xankəndi) məlumatına bağlanması.

- **Mərhələ 4: Həftəsonu Vitrini, Sıralama və Boş Vəziyyət (Empty State)** [TAMAMLANDI ✅]
  - `WeekendGetawaysList` təkrarçılığının aradan qaldırılması.
  - Sıralama (Qiymət artan/azalan, Reytinq) seçicisi.
  - Nəticə tapılmadıqda premium boş vəziyyət kartı.

- **Mərhələ 5: Terminal Testləri və Yekun Yoxlama** [TAMAMLANDI ✅]
  - Backend sintaksis testi (`node -c`).
  - Frontend TypeScript tip yoxlanışı (`npm run typecheck --workspace=apps/web`).
  - Production Vite build (`npm run build --workspace=apps/web`).
  - Canlı server yoxlanışı və istifadəçiyə hesabat.
