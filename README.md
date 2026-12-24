# TOURSALES — Onlayn Tur və Səyahət Rezervasiya Ekosistemi

TOURSALES — səyahətçiləri (**Web Portal**), turizm agentliklərini (**Vendor Portal**) və platforma rəhbərliyini (**SuperAdmin Portal**) bir araya gətirən çoxşaxəli, çoxicarəli (multi-tenant) B2B/B2C səyahət texnologiyaları platformasıdır. Sistem Node.js (ESM), Express, Prisma ORM və MySQL əsaslı arxa tərəf (backend) və React 19, TypeScript, Vite 6 əsaslı monorepo ön tərəf (frontend) arxitekturası üzərində qurulmuşdur.

---

## Əsas Funksionallıqlar və Modullar

### 1. Müştəri Portalı (Web) & Kataloq
- **Daxili və Xarici Turlar:** Çoxölçülü filtrlər (regionlar, ölkələr, qiymət, müddət, nəqliyyat növü, paket seçimləri).
- **Daxili Tur Paketləri & Marşrut Xəritəsi:** Ekonom/Standart/Full tipli çoxlu paketlər, Azərbaycan regionlarının ardıcıl seçimi və interaktiv marşrut xəritəsi.
- **Xarici Tur Planlaması:** Çoxölkəli turlar, gediş/dönüş/əlavə uçuş reysləri, otel kateqoriyaları üzrə qiymətləndirmə, şəhərlərarası transferlər və avtomatik xronoloji marşrut icmalı.
- **İnteraktiv Avtobus Oturacaq Seçimi:** Real vaxtda vizual oturacaq planı, mutex kilidləmə və xidməti/bloklu oturacaqların avtomatik nəzərə alınması.
- **Fərdi Tur & Tender Masası:** Müştərinin fərdi tur sorğusu göndərməsi və anonimləşdirilmiş tender təkliflərini müqayisə edərək seçməsi.
- **Promokodlar, Sevimlilər & Rəylər:** Promokod tətbiqi, Wishlist sinxronizasiyası, tamamlanmış turlara rəy və ulduz qiymətləndirməsi.
- **Loyallıq Proqramı:** Xoş gəldin xalları, status səviyyələri (Bronze → Platinum) və partnyor mükafat vauçerləri.

### 2. Sifariş, Ödəniş & QR Minik Sistemi
- **Sifariş və Sərnişin Manifesti:** Daxili turlarda FİN / təcili əlaqə / qeyd, xarici turlarda pasport / doğum tarixi / cinsiyyət məlumatlarının toplanması.
- **Ödəniş & İdempotent Vebhuklar:** Kart, bank inteqrasiyası və cüzdan ödənişləri, təkrar tranzaksiya qoruması (`SKIPPED_DUPLICATE`) və anlıq vendor balans hesablaşması.
- **Kriptoqrafik QR Vauçer & Bələdçi Minik Portalı:** HMAC-SHA256 əsaslı bilet doğrulama, tur-spesifik QR skan, sərnişin-sərnişin "Mindir / Geri al" nəzarəti və vaxta bağlı ləğv/geri ödəniş kalkulyasiyası.

### 3. Real Vaxt Çat & Dəstək Bilet Mərkəzi
- **Müştəri-Agentlik Çatı (Socket.IO):** "1 agentlik = 1 söhbət" arxitekturası, ayrı tender yazışmaları, şəkil/fayl göndərişi, "oxundu" bildirişləri, hazır cavablar və təhlükəsizlik məxfiliyi.
- **Dəstək Mərkəzi (Web, Vendor, SuperAdmin):** Şöbələr üzrə müraciət biletləri, SLA vaxt nəzarəti, daxili qeydlər, agentlikdən sorğu bağlama, geri ödəniş təklifi/təsdiqi və tam audit jurnalı.

### 4. Tərəfdaş Kabineti (Vendor Portal) & RBAC
- **Turların İdarəsi:** Nəqliyyat kataloqu və oturacaq bloklanması ilə avtomatik yer sayı sinxronizasiyası, çoxtarixli təqvim üzərindən çıxışların yaradılması.
- **Komanda & Giriş İcazələri (Eurotech Dəvət Linki Axını):** `OWNER`, `MANAGER`, `ACCOUNTANT`, `GUIDE` rolları; yalnız e-poçt və rol seçilməklə `/vendor/join?token=...` dəvət linkinin generasiyası, əməkdaşın öz ad, telefon və şifrəsini təyin edərək qoşulması, gözləyən dəvətlərin yenilənməsi/ləğvi və 2FA (TOTP) qoruması.
- **Maliyyə, Abunəliklər & Reklamlar:** Cüzdan artırma (Wallet Top-Up), e-Qaimə / Admin təsdiqi ilə abunəlik yenilənməsi, plan limitləri/komissiya qaydaları, vahid reklam paketi və kampaniya analitikası.

### 5. SuperAdmin Portalı
- Agentlik və istifadəçi idarəetməsi, tur/rezervasiya detallı nəzarəti, abunəlik planları & qaimə təsdiqləri, reklam moderasiyası, maliyyə auditi, Support Mərkəzi və şikayət/çat monitorinqi.

---

## Texnologiya Yığını

### Backend (`/back`)
- **Platforma:** Node.js (ESM), Express.js
- **Verilənlər Bazası & ORM:** MySQL 8+, Prisma ORM
- **Real Vaxt & Növbələr:** Socket.IO, Node-Cron
- **Təhlükəsizlik & Sənədlər:** JWT, Refresh Token Sessions, Bcrypt, 2FA TOTP (`otplib`), HMAC-SHA256, Multer, PDFKit, ExcelJS, QRCode, Nodemailer

### Frontend (`/front`)
- **Monorepo:** npm Workspaces (`apps/web`, `apps/vendor`, `apps/admin`, `packages/types`, `packages/ui`)
- **Əsas Kitabxanalar:** React 19, TypeScript 5.7, Vite 6, React Router DOM v7
- **Şəbəkə & Real Vaxt:** Axios (token yeniləmə interceptorları ilə), Socket.IO Client
- **UI & İkonlar:** Lucide React, Vanilla CSS & Design Tokens

---

## Layihənin Qovluq Strukturu

```text
TOURSALES/
├── back/
│   ├── config/             # Mühit dəyişənləri (env), Prisma DB, regionlar, ölkələr, nəqliyyat kataloqu
│   ├── core/               # ApiError və ümumi backend utilitləri
│   ├── middlewares/        # Auth, Role, Agency-Role RBAC və təhlükəsizlik middleware-ləri
│   ├── modules/            # auth, tours, bookings, payments, finance, subscriptions, teams, chat, tickets, ads, superadmin və s.
│   ├── prisma/             # schema.prisma və baza strukturu
│   └── scripts/            # Seed, miqrasiya və test skriptləri
│
└── front/
    ├── apps/
    │   ├── web/            # Müştəri veb portalı (/)
    │   ├── vendor/         # Turizm agentliyi idarəetmə portalı (/vendor/)
    │   └── admin/          # SuperAdmin idarəetmə portalı (/admin/)
    ├── packages/
    │   ├── types/          # Paylaşılan TypeScript tipləri (@toursales/types)
    │   └── ui/             # Paylaşılan UI komponentləri (@toursales/ui)
    └── scripts/            # Vahid monorepo dev serveri (dev.js)
```

---

## Quraşdırma və İşə Salma

### Tələblər
- Node.js (v18+ / v22 tövsiyə olunur)
- MySQL Server (v8.0+)
- npm

### 1. Backend Quraşdırılması

```bash
cd back
npm install

# .env faylını konfiqurasiya edin (DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET və s.)
npx prisma db push
npx prisma generate

# İlkin admin / baza məlumatlarını yaratmaq üçün (lazım olduqda):
npm run seed:admin

# Backend serverini işə salın (Port 5000)
npm run dev
```

### 2. Frontend Monorepo Quraşdırılması

```bash
cd front
npm install

# Bütün portalları vahid dev serverdə başladın (Port 5173):
# - Web Portal:    http://localhost:5173/
# - Vendor Portal: http://localhost:5173/vendor/
# - Admin Portal:  http://localhost:5173/admin/
npm run dev
```

---

## Yoxlama və Build

```bash
# Bütün workspace-lər üzrə TypeScript yoxlanışı
cd front
npm run typecheck

# İstehsalat buildi (admin, vendor, web)
npm run build
```

---

## Əlaqə və Dəstək

- **Platforma:** TOURSALES
- **Dəstək Xətti:** +994 (77) 599 00 95
- **WhatsApp:** https://wa.me/994775990095
