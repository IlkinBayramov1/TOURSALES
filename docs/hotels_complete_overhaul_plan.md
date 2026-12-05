# TOURSALES Otellər (http://localhost:5173/hotels) Dərin Analiz və Yenidənqurma Planı

**Tarix:** 14 Oktyabr 2026  
**Hədəf URL:** `http://localhost:5173/hotels`  
**Fayllar:**  
- **Frontend:**  
  - `front/apps/web/src/modules/hotel/pages/HotelCatalogPage/HotelCatalogPage.tsx`  
  - `front/apps/web/src/modules/hotel/pages/HotelCatalogPage/HotelCatalogPage.css`  
  - `front/apps/web/src/modules/hotel/api/hotelApi.ts`  
  - `front/packages/types/src/hotel.types.ts`  
- **Backend:**  
  - `back/modules/hotels/hotels.service.js`  
  - `back/modules/hotels/hotels.controller.js`  
  - `back/modules/hotels/hotels.routes.js`  
  - `back/prisma/schema.prisma`  

---

## 1. Kod Səviyyəsində Aşkar Edilən Bütün Qüsurlar və Çatışmazlıqlar

### 1.1. "0 Otel Təklifi Tapıldı" Kritik API Müqavilə Qüsuru (Fatal Data Contract Bug)
- **Problem:** Bazada 7 aktiv lüks otel (Qəbələ Tufandağ, Şuşa Xan Sarayı, Lənkəran Springs, Quba Palace və s.) olmasına baxmayaraq, istifadəçi səhifəni açdıqda dərhal **"0 otel təklifi tapıldı"** və **"Axtarışa uyğun otel tapılmadı"** yazılır.
- **Səbəb:**  
  - Backend `hotels.controller.js:L11` birbaşa otellər massivini `data` sahəsində qaytarır: `res.json({ success: true, data: result.hotels, meta: ... })`.  
  - Frontend `hotelApi.ts:L19` `res.data?.data`-nı qaytarır.  
  - `HotelCatalogPage.tsx:L71-L72` isə yazır:  
    `const data = await hotelApi.searchHotels(queryParams);`  
    `setHotels(data?.hotels || []);`  
  - Nəticədə `data` özü massiv olduğu üçün `data.hotels` həmişə `undefined` olur və `setHotels([])` çağırılır! Bütün otellər sıfırlanır!

### 1.2. Axtarış Açar Sözü Uyğunsuzluğu (Keyword `q` vs `search` Bug)
- **Problem:** İstifadəçi Hero Banner axtarış inputuna otel adı ("Qəbələ", "Tufandağ", "Xan Sarayı") yazdıqda nəticə dəyişmir.
- **Səbəb:** `HotelCatalogPage.tsx:L64` sorğunu `q` parametri ilə göndərir (`queryParams.q = keyword`), lakin backend `hotels.service.js:L139` yalnız `search` parametrini axtarır və `q`-nü heç oxumur!

### 1.3. Şəhər və Rayon Sinonimlərinin Backenddə Olmaması
- Daxili və xarici turlarda olduğu kimi, istifadəçi "Qəbələ" və ya "Qebele", "Şuşa" və ya "Shusha", "Lənkəran" və ya "Lenkeran" axtardıqda backenddə şəhər sinonimləri yoxdur və uzlaşma itir.

### 1.4. Ödəniş Üstünlükləri Filtrlərinin Backenddə Görməzdən Gəlinməsi (Ignored Filters)
- Frontend tərəfdə `30% İlkin Ödənişlə` və `Birkart / Tamkart Taksit` checkbox-ları var və `allowDeposit=true`, `allowInstallments=true` göndərir.
- Backend `hotels.service.js` bu filtrləri `where` şərtlərinə daxil etmir, tamamilə iqnor edir.

### 1.5. Çoxsaylı Ulduz Seçiminin İtirlməsi (Star Rating Filter Bug)
- Frontend `HotelCatalogPage.tsx:L66` yalnız `selectedStars[0]` göndərir. İstifadəçi həm 5, həm 4 ulduzlu otelləri seçmək istədikdə, ikincisi backendə ötürülmür.

### 1.6. Hero Banner Axtarışında Çıxış/Giriş Tarixləri və Qonaq Sayının Yoxluğu
- Otel axtarış sistemində ən vacib parametrlər: Giriş tarixi (`checkIn`), Çıxış tarixi (`checkOut`) və Qonaq sayı (`adults`, `children`).
- Hazırkı `/hotels` səhifəsində nə tarix seçimi var, nə də qonaq sayı seçimi! Halbuki backend `hotels.service.js:L134-L137` artıq bu filtrləri və dinamik qiymətləndirməni dəstəkləyir.

### 1.7. Qiymət və Xidmətlər (Amenities) Filtrlərinin Sidebar-da Olmaması
- Backenddə `minPrice`, `maxPrice` və `amenities` (Hovuz, SPA, Wi-Fi, Restoran, Dağ Mənzərəsi, Qolf) filtrləməsi mövcuddur, lakin sol paneldə nə qiymət sürüşdürücüsü, nə də xidmətlər checkbox-ları var.

### 1.8. Dizayn və Qaranlıq Rejim (Dark Mode) Ziddiyyəti
- Hazırkı `HotelCatalogPage.css` başdan-ayağa ağ rənglərlə (`#ffffff`, `#f8fafc`, `#e2e8f0`) kodlaşdırılıb. Saytın lüks dark rejimi ilə tamamilə ziddiyyət təşkil edir.
- Hero Banner heç bir arxa fon şəkli olmayan quru göy rəngli qutudur (`#1d4ed8`). FinTech nişanları və sürətli bölgə keçid düymələri (Chips) yoxdur.

---

## 2. Nələri Əlavə Etməli və Dəyişməliyik?

### 2.1. Backend Təkmilləşdirmələri (`back/modules/hotels/`)
1. **API Müqaviləsi və Uyğunluq:**
   - `hotels.controller.js` `searchHotels` metodunda həm `hotels` massivini, həm də paginasiya metadatını təhlükəsiz şəkildə qaytarmaq.
2. **Açar Söz & Ağıllı Şəhər Sinonimləri:**
   - `q` və `search` parametrlərinin hər ikisini qəbul etmək.
   - Şəhər və bölgə sinonim xəritəsi: Qəbələ/Tufandağ, Quba/Şahdağ, Şuşa/Qarabağ, Lənkəran/Talış, Bakı/Abşeron.
3. **Ödəniş Filtrlərinin Aktivləşdirilməsi:**
   - `where.allowDeposit` və `where.allowInstallments` şərtlərini tətbiq etmək.
4. **Çoxsaylı Ulduz Süzgəci:**
   - Vergüllə ayrılmış və ya massiv şəklində gələn ulduzları (`[4, 5]`) `where.starRating = { in: stars }` ilə süzmək.

### 2.2. Frontend Təkmilləşdirmələri (`HotelCatalogPage` və Komponentlər)
1. **API Cavabının Normallaşdırılması:**
   - `hotelApi.ts` və `HotelCatalogPage.tsx` daxilində `Array.isArray(data) ? data : (data?.hotels || [])` qoruyucu yoxlaması ilə 0 otel xətasını dərhal aradan qaldırmaq.
2. **Lüks Kurort Hero Banner (`HotelHeroBanner`):**
   - Azərbaycanın ən məşhur dağ və dəniz kurortlarının yüksək keyfiyyətli fotofonu və zərif gradient örtüyü.
   - Prestij nişanı: `🏨 Azərbaycanın Seçilmiş 4-5★ Otelləri & Dağ Kurortları`.
   - FinTech Zəmanət Zolağı:
     - `🏨 4-5★ Rəsmi Partnyor Otellər` (Gold)
     - `💳 12 Ayadək 0% Taksit` (Cyan)
     - `💰 30% İlkin Depozitlə Bron` (Emerald)
     - `⚡ Ani WhatsApp Təsdiqi & Vayçer` (Purple)
     - `🛡️ 24/48 Saatadək Pulsuz Ləğvetmə` (Amber)
   - Sürətli Region Keçidi (Quick Chips):
     - `🌲 Qəbələ (Tufandağ)`
     - `⛷️ Qusar (Şahdağ)`
     - `🏰 Şuşa & Qarabağ`
     - `🌊 Bakı Sahili`
     - `🍃 Lənkəran Springs`
     - `🏞️ Quba Dağ Çaleləri`
3. **Zənginləşdirilmiş Axtarış Konsolu:**
   - Şəhər / Otel adı axtarışı.
   - Giriş (`checkIn`) və Çıxış (`checkOut`) təqvimləri.
   - Qonaq sayı (Böyüklər / Uşaqlar) seçicisi.
   - Otel kateqoriyası dropdown-u.
4. **Təkmilləşdirilmiş Yan Filtr Paneli (Sidebar):**
   - Çoxseçimli Ulduz Sayı (5★, 4★, 3★).
   - Büdcə / Qiymət Aralığı (Min - Max AZN).
   - Otel Rahatlıqları & Xidmətlər (Açıq Hovuz, SPA, Wi-Fi, Restoran, Dağ Mənzərəsi, Parkinq).
   - Ödəniş Üstünlükləri (30% Depozit, Taksit).
   - Canlı Təmizləmə (Reset) düyməsi.
5. **Nəticələr Paneli və Sıralama (Sort):**
   - Tapılan otellərin sayı (`X otel təklifi tapıldı`).
   - Sıralama: Ən Populyar, Qiymət (Ucuzdan Bahaya / Bahadan Ucuza), Reytinqə görə.
6. **Lüks Otel Kartları (`HotelCard`):**
   - Dark theme və glassmorphism ilə yenidən işlənmiş kart dizaynı.
   - 30% depozit nişanı, BirKart taksit hesabı (`X ₼/ay`), reytinq ulduzları və otaq seçimi düyməsi.
7. **İnteraktiv Boş Vəziyyət (`HotelEmptyState`):**
   - Nəticə tapılmadıqda izahlı mətn, filtrləri sıfırlama və fərdi sifariş (`/custom-tour`) keçidi.

---

## 3. Mərhələli İcra Planı

- **Mərhələ 1: Backend API Müqaviləsi, Açar Sözlər & Filtr Mühərriki** (Tamamlandı)
  - `hotels.controller.js` və `hotels.service.js` daxilində `q`/`search` uzlaşması, `allowDeposit`, `allowInstallments`, çoxsaylı ulduzlar və şəhər sinonimləri.
  - Canlı test sorğuları (`curl.exe http://localhost:5000/api/v1/hotels`).

- **Mərhələ 2: Sadə və İkonsuz Hero Banner və Çoxfunksiyalı Axtarış Konsolu** (Tamamlandı)
  - `HotelHeroBanner` komponenti yaradıldı (ikonsuz, sadə mətn nişanları, sürətli şəhər keçidləri).
  - Giriş-çıxış tarixləri, qonaq sayı, şəhər, kateqoriya və məkan axtarışı ilə sadə və funksional konsol.

- **Mərhələ 3: API Normallaşdırılması, Yan Filtrlər və Sıralama (Sorting)** (Tamamlandı)
  - `hotelApi.ts` və `HotelCatalogPage.tsx` daxilində "0 otel" xətası tam aradan qaldırıldı.
  - Ulduz, büdcə aralığı (Min - Max AZN), xidmətlər (amenities - Hovuz, SPA, Wi-Fi, Restoran, Parkinq) və ödəniş qaydası süzgəcləri.
  - Nəticələr başlığı (`HotelResultsBar`) və sıralama dropdown-u (`popular`, `price_asc`, `price_desc`, `rating_desc`).

- **Mərhələ 4: Sadə Otel Kartları və Zərif Boş Vəziyyət (Empty State)** (Tamamlandı)
  - Minimalist və ikonsuz `HotelCard` komponenti (ulduz nişanı, kateqoriya, şəhər, xidmət teqləri, 30% depozit, Birkart taksit və "Otaqları seç" keçidi).
  - İkonsuz və aydın `HotelEmptyState` komponenti və fərdi otel sifarişi (`/custom-tour`) inteqrasiyası.

- **Mərhələ 5: Terminal Testləri, Canlı Server Yoxlanışı və Yekun Təhvil** (Tamamlandı)
  - Backend sintaksis testi (`node -c`): 0 xəta.
  - Frontend TypeScript yoxlanışı (`tsc --noEmit`): 0 xəta.
  - Production Vite build (`vite build`): Uğurlu (`built in 6.08s`).
  - Canlı API və veb server yoxlanışı (`http://localhost:5173/hotels` HTTP 200, bütün 7 otel aktiv).
