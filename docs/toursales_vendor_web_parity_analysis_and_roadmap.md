# TOURSALES Ekosistemi: Vendor App Dərin Kod Analizi və Web Portalın İcrası Üçün Baş Plan

---

## 1. Giriş və Ekosistemin İkitərəfli Bazar (Two-Sided Marketplace) Memarlığı

**TOURSALES** — turizm şirkətləri (vendorlar), bələdçilər, fərdi və qrup səyahətçiləri (B2C) üçün hazırlanmış yüksək texnoloji platformadır. Sistem **Two-Sided Marketplace** prinsipi ilə işləyir:
- **Təchizat Tərəfi (Supply / B2B)**: `front/apps/vendor` — Turizm şirkətlərinin, mehmanxanaların və bələdçilərin turları, qiymətləri, avtobusları, otaqları, maliyyəni və müştəri xidmətlərini idarə etdiyi mərkəz.
- **Tələb Tərəfi (Demand / B2C)**: `front/apps/web` — Müştərilərin turları kəşf etdiyi, real vaxtda avtobusda oturacaq seçdiyi, otel bron etdiyi, fərdi tenderlər yaratdığı, canlı çatla danışdığı və ödəniş etdiyi ictimai portal.
- **Mərkəzi Nüvə (Core Backend)**: `back/` — Bütün biznes məntiqi, maliyyə uçotu (Double-entry ledger), Escrow təhlükəsizlik modeli, dinamik qiymət mühərriki (Pricing & Yield Engine), real-vaxt WebSocket magistralı və 30-dan çox modul.

---

## 2. Qovluq və Memarlıq Sxemi

```mermaid
graph TD
    Root[TOURSALES Platforması]
    Root --> Back[back/ - Express + Prisma + MySQL + Redis + Socket.io]
    Root --> Front[front/ - NPM Workspaces Monorepo]
    
    Back --> B_Modules[back/modules/ - 31 Modul]
    B_Modules --> M_Tours[tours/ - Tur idarəsi & Oturacaq matrisi]
    B_Modules --> M_Bookings[bookings/ - Sifarişlər & Manifest & Check-in]
    B_Modules --> M_Hotels[hotels/ - Otellər & 30 günlük mövcudluq matrisi]
    B_Modules --> M_Custom[custom-tours/ - Fərdi turlar & B2B Tenderlər]
    B_Modules --> M_Chat[chat/ & tickets/ - Canlı çat & CRM & Dəstək]
    B_Modules --> M_Finance[finance/ & subscriptions/ - Ledger, Escrow, Payout]
    B_Modules --> M_Ads[ads/ & campaigns/ - Reklam paketləri & Promokodlar]
    B_Modules --> M_Analytics[analytics/ & yield-pricing/ - Heatmap & Dinamik Qiymət]
    
    Front --> F_Packages[packages/]
    Front --> F_Apps[apps/]
    
    F_Packages --> P_Types[@toursales/types - Ortaq TypeScript DTO-lar]
    F_Packages --> P_UI[@toursales/ui - Atomik Dizayn Sistemi]
    
    F_Apps --> A_Vendor[apps/vendor/ - Port 5174 - B2B İdarəetmə Kabineti]
    F_Apps --> A_Web[apps/web/ - Port 5173 - B2C Müştəri Veb Portalı]
    F_Apps --> A_Admin[apps/admin/ - Port 5175 - SuperAdmin Arbitraj Paneli]
```

---

## 3. Vendor Tətbiqinin Bütün 14 Modulunun Dərin Kodu və Backend Analizi

Vendor portalı (`front/apps/vendor/src/modules`) 14 müstəqil funksional moduldan təşkil olunub. Bütün modullar backend-in `back/modules` qovluğundakı müvafiq servis və kontrollerlərlə birbaşa əlaqəlidir.

| # | Vendor Modulu | Frontend Qovluğu və Əsas Faylları | Backend Marşrutları və Servisləri | Verilənlər Bazası Modelləri (Prisma) | Əsas Funksiyaları və İmkanları |
| :- | :--- | :--- | :--- | :--- | :--- |
| **1** | **`tour-manage`** | `modules/tour-manage/`<br>• `tourManageApi.ts`<br>• `TourListPage.tsx`<br>• `TourFormWizard.tsx`<br>• `BusConfigurator.tsx`<br>• `SeatMatrixModal.tsx`<br>• `ItineraryBuilder.tsx` | `back/modules/tours/`<br>• `tours.routes.js`<br>• `tours.controller.js`<br>• `seat.service.js`<br>• `pricing.engine.js` | `Tour`<br>`TourRegion`<br>`DynamicPriceLog` | • Daxili və xarici turların yaradılması/redaktəsi<br>• 5 addımlı sihirbaz (Məlumat, Qiymət, Otel, Xidmətlər, Marşrut)<br>• Avtobus konfiqurasiyası (`STANDARD_48`, `SPRINTER_18`, `VIP_30`)<br>• Oturacaqların VIP/Bələdçi üçün rezerv/blok edilməsi<br>• Günbəgün saatlı səyahət proqramı (Itinerary)<br>• Turların klonlanması və Excel formatında ixracı |
| **2** | **`bookings`** | `modules/bookings/`<br>• `vendorBookingApi.ts`<br>• `VendorBookingsPage.tsx`<br>• `PassengerRosterTable.tsx`<br>• `QrScannerModal.tsx`<br>• `BookingDetailPage.tsx` | `back/modules/bookings/`<br>• `bookings.routes.js`<br>• `bookings.controller.js`<br>• `bookings.service.js` | `Booking`<br>`Transaction`<br>`NotificationDeliveryLog` | • Sifarişlərin status filtri və axtarışı<br>• Tam sərnişin manifesti (FİN, pasport, borc məbləği, minik)<br>• Veb-kamera və ya əl ilə QR bilet yoxlanışı (Check-in)<br>• 30% depozit ödəyənlərə birbaşa WhatsApp ilə qalıq ödəniş linki göndərmə<br>• Rəsmi dövlət orqanları üçün sərnişin manifestinin Excel ixracı |
| **3** | **`hotel-manage`** | `modules/hotel-manage/`<br>• `vendorHotelApi.ts`<br>• `VendorHotelListPage.tsx`<br>• `VendorHotelFormPage.tsx`<br>• `RoomCalendarMatrixPage.tsx`<br>• `VendorHotelBookingsPage.tsx` | `back/modules/hotels/`<br>• `hotels.routes.js`<br>• `hotels.controller.js`<br>• `hotel-bookings.service.js` | `Hotel`<br>`RoomType`<br>`RoomAvailabilityCalendar`<br>`HotelBooking`<br>`TourHotelRecommendation` | • Otel və otaq növlərinin əlavə edilməsi (Standard, Deluxe, Suite)<br>• Çarpayı, tutum və yemək rejimi (`BB`, `HB`, `ALL_INCLUSIVE`)<br>• 30 günlük dinamik qiymət və mövcudluq təqvimi (`priceOverride`)<br>• Otaqların təmir/bağlı statusuna keçirilməsi (`isBlocked`)<br>• Turlarla çarpaz paket endirimlərinin təyini (Cross-sell 10%) |
| **4** | **`custom-tours`** | `modules/custom-tours/`<br>• `vendorCustomTourApi.ts`<br>• `VendorTenderBoardPage.tsx`<br>• `VendorMyBidsPage.tsx` | `back/modules/custom-tours/`<br>• `custom-tours.routes.js`<br>• `custom-tours.controller.js`<br>• `custom-tours.service.js` | `CustomTourRequest`<br>`CustomTourBid`<br>`CustomTourBooking` | • Müştərilərin açdığı fərdi və korporativ tender lövhəsi<br>• Marşrut, büdcə və nəqliyyat tələblərinə baxış<br>• Rəqabətli qiymət təklifi (Bid) vermə, nəqliyyat modeli göstərmə<br>• Təklifin redaktəsi və geri çəkilməsi<br>• Müştəri tərəfindən təklif qəbul edildikdə real-vaxt bildiriş |
| **5** | **`support-chat`** | `modules/support-chat/`<br>• `vendorSupportApi.ts`<br>• `VendorChatPage.tsx`<br>• `VendorTicketsPage.tsx` | `back/modules/chat/`<br>`back/modules/tickets/`<br>• `chat.routes.js`<br>• `tickets.routes.js`<br>• `WebSocket Gateway` | `Conversation`<br>`ChatMessage`<br>`SupportTicket`<br>`TicketMessage`<br>`CannedResponse` | • Müştərilərlə canlı dialoq (Mətn, şəkil və fayl əlavələri)<br>• Müştərinin mini-CRM kartı (Səfər tarixçəsi, xərclənən məbləğ, xallar)<br>• Sürətli cavab şablonları (`/salam`, `/hesab`, `/avtobus`)<br>• Rəsmi dəstək biletləri (Refund, tarix dəyişməsi, şikayət)<br>• Mübahisələrin SuperAdmin arbitrajına eskalasiyası |
| **6** | **`finance`** | `modules/finance/`<br>• `vendorFinanceApi.ts`<br>• `VendorFinancePage.tsx`<br>• `SubscriptionPage.tsx`<br>• `EscrowBreakdownModal.tsx`<br>• `BankDetailsModal.tsx`<br>• `PayoutRequestModal.tsx` | `back/modules/finance/`<br>`back/modules/subscriptions/`<br>• `finance.routes.js`<br>• `ledger.service.js`<br>• `payout.service.js`<br>• `tax.engine.js` | `Company`<br>`LedgerAccount`<br>`LedgerEntry`<br>`Payout`<br>`SubscriptionPlan`<br>`SubscriptionPayment` | • Double-Entry mühasibatlıq balansı (Mövcud vs Gözləyən vəsaitlər)<br>• Escrow modeli: Tur bitənədək bloklanan vəsaitlərin detalları<br>• Bank hesabına çıxarış (Payout) tələbi göndərmə<br>• AR Vergi qanunvericiliyinə uyğun e-Qaimə XML və PDF faktura endirmə<br>• SaaS abunəlik tarifləri (Starter, Pro, Enterprise) və komissiyalar |
| **7** | **`ads`** | `modules/ads/`<br>• `vendorAdsApi.ts`<br>• `AdsDashboardPage.tsx`<br>• `CreateAdModal.tsx`<br>• `CreatePromoModal.tsx` | `back/modules/ads/`<br>`back/modules/campaigns/`<br>• `ads.routes.js`<br>• `campaigns.routes.js` | `Ad`<br>`AdPackage`<br>`Campaign`<br>`CampaignUsage` | • Sponsorlu reklam paketləri almaq (Ana səhifə Hero, Axtarışda Top-3 Boost)<br>• Reklam KPI göstəriciləri (Baxış, kliklənmə, konversiya)<br>• Şirkətə məxsus endirim promokodları yaratma (% və ya AZN)<br>• Promokod limitləri və istifadə tarixlərinin tənzimlənməsi |
| **8** | **`guide-portal`** | `modules/guide-portal/`<br>• `guideApi.ts`<br>• `GuideToursPage.tsx`<br>• `GuideManifestPage.tsx`<br>• `CameraQrScannerModal.tsx`<br>• `OfflineSyncBanner.tsx` | `back/modules/bookings/`<br>• `bookingsController.getGuideManifest`<br>• `bookingsController.scanQrCheckIn`<br>• `bookingsController.syncOfflineCheckIns` | `Tour`<br>`User` (Guide)<br>`Booking` | • Bələdçilərə təhkim olunmuş turların mobil monitorinqi<br>• Mobil adaptiv sərnişin manifesti və birbaşa WhatsApp zəngi<br>• Avtobus minik anında kamera ilə QR biletlərin sürətli skanı<br>• Dağlıq və internetsiz zonalarda oflayn qeydiyyat və sonra sinxronizasiya |
| **9** | **`analytics`** | `modules/analytics/`<br>• `vendorAnalyticsApi.ts`<br>• `VendorAnalyticsDashboardPage.tsx` | `back/modules/analytics/`<br>`back/modules/yield-pricing/`<br>• `analytics.routes.js`<br>• `yield-pricing.routes.js` | `DynamicPriceLog`<br>`Booking`<br>`Tour` | • 7 gün x 24 saat satış istilik xəritəsi (Heatmap)<br>• Marşrut gəlirliliyi və avtobus doluluq faizləri (Load factor)<br>• Müştəri saxlanması və təkrar alış (Retention & Cohort)<br>• Smart Yield dinamik qiymət qaydaları (+10% surge, -15% last minute) |
| **10** | **`team-rbac`** | `modules/team-rbac/`<br>• `teamApi.ts`<br>• `TeamPage.tsx`<br>• `RolePermissionsMatrix.tsx`<br>• `InviteMemberModal.tsx` | `back/modules/teams/`<br>• `teams.routes.js`<br>• `teams.controller.js`<br>• `agency-role.middleware.js` | `User` (agencyRole)<br>`AuditLog` | • Agentlik əməkdaşlarının idarəsi (`OWNER`, `MANAGER`, `ACCOUNTANT`, `GUIDE`)<br>• E-poçt ilə dəvət göndərmə və şifrə sıfırlama<br>• Detallı icazələr matrisi (Maliyyə, turlar, sifarişlər üzrə səlahiyyətlər)<br>• Əməkdaşların etdiyi əməliyyatların audit jurnalı |
| **11** | **`api-keys`** | `modules/api-keys/`<br>• `apiKeysApi.ts`<br>• `ApiKeysPage.tsx`<br>• `CreateKeyModal.tsx`<br>• `ApiTestConsoleModal.tsx` | `back/modules/apikeys/`<br>• `apikeys.routes.js`<br>• `apikeys.controller.js` | `ApiKey`<br>`Webhook` | • B2B tərəfdaşlar üçün API açarları yaratma (LIVE / TEST)<br>• API icazələri (Scopes), IP Whitelist və rate limit (120 req/min)<br>• İnteraktiv API Test Konsolu (Real vaxtda sorğu simulyasiyası)<br>• Vebhukların sazlanması (`booking.created`, `booking.confirmed`) |
| **12** | **`profile`** | `modules/profile/`<br>• `vendorProfileApi.ts`<br>• `VendorProfilePage.tsx`<br>• `GeneralInfoTab.tsx`<br>• `BankingTab.tsx`<br>• `SecurityTab.tsx` | `back/modules/companies/`<br>• `companies.routes.js`<br>• `company.controller.js` | `Company`<br>`User`<br>`Session` | • Agentliyin rəsmi rekvizitləri (Ad, VÖEN, İBAN, Bank kodu, Swift)<br>• Şirkət loqosu, vitrin fotosu, təsviri və sosial media linkləri<br>• Təhlükəsizlik: Şifrə dəyişmə, aktiv sessiyalar və digər cihazlardan çıxış |
| **13** | **`dashboard`** | `modules/dashboard/`<br>• `vendorDashboardApi.ts`<br>• `DashboardPage.tsx`<br>• `RevenueChart.tsx`<br>• `RecentBookingsTable.tsx`<br>• `QuickManifestModal.tsx` | `back/modules/vendor/`<br>• `vendor.routes.js`<br>• `vendor.controller.js` | `Company`<br>`Booking`<br>`Tour` | • Real vaxt ümumi gəlir, aylıq artım tempi və bilet satışı<br>• Populyar istiqamətlər və satış bölgüsü qrafiki<br>• Əməliyyat xəbərdarlıqları ("Yaxınlaşan turlar", "Ödənilməmiş depozitlər")<br>• Sürətli manifest və hərtərəfli Excel hesabat ixracı |
| **14** | **`auth`** | `modules/auth/`<br>• `LoginPage.tsx`<br>• `RegisterPage.tsx` | `back/modules/auth/`<br>• `auth.routes.js`<br>• `auth.controller.js` | `User`<br>`Company` | • Agentlik rəhbəri üçün qeydiyyat (VÖEN, şirkət adı, əlaqə telefonu)<br>• Təhlükəsiz giriş, JWT token və avtorizasiya qoruyucuları (`RoleGuard`) |

---

## 4. Vendor və Web Funksiyalarının Tam Simmetriya (Paritet) Xəritəsi

Web tətbiqi Vendor tətbiqinin açdığı bütün imkanları istehlak edən və müştəriyə təqdim edən tərəfdir. Hər bir sistem elementinin qarşılığı aşağıdakı kimidir:

```
┌───────────────────────────────────────────┐      ┌───────────────────────────────────────────┐
│              VENDOR APP (B2B)             │      │               WEB APP (B2C)               │
├───────────────────────────────────────────┤      ├───────────────────────────────────────────┤
│ • Tur yaradır və avtobus xəritəsini qurur │ ───► │ • Turları axtarır və 2D oturacaq seçir    │
│ • Oturacaqları VIP üçün kilidləyir        │ ◄──► │ • 10 dəq canlı oturacaq kilidi (Socket)   │
│ • Smart Yield qaydası qoyur (+10% surge)  │ ───► │ • Dinamik qiymət və "Son 3 yer" təciliyyət│
│ • 30% depozit / 12 ay taksit icazəsi verir│ ───► │ • 30% depozit və Birkart/Tamkart taksiti  │
│ • WhatsApp ilə qalıq ödəniş linki göndərir│ ───► │ • /pay/balance portalında qalıq 70% ödəniş│
│ • QR oxuyucu ilə avtobusda bilet yoxlayır │ ◄─── │ • Canlı QR Vauçer və PDF bilet əldə edir  │
│ • Otel, otaq və 30 günlük təqvim idarəsi  │ ───► │ • Otel axtarışı, bron və çarpaz endirim   │
│ • Tender lövhəsində təklif (Bid) verir    │ ◄──► │ • Custom Tour Wizard ilə tender açır      │
│ • Canlı çatda müştəri CRM kartını görür   │ ◄──► │ • Floating vidcet ilə agentliklə yazışır  │
│ • Reklam paketi alır və promokod yaradır  │ ───► │ • Hero bannerləri görür, promokod işlədir │
│ • Şirkət reytinqi və rəylərini izləyir    │ ◄─── │ • Turdan sonra ulduz və rəy yazır         │
└───────────────────────────────────────────┘      └───────────────────────────────────────────┘
```

---

## 5. Web Portalında Aşkar Edilən Boşluqlar və Çaşqınlıq Riskləri

Web tətbiqi uğurla derlənir (`tsc && vite build` 0 xəta ilə bitir), lakin Vendor ilə **100% real təcrübə və funksional bərabərlik** əldə etmək üçün bu 5 kritik məqam həll olunmalıdır:

1. **Simulyasiya olunmuş SocketContext ➔ Real Socket.io**:
   * *Problem*: Web-dəki `SocketContext.tsx` daxili `Set()` vasitəsilə simulyasiya edilmişdir. Vendor tərəfi isə `vendorSocketService.ts` ilə real backend-ə qoşulub `seats:locked`, `chat:new_message`, `tender:new_request` hadisələrini dinləyir.
   * *Təsir*: Vendor bir oturacağı bloklayanda Web-dəki müştəri səhifəni yeniləməyənə qədər oturacağın bloklandığını görmür.
   * *Həll*: Web üçün `socketService.ts` yaradılmalı və real `socket.io-client` inteqrasiyası qurulmalıdır.

2. **Dinamik Smart Yield Qiymətinin Təqdimatı**:
   * *Problem*: Backend-dəki `pricing.engine.js` son dəqiqə endirimlərini və tələbat artımını hesablayır, lakin Web kataloq kartlarında köhnə/yeni qiymət və "Son 2 yer qaldı!" vizual təciliyyət nişanı daha aydın göstərilməlidir.

3. **Çarpaz Satış (Tour + Hotel Cross-Sell Checkout)**:
   * *Problem*: `TourHotelRecommendation` modeli ilə tura bağlı oteldə 10% endirim verilir. Web tur səhifəsində otel göstərilsə də, birbaşa tura əlavə edib vahid səbətlə ödəmə axını tam bağlanmalıdır.

4. **FinTech Qalıq Ödəniş və Bank Kartı BIN Tanıma**:
   * *Problem*: `BalancePaymentPage.tsx` mövcuddur, lakin WhatsApp linkindən gələn `token` parametrinin avtomatik təsdiqi və kartın ilk 6 rəqəmi yazıldıqda Birkart/Tamkart loqosunun animasiya ilə çıxması tamamlanmalıdır.

5. **Fərdi Tur Tenderi Real-Vaxt Bildirişləri**:
   * *Problem*: Müştəri tender açdıqdan sonra vendordan yeni təklif (Bid) gəldikdə ekran yenilənmədən yeni təklif səsli bildirişlə və vizual vurğu ilə təkliflər siyahısına daxil olmalıdır.

---

## 6. Web Portalın Başdan-Ayağa İcrası Üçün 7 Mərhələli Master Plan

```mermaid
gantt
    title TOURSALES Web Portalının İnkişaf Qrafiki
    dateFormat  YYYY-MM-DD
    section Faza 1: Baza İnfrastruktur & Socket
    Real Socket.io Müştərisi           :active, w1_1, 2026-10-10, 2d
    Auth & Refresh Token Sinxronu      :w1_2, 2026-10-11, 1d
    section Faza 2: Turlar & Canlı Oturacaqlar
    Kataloq & Smart Yield Nişanları    :w2_1, 2026-10-12, 2d
    Avtobus Oturacaq Kilidi (Socket)   :w2_2, 2026-10-13, 2d
    section Faza 3: FinTech & Sifariş Axını
    30% Depozit & BIN Taksit Detektoru :w3_1, 2026-10-15, 2d
    Canlı QR Vauçer & Qalıq Portalı    :w3_2, 2026-10-17, 2d
    section Faza 4: Otel & Çarpaz Satış
    Otel Kataloqu & Mövcudluq Matrisi  :w4_1, 2026-10-19, 2d
    Tour + Hotel Paket Rezervasiyası   :w4_2, 2026-10-21, 2d
    section Faza 5: Fərdi Səyahət & Tender
    Custom Tour 4 Addımlı Wizard       :w5_1, 2026-10-23, 2d
    Canlı Tender Bids Müqayisə Lövhəsi :w5_2, 2026-10-25, 2d
    section Faza 6: Çat & Dəstək & AI
    Canlı Çat Vidceti & Fayl Əlavələri :w6_1, 2026-10-27, 2d
    AI Concierge Azərbaycan NLP        :w6_2, 2026-10-29, 2d
    section Faza 7: Şəxsi Kabinet & Loyallıq
    Kabinet, Səfərlər & Loyallıq Kartı :w7_1, 2026-10-31, 2d
    Sponsorlu Bannerlər & Promokodlar  :w7_2, 2026-11-02, 1d
```

### 🔹 FAZA 1: Baza İnfrastruktur, Real Socket.io və Auth Sinxronizasiyası
* **Əsas Fayllar**:
  * `front/apps/web/src/shared/services/webSocketService.ts` (Vendor-dakı `vendorSocketService.ts` modelində real bağlantı).
  * `front/apps/web/src/shared/context/SocketContext.tsx` (Real socket otaqları: `join-tour`, `leave-tour`, `seats:locked`, `seats:released`, `chat:new_message`).
  * `front/apps/web/src/shared/context/AuthContext.tsx` (JWT avtomatik yenilənmə, 2FA yoxlanışı və navbarda loyallıq xallarının dərhal yenilənməsi).

### 🔹 FAZA 2: Tur Kataloqu, Canlı Oturacaq Kilidi və Smart Yield Təqdimatı
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/tour/pages/TourCatalogPage/TourCatalogPage.tsx`
  * `front/apps/web/src/modules/tour/pages/TourDetailsPage/TourDetailsPage.tsx`
  * `front/apps/web/src/modules/booking/components/BusSeatPicker/BusSeatPicker.tsx`
* **Görüləcək İşlər**:
  * Region, nəqliyyat növü və qiymət üzrə aktiv filtrləmə.
  * Avtobus oturacaqları matrisində (`SPRINTER`, `STANDARD_48`, `VIP_30`) yer seçildikdə `POST /tours/:id/seats/lock` göndərilməsi və 10 dəqiqəlik geri sayım taymeri.
  * Socket vasitəsilə başqa istifadəçi və ya vendor oturacaq kilidlədikdə dərhal qırmızı animasiya ilə yerin məşğul edilməsi.
  * Tur təfərrüatlarında günbəgün proqram (`ItineraryTimeline`), toplanış yeri koordinatları və təşkilatçı agentliyin kartı (`TourAgencyCard`).

### 🔹 FAZA 3: FinTech Sifariş Axını (Depozit, Taksit BIN Detektoru, Canlı QR Vauçer)
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/booking/pages/CheckoutPage/CheckoutPage.tsx`
  * `front/apps/web/src/modules/booking/components/BinDetector/BinDetector.tsx`
  * `front/apps/web/src/modules/booking/pages/VoucherPage/VoucherPage.tsx`
  * `front/apps/web/src/modules/booking/pages/BalancePaymentPage/BalancePaymentPage.tsx`
* **Görüləcək İşlər**:
  * Hər oturacaq üçün sərnişin FİN, telefon, ad və pasport məlumatları forması.
  * **Tam Ödəniş** və ya **30% İlkin Depozit** seçimi.
  * Promokod daxil etmə və ani qiymət endirimi.
  * Kart nömrəsinin ilk 6 rəqəminə görə bankın təyini (Birkart, Tamkart) və taksit aylarının hesablanması.
  * Ödəniş tamamlandıqda interaktiv **Canlı QR Vauçer** (bələdçinin skan etməsi üçün unikal token, PDF yükləmə və WhatsApp paylaşımı).
  * Depozit ödəyənlər üçün qalıq 70%-in ödənildiyi `/pay/balance/:bookingId` portalı.

### 🔹 FAZA 4: Otellər və Qonaqlama Ekosistemi
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/hotel/pages/HotelCatalogPage/HotelCatalogPage.tsx`
  * `front/apps/web/src/modules/hotel/pages/HotelDetailsPage/HotelDetailsPage.tsx`
  * `front/apps/web/src/modules/hotel/pages/HotelCheckoutPage/HotelCheckoutPage.tsx`
  * `front/apps/web/src/modules/hotel/components/TourHotelCrossSell/TourHotelCrossSell.tsx`
* **Görüləcək İşlər**:
  * Şəhər, ulduz dərəcəsi (1-5 ulduz, butik, kottec) və imkanlara (Hovuz, Spa, Wi-Fi) görə axtarış.
  * Otaq növləri, yemək planı (`BB`, `HB`, `ALL_INCLUSIVE`) və 30 günlük mövcudluq təqvimi.
  * Taksit və depozit dəstəyi ilə otel sifarişi.
  * Tur səhifəsində həmin bölgədəki partnyor otellərin 10% paket endirimi ilə səbətə birləşdirilməsi.

### 🔹 FAZA 5: Fərdi Səyahət Konstruktoru və B2B Tender Sistemi
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/custom-tour/pages/CustomTourWizardPage/CustomTourWizardPage.tsx`
  * `front/apps/web/src/modules/custom-tour/pages/CustomTourBidsPage/CustomTourBidsPage.tsx`
  * `front/apps/web/src/modules/custom-tour/pages/MyCustomToursPage/MyCustomToursPage.tsx`
* **Görüləcək İşlər**:
  * 4 addımlı sihirbaz: İstiqamət, tarixlər, iştirakçı sayı, nəqliyyat üstünlüyü (Mercedes Vito VIP, Sprinter), büdcə aralığı.
  * Tenderin bazara açılması (`POST /custom-tours/requests`).
  * Vendorlardan gələn təkliflərin (Bid) canlı lövhədə müqayisəsi (Qiymət, avtomobil təsviri, proqram).
  * Qalib təklifi qəbul edib (`acceptBid`) dərhal təhlükəsiz checkout-a keçid.

### 🔹 FAZA 6: Canlı Dəstək Çatı, Biletlər və AI Concierge
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/chat/components/FloatingChatWidget/FloatingChatWidget.tsx`
  * `front/apps/web/src/modules/ticket/pages/CustomerTicketsPage.tsx`
  * `front/apps/web/src/modules/ticket/pages/CreateTicketPage.tsx`
  * `front/apps/web/src/modules/ai-concierge/components/AiTravelConciergeModal/AiTravelConciergeModal.tsx`
* **Görüləcək İşlər**:
  * Saytın sağ küncündə üzən canlı çat vidceti (Tur konteksti ilə agentliyə yazma, fayl əlavəsi, oxunma statusu).
  * Müştəri dəstək biletləri (Refund tələbi, tarix dəyişməsi, şikayət izləməsi).
  * Azərbaycan dilində təbii dildə yazılan səyahət istəklərini (NLP) təhlil edib dərhal 3 ən uyğun tur və oteli təklif edən AI köməkçi.

### 🔹 FAZA 7: Müştəri Şəxsi Kabineti, Loyallıq və İctimai Səhifələr
* **Əsas Fayllar**:
  * `front/apps/web/src/modules/account/pages/ProfilePage/ProfilePage.tsx`
  * `front/apps/web/src/modules/account/pages/BookingHistoryPage/BookingHistoryPage.tsx`
  * `front/apps/web/src/modules/account/pages/LoyaltyPage/LoyaltyPage.tsx`
  * `front/apps/web/src/modules/account/pages/FavoritesPage/FavoritesPage.tsx`
  * `front/apps/web/src/pages/HomePage/HomePage.tsx`
* **Görüləcək İşlər**:
  * Şəxsi kabinetdə aktiv, tamamlanmış və gözləyən səfərlər, qalıq borclar və vauçerlər.
  * Loyallıq kartı: Toplanan xallar, status dərəcələri (`Bronze`, `Silver`, `Gold`, `Platinum`) və partnyor vauçerləri ilə dəyişdirilmə.
  * Ana səhifədə vendorun aldığı sponsorlu turlar (Hero banner, Spotlight) və aktiv promokodların nümayişi.
  * Bloq, FAQ, İstifadə şərtləri və Məxfilik siyasəti səhifələri.

---

## 7. Nəticə və İcra Qərarı

Vendor tətbiqi və Backend tam şəkildə analiz edilib modelləşdirilmişdir. Web tətbiqinin hər bir modulu arxasında hansı verilənlər bazası cədvəlinin, hansı API endpoint-lərinin və hansı WebSocket hadisələrinin dayandığı dəqiqləşdirilmişdir.

Bu plan rəhbər tutulduqda Web tətbiqi heç bir ziddiyyət və çaşqınlıq olmadan, ən yüksək vizual standartlarla və Vendor ilə 100% sinxron şəkildə qurulacaqdır.
