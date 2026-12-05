# TOURSALES Xarici Turlar (http://localhost:5173/foreign) Dərin Analiz və Yenidənqurma Planı

**Tarix:** 10 Oktyabr 2026  
**Hədəf URL:** `http://localhost:5173/foreign` və `/foreign-tours`  
**Fayllar:**  
- **Frontend:** `front/apps/web/src/modules/tour/pages/ForeignToursPage/` (`ForeignToursPage.tsx`, `ForeignToursPage.css`, `components/ForeignHeroBanner/`, `components/CountryDestinationCards/`, `components/FlightInclusionFilter/`, `components/VisaSupportNotice/`, `components/SeasonDealsGrid/`)
- **Backend:** `back/modules/tours/tours.service.js`, `back/modules/tours/tours.controller.js`, `back/modules/tours/tours.routes.js`, `back/prisma/schema.prisma`

---

## 1. Kod Səviyyəsində Aşkar Edilən Bütün Qüsurlar və Çatışmazlıqlar

### 1.1. Ölkə Kartlarının Filtrinin İşləməməsi (Country Cards ID Bug)
- **Problem:** [`CountryDestinationCards.tsx`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/ForeignToursPage/components/CountryDestinationCards/CountryDestinationCards.tsx) daxilində ölkə ID-ləri ingiliscə yazılıb: `Turkey`, `Georgia`, `UAE`, `Europe`.
- **Səbəb:** Backenddə `REGION_SYNONYMS` xəritəsində xarici ölkələr qeyd olunmayıb. Bazada olan turların adları isə Azərbaycan dilindədir ("Türkiyə, Antalya").
- **Nəticə:** İstifadəçi "Türkiyə" kartına kliklədikdə backendə `region=Turkey` gedir və nəticədə **0 tur tapılır**! Halbuki bazada aktiv "Türkiyə, Antalya" turu var.

### 1.2. Uçuş və Otel Filtrlərinin Tamamilə "Ölü" Olması (Dead Code in FlightInclusionFilter)
- **Problem:** [`ForeignToursPage.tsx:L13-L50`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/ForeignToursPage/ForeignToursPage.tsx#L13-L50) daxilində `flightOnly` və `hotelOnly` state-ləri saxlanılır və `FlightInclusionFilter` komponentinə ötürülür.
- **Səbəb:** Bu iki dəyər nə `useTours` sorğusuna ötürülür, nə də frontend tərəfdə turları süzür.
- **Nəticə:** Müştəri "Aviabilet Daxil" və ya "4-5★ Otel Yerləşməsi" düymələrinə kliklədikdə vizual olaraq düymə göyərir, lakin **turlar siyahısında heç bir dəyişiklik baş vermir**!

### 1.3. Mövsümi Təkliflər Bölməsinin Təkrarçılığı (Duplicate Tours in SeasonDealsGrid)
- **Problem:** [`ForeignToursPage.tsx:L22`](file:///c:/Users/lenovo/Desktop/TOURSALES/front/apps/web/src/modules/tour/pages/ForeignToursPage/ForeignToursPage.tsx#L22) daxilində `const seasonalTours = tours.slice(0, 3);` yazılıb.
- **Nəticə:** Əsas kataloqda olan eyni 3 tur səhifənin ən aşağısında "Mövsümi Qaynar Təkliflər" başlığı altında bir daha təkrar göstərilir. Heç bir endirim faizi, erkən rezervasiya (`earlyBirdDiscount`) və ya qaynar təklif yoxlanışı aparılmır.

### 1.4. Axtarış, Tarix, Nəqliyyat və Sıralama Toolbar-ının Yoxluğu
- `http://localhost:5173/foreign` səhifəsində tək bir axtarış inputu (məkan/ölkə/otel axtarışı), çıxış tarixi seçimi, büdcə aralığı və ya sıralama (Ucuzdan Bahaya, Bahadan Ucuza, Reytinqə görə) düyməsi yoxdur.

### 1.5. Xarici Turlarda `region` Sahəsinin Otel Adı ilə Əvəzlənməsi (Backend Formatting Defect)
- **Problem:** `_formatTourForClient`-də `destinationCountry` `null` olduqda fallback kimi `hotelName` götürülür.
- **Nəticə:** "Türkiyə, Antalya" turu üçün `region: "Ramada Plaza / 4* Şəhər Oteli"` qaytarılır. Kartlarda və vitrində ölkə adı əvəzinə otelin adı region kimi göstərilir.

### 1.6. Viza və Səyahət Bildirişi Kartının Statikliyi
- `VisaSupportNotice` quru bir mətn qutusudur. İstifadəçi hansı ölkələrə viza tələb olunub-olunmadığını (`Türkiyə/Gürcüstan: Vizasız`, `BƏƏ: e-Viza`, `Şengen: Viza dəstəyi`) birbaşa görə bilmir və viza məsləhəti üçün dəstəyə müraciət edə bilmir.

### 1.7. Boş Vəziyyət (Empty State) Çatışmazlığı
- Əgər seçilmiş ölkə və ya axtarış üzrə heç bir xarici tur tapılmazsa, səhifə sadəcə boş qalır; süzgəcləri sıfırlamaq və ya fərdi xarici səyahət sifarişi vermək (`/custom-tour`) üçün interaktiv kart yoxdur.

### 1.8. Hero Banner Dizaynının Sadəliyi
- `ForeignHeroBanner` heç bir arxa fon şəkli (Dubay, Roma, Kapadokya, Paris və s.) olmayan, adi mavi çərçivəli qutudur. Beynəlxalq FinTech nişanları (`✈️ Birbaşa Uçuş`, `🏨 4-5★ Otel Seçimi`, `🛡️ Viza & Sığorta Zəmanəti`, `💳 12 Ayadək 0% Taksit`) yoxdur.

---

## 2. Nələri Əlavə Etməli və Dəyişməliyik?

### 2.1. Backend Təkmilləşdirmələri (`back/modules/tours/tours.service.js`)
1. **Xarici Ölkələr Sinonim Xəritəsi:**
   - `REGION_SYNONYMS` xəritəsinə beynəlxalq ölkələr və kurortlar əlavə edilir:
     - `turkey` / `türkiyə` / `turkiye`: `['Türkiyə', 'Turkey', 'Antalya', 'İstanbul', 'Istanbul', 'Kapadokya', 'Trabzon', 'Bodrum', 'İzmir', 'Alanya']`
     - `georgia` / `gürcüstan` / `gurcustan`: `['Gürcüstan', 'Georgia', 'Tbilisi', 'Batumi', 'Kazbegi', 'Bakuriani', 'Qudauri']`
     - `uae` / `bəə` / `dubai` / `dubay`: `['BƏƏ', 'UAE', 'Dubay', 'Dubai', 'Abu Dabi', 'Abu Dhabi', 'Şarja']`
     - `europe` / `avropa`: `['Avropa', 'Europe', 'İtaliya', 'Fransa', 'Çexiya', 'Almaniya', 'Praqa', 'Roma', 'Paris', 'Budapeşt']`
     - `egypt` / `misir`: `['Misir', 'Egypt', 'Şarm əl-Şeyx', 'Sharm', 'Qahirə', 'Hurgada']`
     - `russia` / `rusiya`: `['Rusiya', 'Russia', 'Moskva', 'Sankt-Peterburq', 'Soçi']`
2. **Ölkə və Otel Axtarışı İntellekti:**
   - `where.AND` blokunda xarici turlar üçün həm `destinationCountry`, həm `hotelName`, həm də `title` və `description` üzrə avtomatik sinonim uzlaşması.
3. **Uçuş və Otel Ulduzu Filtri:**
   - Sorğuda `flightOnly=true` göndərildikdə `flightIncluded: true`, `hotelCategory` və ya 4-5★ otel filtri dəstəyi.
4. **Zənginləşdirilmiş Tur Obyekti:**
   - `_formatTourForClient` daxilində əgər `tour.destinationCountry` boşdursa, `title` və ya açar sözlərdən ölkənin avtomatik təyini (məsələn, "Türkiyə, Antalya" $\rightarrow$ `destinationCountry: "Türkiyə"`).

### 2.2. Frontend Təkmilləşdirmələri (`ForeignToursPage` və Komponentlər)
1. **Lüks Beynəlxalq Hero Banner (`ForeignHeroBanner`):**
   - Dünyanın ən məşhur paytaxtları və kurortlarının yüksək keyfiyyətli fotofonu.
   - Vitrin nişanları: `✈️ Gediş-Dönüş Aviabilet`, `🏨 4-5★ Premium Otellər`, `🛡️ Tam Viza & Sənəd Dəstəyi`, `💳 12 Ayadək 0% Taksit`, `💰 30% Depozit`.
   - Sürətli ölkə keçid düymələri (Quick Country Chips): `🇹🇷 Türkiyə`, `🇬🇪 Gürcüstan`, `🇦🇪 Dubay & BƏƏ`, `🇪🇺 Avropa Şengen`, `🇪🇬 Misir`.
2. **İnteraktiv Beynəlxalq Axtarış Paneli (`ForeignSearchToolbar`):**
   - Şəhər, ölkə və ya otel adı ilə anlıq axtarış.
   - Uçuş tarixi filtri.
   - Aviabilet filtri (Hamısı / Yalnız Aviabilet Daxil).
   - Otel kateqoriyası filtri (Hamısı / 4★ & 5★ Otellər / Resort).
   - Sıralama seçimi (Ən Yenilər, Ucuzdan Bahaya, Bahadan Ucuza, Reytinq, Ən Populyar).
3. **Populyar Ölkə Kartlarının Canlandırılması (`CountryDestinationCards`):**
   - Ölkə ID-lərinin sinonim xəritəsi ilə uyğunlaşdırılması.
   - Hər bir ölkənin kartında aktiv turların sayını göstərən canlı nişan (`X aktiv tur`).
4. **İnteraktiv Viza Bələdçisi (`VisaSupportNotice`):**
   - Viza statusu indikatorları (`🇹🇷 Türkiyə - Vizasız`, `🇬🇪 Gürcüstan - 1 il vizasız`, `🇦🇪 BƏƏ - Asan e-Viza`, `🇪🇺 Avropa - Şengen Dəstəyi`).
   - "Viza Məsləhəti Al" interaktiv keçidi.
5. **Real Mövsümi Qaynar Təkliflər (`SeasonDealsGrid`):**
   - Təkrarçılıq aradan qaldırılır: Yalnız erkən rezervasiyalı (`earlyBirdDiscount`), endirimli və ya xüsusi təklifli turlar göstərilir. Əgər yoxdursa, cəlbedici "Erkən Rezervasiya İlə 30%-dək Qənaət Edin" vitrini təqdim olunur.
6. **Zərif Boş Vəziyyət (`ForeignEmptyState`):**
   - Nəticə tapılmadıqda "Seçdiyiniz istiqamət üzrə tur tapılmadı" məlumatı, filtrləri sıfırlama və fərdi xarici tur sifarişi düyməsi (`/custom-tour`).

---

## 3. Mərhələli İcra Planı

- **Mərhələ 1: Backend Beynəlxalq Sinonimlər və Filtr Mühərriki** (Tamamlandı ✅)
  - `tours.service.js` daxilində xarici ölkələr və kurortlar (`Turkey`, `Georgia`, `UAE`, `Europe`, `Egypt`, `Russia`, `Asia`) üçün sinonim xəritəsinin genişləndirilməsi.
  - `flightOnly` və `hotelOnly` backend süzgəclərinin əlavə edilməsi.
  - `_formatTourForClient` daxilində xarici turlar üçün `destinationCountry` təyininin düzəldilməsi.
  - Canlı test sorğuları ilə yoxlanış (`node back/scratch_foreign_test.js` -> 8 test uğurla keçdi).

- **Mərhələ 2: Beynəlxalq Hero Banner və Axtarış Konsolu** (Tamamlandı ✅)
  - `ForeignHeroBanner` dizaynının zənginləşdirilməsi, beynəlxalq səyahət fonu və FinTech nişanları.
  - `ForeignSearchToolbar` komponentinin yaradılması (açar söz, tarix, uçuş/otel seçimi, sıralama).
  - Səhifə state-i ilə əlaqələndirilməsi.

- **Mərhələ 3: Ölkə Kartları və Viza Bələdçisinin Təkmilləşdirilməsi** (Tamamlandı ✅)
  - `CountryDestinationCards` ID-lərinin sinonimlərlə bağlanması və aktiv tur sayğaclarının əlavə edilməsi.
  - `VisaSupportNotice` komponentinin interaktiv ölkə viza kartları ilə gücləndirilməsi.
  - `FlightInclusionFilter` komponentinin real süzgəc state-i ilə birləşdirilməsi.

- **Mərhələ 4: Mövsümi Təkliflər Vitrini və Zərif Boş Vəziyyət (Empty State)** (Tamamlandı ✅)
  - `SeasonDealsGrid` təkrarçılığının aradan qaldırılması və erkən rezervasiya vitrininin qurulması.
  - `ForeignEmptyState` komponentinin hazırlanması və nəticə tapılmadıqda göstərilməsi.

- **Mərhələ 5: Terminal Testləri, Canlı Server Yoxlanışı və Yekun Hesabat** (Tamamlandı ✅)
  - Backend sintaksis testi: `node -c back/modules/tours/tours.service.js back/modules/tours/tours.controller.js back/modules/tours/tours.routes.js` -> **0 xəta (Uğurlu)**
  - Canlı API sorğuları: `http://localhost:5000/api/v1/tours?type=FOREIGN&region=Turkey`, `flightOnly=true`, `hotelOnly=true` -> **Uğurlu**
  - Frontend TypeScript yoxlanışı: `npm run typecheck --workspace=apps/web` -> **0 xəta (Uğurlu)**
  - Production Vite build: `npm run build --workspace=apps/web` -> **0 xəta (5.09s ərzində tamamlandı)**
  - Canlı səhifə yoxlanışı: `http://localhost:5173/foreign` və `http://localhost:5173/foreign-tours` -> **HTTP 200 OK**
