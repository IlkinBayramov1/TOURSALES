import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import crypto from 'crypto';
import env from '../config/env.js';
import { formatFlightDurationAz } from '../config/foreignCountries.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
  'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
];

function formatAzDate(d) {
  if (!d) return '';
  const date = new Date(d);
  if (isNaN(date.getTime())) return '';
  return `${date.getDate()} ${AZ_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function resolveFonts() {
  const assetsDir = path.resolve(__dirname, '../assets/fonts');
  const candidatesRegular = [
    path.join(assetsDir, 'Arial.ttf'),
    'C:/Windows/Fonts/arial.ttf',
    'C:\\Windows\\Fonts\\arial.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
  ];
  const candidatesBold = [
    path.join(assetsDir, 'Arial-Bold.ttf'),
    'C:/Windows/Fonts/arialbd.ttf',
    'C:\\Windows\\Fonts\\arialbd.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  ];

  const regular = candidatesRegular.find((p) => fs.existsSync(p)) || null;
  const bold = candidatesBold.find((p) => fs.existsSync(p)) || null;

  return { regular, bold };
}

function getApiBaseUrl() {
  const base = env.API_BASE_URL || process.env.API_BASE_URL || `http://localhost:${env.PORT || 5000}`;
  return String(base).replace(/\/+$/, '');
}

function parsePackageInclusions(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      list = [];
    }
  }
  return list
    .map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim()))
    .filter(Boolean);
}

function parseTourFlightDetails(raw) {
  if (!raw) return null;
  let obj = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      obj = JSON.parse(trimmed);
      if (typeof obj === 'string') {
        obj = JSON.parse(obj);
      }
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  return obj;
}

function parseTourIntercityTransfers(raw) {
  if (!raw) return [];
  let list = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
      if (typeof list === 'string') {
        list = JSON.parse(list);
      }
    } catch {
      return [];
    }
  }
  return Array.isArray(list) ? list.filter((t) => t && typeof t === 'object') : [];
}

function formatFlightSegmentLine(seg) {
  if (!seg || typeof seg !== 'object') return '';
  const airline = String(seg.airline || '').trim();
  const flightNo = String(seg.flightNumber || '').trim();
  const airlinePart = [airline, flightNo].filter(Boolean).join(' ');
  const datePart = String(seg.departureDate || '').trim();
  const depTime = String(seg.departureTime || '').trim();
  const arrTime = String(seg.arrivalTime || '').trim();
  const timePart = depTime && arrTime ? `${depTime} → ${arrTime}` : (depTime || arrTime || '');
  const durPart = Number(seg.durationMinutes) > 0 ? formatFlightDurationAz(seg.durationMinutes) : '';
  const schedulePart = [datePart, timePart].filter(Boolean).join(' ');
  const metaParts = [schedulePart, durPart].filter(Boolean).join(', ');
  if (airlinePart && metaParts) return `${airlinePart} (${metaParts})`;
  return airlinePart || metaParts;
}

export class PDFGenerator {
  static generateSignedToken(bookingId) {
    const secret = env.JWT_SECRET || 'toursales_voucher_secret_key';
    const hmac = crypto.createHmac('sha256', secret).update(String(bookingId)).digest('hex');
    return `${bookingId}.${hmac}`;
  }

  static generateHMAC(bookingId) {
    const secret = env.JWT_SECRET || 'toursales_voucher_secret_key';
    return crypto.createHmac('sha256', secret).update(String(bookingId)).digest('hex');
  }

  static async generateVoucherPDF(booking) {
    return new Promise(async (resolve, reject) => {
      try {
        const { regular, bold } = resolveFonts();
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          autoFirstPage: true,
          info: {
            Title: `Vauçer - ${booking.id}`,
            Author: 'TOURSALES Enterprise',
          }
        });

        doc.on('error', reject);

        if (regular) doc.registerFont('AppRegular', regular);
        if (bold) doc.registerFont('AppBold', bold);

        const regularFont = regular ? 'AppRegular' : 'Helvetica';
        const boldFont = bold ? 'AppBold' : 'Helvetica-Bold';
        doc.font(regularFont);

        const buffers = [];
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));

        const pageWidth = 595.28;
        const margin = 36;
        const contentWidth = pageWidth - (margin * 2);

        const drawFooter = () => {
          doc.moveTo(margin, 800).lineTo(margin + contentWidth, 800).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
          doc.font(regularFont).fontSize(7.5).fillColor('#94A3B8')
            .text('TOURSALES Azərbaycan — Rəsmi Turizm Ekosistemi | support@toursales.az | www.toursales.az', margin, 808, { align: 'center', width: contentWidth });
        };

        // --- 1. HEADER (Dark Navy Top Bar) ---
        doc.rect(margin, 36, contentWidth, 64).fill('#0F172A');

        doc.font(boldFont).fontSize(20).fillColor('#FFFFFF')
          .text('TOURSALES', margin + 18, 48);

        doc.font(regularFont).fontSize(9).fillColor('#94A3B8')
          .text('RƏSMİ ELEKTRON SƏYAHƏT VAUÇERİ (TRAVEL VOUCHER)', margin + 18, 72);

        doc.font(boldFont).fontSize(14).fillColor('#93C5FD')
          .text(`BİLET: ${booking.id}`, margin, 52, { width: contentWidth - 18, align: 'right' });

        const formattedGenDate = formatAzDate(booking.bookingDate || booking.createdAt || new Date());
        doc.font(regularFont).fontSize(8.5).fillColor('#94A3B8')
          .text(`Tarix: ${formattedGenDate}`, margin, 72, { width: contentWidth - 18, align: 'right' });

        // --- 2. STATUS & VERIFICATION BADGE BAR ---
        let curY = 110;
        const isPaid = booking.paymentStatus === 'PAID';
        const isPartiallyPaid = booking.paymentStatus === 'PARTIALLY_PAID' || (booking.paymentType === 'DEPOSIT' && !isPaid && Number(booking.paidAmount || 0) > 0);
        const isCancelled = booking.status === 'CANCELLED';

        const badgeColor = isCancelled ? '#FEF2F2' : (isPaid ? '#ECFDF5' : '#FFFBEB');
        const badgeTextColor = isCancelled ? '#991B1B' : (isPaid ? '#065F46' : '#92400E');
        const badgeBorder = isCancelled ? '#FECACA' : (isPaid ? '#A7F3D0' : '#FDE68A');

        const statusLabel = isCancelled
          ? 'STATUS: LƏĞV EDİLİB'
          : isPaid
            ? 'STATUS: TƏSDİQLƏNİB (TAM ÖDƏNİLİB)'
            : isPartiallyPaid
              ? 'STATUS: QİSMƏN ÖDƏNİLİB (DEPOZİT)'
              : 'STATUS: ÖDƏNİŞ GÖZLƏNİLİR';

        doc.roundedRect(margin, curY, contentWidth, 26, 4)
          .fillAndStroke(badgeColor, badgeBorder);

        doc.font(boldFont).fontSize(9.5).fillColor(badgeTextColor)
          .text(statusLabel, margin + 12, curY + 7);

        doc.font(regularFont).fontSize(8.5).fillColor('#64748B')
          .text('HMAC-SHA256 Rəqəmsal Qorunma Şifrəsi', margin, curY + 8, { width: contentWidth - 12, align: 'right' });

        // --- 3. TUR MƏLUMATLARI (TOUR DETAILS BOX) ---
        curY = 146;
        const isForeign = booking.tour?.type === 'FOREIGN';
        const foreignFlightDetails = isForeign ? parseTourFlightDetails(booking.tour?.flightDetails) : null;
        const foreignTransfers = isForeign ? parseTourIntercityTransfers(booking.tour?.intercityTransfers) : [];
        const foreignAirport = isForeign && booking.tour?.meetingPointAddress
          ? String(booking.tour.meetingPointAddress).trim()
          : '';
        const hasExtraForeignAirportRow = Boolean(
          isForeign && foreignFlightDetails?.outbound && foreignFlightDetails?.return && foreignAirport
        );
        const hasTransfersRow = isForeign && foreignTransfers.length > 0;

        const pkgName = booking.packageName && String(booking.packageName).trim()
          ? String(booking.packageName).trim()
          : null;
        const pkgInclusions = pkgName ? parsePackageInclusions(booking.packageInclusions) : [];
        const MAX_PDF_INCLUSIONS = 6;
        const visibleInclusions = pkgInclusions.slice(0, MAX_PDF_INCLUSIONS);
        const extraInclusionsCount = Math.max(0, pkgInclusions.length - MAX_PDF_INCLUSIONS);
        const inclusionRows = visibleInclusions.length > 0 ? Math.ceil(visibleInclusions.length / 2) : 0;
        const extraForeignHeight = (hasExtraForeignAirportRow || hasTransfersRow) ? 22 : 0;
        const tourBoxHeight = (pkgName
          ? (inclusionRows > 0 ? 142 + (inclusionRows * 13) + 10 : 151)
          : 126) + extraForeignHeight;

        doc.roundedRect(margin, curY, contentWidth, tourBoxHeight, 6)
          .fillAndStroke('#F8FAFC', '#E2E8F0');

        const tourTitle = booking.tour?.title || 'Səyahət Turu';
        const companyName = booking.company?.name || booking.tour?.company?.name || 'TOURSALES Partnyoru';
        const companyPhone = booking.company?.phoneNumber || booking.tour?.company?.phoneNumber || '-';

        doc.font(boldFont).fontSize(13).fillColor('#0F172A')
          .text(tourTitle, margin + 16, curY + 12, { width: contentWidth - 32 });

        doc.font(regularFont).fontSize(9).fillColor('#64748B')
          .text(`Təşkilatçı Agentlik: ${companyName} | Əlaqə: ${companyPhone}`, margin + 16, curY + 28);

        doc.moveTo(margin + 16, curY + 42).lineTo(margin + contentWidth - 16, curY + 42)
          .strokeColor('#E2E8F0').lineWidth(0.8).stroke();

        const col1X = margin + 16;
        const col2X = margin + (contentWidth / 2) + 8;
        const infoRowY1 = curY + 50;
        const infoRowY2 = curY + 72;
        const infoRowY3 = curY + 94;
        const infoRowY4 = curY + 116;

        const tourStartDateFormatted = formatAzDate(booking.tour?.startDate);
        const tourEndDateFormatted = formatAzDate(booking.tour?.endDate);
        const dateRangeStr = tourStartDateFormatted
          ? (tourEndDateFormatted && tourEndDateFormatted !== tourStartDateFormatted
            ? `${tourStartDateFormatted} - ${tourEndDateFormatted}`
            : tourStartDateFormatted)
          : 'Təyin edilməyib';

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Tur Tarixi:', col1X, infoRowY1);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A').text(dateRangeStr, col1X + 70, infoRowY1);

        if (isForeign) {
          if (foreignFlightDetails?.outbound) {
            const outboundText = formatFlightSegmentLine(foreignFlightDetails.outbound);
            doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Gediş:', col1X, infoRowY2);
            doc.font(regularFont).fontSize(8.0).fillColor('#0F172A')
              .text(outboundText, col1X + 42, infoRowY2, { width: 215 });

            if (foreignFlightDetails.return) {
              const returnText = formatFlightSegmentLine(foreignFlightDetails.return);
              doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Dönüş:', col1X, infoRowY3);
              doc.font(regularFont).fontSize(8.0).fillColor('#0F172A')
                .text(returnText, col1X + 42, infoRowY3, { width: 215 });

              if (foreignAirport) {
                doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Aeroport:', col1X, infoRowY4);
                doc.font(regularFont).fontSize(8.5).fillColor('#0F172A')
                  .text(foreignAirport, col1X + 55, infoRowY4, { width: 200 });
              }
            } else if (foreignAirport) {
              doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Aeroport:', col1X, infoRowY3);
              doc.font(regularFont).fontSize(8.5).fillColor('#0F172A')
                .text(foreignAirport, col1X + 55, infoRowY3, { width: 200 });
            }
          } else {
            doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Toplanış / Uçuş:', col1X, infoRowY2);
            doc.font(regularFont).fontSize(9.5).fillColor('#0F172A').text('Uçuşdan 3 saat əvvəl (Terminal 1)', col1X + 75, infoRowY2);

            if (foreignFlightDetails?.return) {
              const returnText = formatFlightSegmentLine(foreignFlightDetails.return);
              doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Dönüş:', col1X, infoRowY3);
              doc.font(regularFont).fontSize(8.0).fillColor('#0F172A')
                .text(returnText, col1X + 42, infoRowY3, { width: 215 });
            } else if (foreignAirport) {
              doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Aeroport:', col1X, infoRowY3);
              doc.font(regularFont).fontSize(8.5).fillColor('#0F172A').text(foreignAirport, col1X + 75, infoRowY3, { width: 180 });
            }
          }

          const seatsDisplay = `${booking.seats} nəfərlik bilet`;
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Sərnişin Sayı:', col2X, infoRowY1);
          doc.font(boldFont).fontSize(9.5).fillColor('#1D4ED8').text(seatsDisplay, col2X + 75, infoRowY1);

          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Aviabilet:', col2X, infoRowY2);
          doc.font(regularFont).fontSize(9.0).fillColor('#0F172A').text(booking.tour?.flightIncluded ? 'Aviabilet daxildir' : 'Proqrama əsasən', col2X + 85, infoRowY2);

          const hotelDisplay = booking.packageName && String(booking.packageName).trim()
            ? String(booking.packageName).trim()
            : (booking.tour?.hotelName
              ? `${booking.tour.hotelName}${booking.tour.hotelCategory ? ` (${booking.tour.hotelCategory})` : ''}`
              : 'Təyin edilməyib');
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Otel & Yerləşmə:', col2X, infoRowY3);
          doc.font(regularFont).fontSize(8.5).fillColor('#0F172A').text(hotelDisplay, col2X + 85, infoRowY3, { width: 160 });

          if (hasTransfersRow) {
            const firstTr = foreignTransfers[0];
            const routeText = [firstTr.fromLocation, firstTr.toLocation].filter(Boolean).join(' → ');
            const transferSummary = foreignTransfers.length === 1 && routeText
              ? `${routeText}${firstTr.transferDate ? ` (${firstTr.transferDate})` : ''}`
              : `${foreignTransfers.length} marşrut${routeText ? ` (${routeText}, ...)` : ''}`;
            doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Transferlər:', col2X, infoRowY4);
            doc.font(regularFont).fontSize(8.0).fillColor('#0F172A').text(transferSummary, col2X + 62, infoRowY4, { width: 183, lineBreak: false });
          }
        } else {
          const departureTimeStr = booking.tour?.startDate
            ? new Date(booking.tour.startDate).toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' })
            : 'Təyin edilməyib';
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Çıxış Saatı:', col1X, infoRowY2);
          doc.font(regularFont).fontSize(9.5).fillColor('#0F172A').text(departureTimeStr, col1X + 70, infoRowY2);

          const meetingPoint = booking.tour?.meetingPointAddress || booking.tour?.meetingPoint || 'Təyin edilməyib';
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Toplanış Yeri:', col1X, infoRowY3);
          doc.font(regularFont).fontSize(8.5).fillColor('#0F172A').text(meetingPoint, col1X + 70, infoRowY3, { width: 180 });

          const seatsDisplay = booking.busSeatNumber
            ? `Yer №: ${booking.busSeatNumber} (${booking.seats} nəfər)`
            : `${booking.seats} nəfərlik yer`;

          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Oturacaqlar:', col2X, infoRowY1);
          doc.font(boldFont).fontSize(9.5).fillColor('#1D4ED8').text(seatsDisplay, col2X + 70, infoRowY1);

          const busPlate = booking.tour?.busPlateNumber || 'Təyin edilməyib';
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Avtobus Qeydiyyatı:', col2X, infoRowY2);
          doc.font(regularFont).fontSize(9.5).fillColor('#0F172A').text(busPlate, col2X + 90, infoRowY2);

          const driverDisplay = booking.tour?.driverName
            ? (booking.tour?.driverPhone ? `${booking.tour.driverName} (${booking.tour.driverPhone})` : booking.tour.driverName)
            : 'Təyin edilməyib';
          doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Sürücü və Əlaqə:', col2X, infoRowY3);
          doc.font(regularFont).fontSize(9.0).fillColor('#0F172A').text(driverDisplay, col2X + 90, infoRowY3, { width: 155 });
        }

        if (pkgName) {
          const pkgDividerY = curY + 118 + extraForeignHeight;
          const pkgTitleY = curY + 125 + extraForeignHeight;
          doc.moveTo(margin + 16, pkgDividerY).lineTo(margin + contentWidth - 16, pkgDividerY)
            .strokeColor('#E2E8F0').lineWidth(0.8).stroke();

          const pkgLabel = pkgName.length > 48 ? `${pkgName.slice(0, 45)}...` : pkgName;
          const pkgPrefix = isForeign ? 'Seçilmiş Otel' : 'Paket';
          doc.font(boldFont).fontSize(9.5).fillColor('#1D4ED8')
            .text(`${pkgPrefix}: ${pkgLabel}`, col1X, pkgTitleY, {
              width: extraInclusionsCount > 0 ? contentWidth - 150 : contentWidth - 32,
              lineBreak: false
            });

          if (extraInclusionsCount > 0) {
            doc.font(regularFont).fontSize(8).fillColor('#64748B')
              .text(`+${extraInclusionsCount} əlavə xidmət`, margin, pkgTitleY + 1, {
                width: contentWidth - 16,
                align: 'right',
                lineBreak: false
              });
          }

          if (visibleInclusions.length > 0) {
            const incStartY = curY + 142 + extraForeignHeight;
            const incColWidth = (contentWidth - 40) / 2;
            visibleInclusions.forEach((inc, idx) => {
              const rowIdx = Math.floor(idx / 2);
              const colIdx = idx % 2;
              const x = colIdx === 0 ? col1X : col2X;
              const y = incStartY + (rowIdx * 13);
              const safeInc = inc.length > 42 ? `${inc.slice(0, 39)}...` : inc;
              doc.font(regularFont).fontSize(8).fillColor('#334155')
                .text(`• ${safeInc}`, x, y, { width: incColWidth, lineBreak: false });
            });
          }
        }

        // --- 4. SƏRNİŞİN MANİFESTİ (PASSENGER MANIFEST TABLE WITH MULTI-PAGE PAGINATION) ---
        curY = curY + tourBoxHeight + 12;
        doc.font(boldFont).fontSize(11).fillColor('#0F172A')
          .text('Sərnişin Manifesti və Qeydiyyat Məlumatları', margin, curY);

        const drawManifestHeader = (y) => {
          doc.rect(margin, y, contentWidth, 20).fill('#F1F5F9');
          doc.font(boldFont).fontSize(8).fillColor('#475569');
          if (isForeign) {
            doc.text('№', margin + 8, y + 6);
            doc.text('Sərnişin (Ad və Soyad)', margin + 35, y + 6);
            doc.text('Xarici Pasport №', margin + 195, y + 6);
            doc.text('Doğum Tarixi', margin + 310, y + 6);
            doc.text('Əlaqə Nömrəsi', margin + 395, y + 6);
            doc.text('Status', margin + 475, y + 6);
          } else {
            doc.text('Oturacaq', margin + 8, y + 6);
            doc.text('Sərnişin (Ad və Soyad)', margin + 65, y + 6);
            doc.text('FİN / Ş.V. Nömrəsi', margin + 225, y + 6);
            doc.text('Əlaqə Nömrəsi', margin + 340, y + 6);
            doc.text('Bilet Statusu', margin + 445, y + 6);
          }
        };

        curY += 16;
        drawManifestHeader(curY);
        curY += 20;

        let passengers = [];
        if (booking.passengersData) {
          try {
            passengers = typeof booking.passengersData === 'string'
              ? JSON.parse(booking.passengersData)
              : booking.passengersData;
          } catch {
            passengers = [];
          }
        }

        if (!Array.isArray(passengers) || passengers.length === 0) {
          passengers = [{
            seatNumber: booking.busSeatNumber || 1,
            fullName: `${booking.passengerName || 'Müştəri'} ${booking.passengerSurname || ''}`.trim(),
            finCode: booking.passengerPassport || '-',
            passportNumber: booking.passengerPassport || '-',
            phone: booking.contactNumber || '-'
          }];
        }

        const rowStatusText = isCancelled ? 'Ləğv edilib' : (isPaid ? 'Təsdiqlənib' : (isPartiallyPaid ? 'Qismən ödənilib' : 'Gözləmədə'));

        passengers.forEach((p, idx) => {
          // Paginate before footer zone if many passengers (>10)
          if (curY + 24 > 770) {
            drawFooter();
            doc.addPage();
            curY = 48;
            doc.font(boldFont).fontSize(10).fillColor('#0F172A')
              .text(`Sərnişin Manifesti (Davamı) — Bilet: ${booking.id}`, margin, curY);
            curY += 18;
            drawManifestHeader(curY);
            curY += 20;
          }

          const rowBg = idx % 2 === 0 ? '#FFFFFF' : '#FAFAFA';
          doc.rect(margin, curY, contentWidth, 20).fill(rowBg);
          doc.rect(margin, curY, contentWidth, 20).strokeColor('#E2E8F0').lineWidth(0.5).stroke();

          if (isForeign) {
            doc.font(boldFont).fontSize(8.5).fillColor('#1D4ED8')
              .text(`${idx + 1}`, margin + 8, curY + 5);

            doc.font(regularFont).fontSize(8.5).fillColor('#1E293B')
              .text(p.fullName || `${booking.passengerName} ${booking.passengerSurname}`, margin + 35, curY + 5, { width: 155 });

            doc.font(boldFont).fontSize(8.5).fillColor('#0F172A')
              .text(p.passportNumber || p.finCode || booking.passengerPassport || '-', margin + 195, curY + 5);

            doc.font(regularFont).fontSize(8.5).fillColor('#475569')
              .text(p.birthDate || '-', margin + 310, curY + 5);

            doc.font(regularFont).fontSize(8.5).fillColor('#1E293B')
              .text(p.phone || booking.contactNumber || '-', margin + 395, curY + 5);

            doc.font(boldFont).fontSize(8.0).fillColor(isPaid ? '#059669' : '#B45309')
              .text(rowStatusText, margin + 475, curY + 5);
          } else {
            doc.font(boldFont).fontSize(8.5).fillColor('#1D4ED8')
              .text(`Yer ${p.seatNumber || (idx + 1)}`, margin + 8, curY + 5);

            doc.font(regularFont).fontSize(8.5).fillColor('#1E293B')
              .text(p.fullName || `${booking.passengerName} ${booking.passengerSurname}`, margin + 65, curY + 5, { width: 155 });

            doc.font(regularFont).fontSize(8.5).fillColor('#1E293B')
              .text(p.finCode || p.idNumber || p.passportNumber || booking.passengerPassport || '-', margin + 225, curY + 5);

            doc.font(regularFont).fontSize(8.5).fillColor('#1E293B')
              .text(p.phone || booking.contactNumber || '-', margin + 340, curY + 5);

            doc.font(regularFont).fontSize(8.0).fillColor(isPaid ? '#059669' : '#B45309')
              .text(rowStatusText, margin + 445, curY + 5);
          }

          curY += 20;
        });

        // Ensure Payment Summary + QR + Rules (~240pt) fit cleanly before footer (y=800)
        if (curY + 245 > 785) {
          drawFooter();
          doc.addPage();
          curY = 48;
        }

        // --- 5. ÖDƏNİŞ VƏ MALİYYƏ XÜLASƏSİ ---
        curY += 12;
        doc.roundedRect(margin, curY, contentWidth, 54, 5)
          .fillAndStroke('#F0FDF4', '#BBF7D0');

        const payCol1 = margin + 16;
        const payCol2 = margin + (contentWidth / 3) + 10;
        const payCol3 = margin + (2 * (contentWidth / 3)) + 10;

        const totalAmt = Number(booking.totalAmount || 0).toFixed(2);
        const paidAmt = Number(booking.paidAmount || 0).toFixed(2);
        const remAmt = Number(booking.remainingAmount !== undefined && booking.remainingAmount !== null
          ? booking.remainingAmount
          : Math.max(0, Number(booking.totalAmount || 0) - Number(booking.paidAmount || 0))).toFixed(2);

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Ümumi Tur Dəyəri:', payCol1, curY + 10);
        doc.font(boldFont).fontSize(13).fillColor('#166534').text(`${totalAmt} AZN`, payCol1, curY + 24);

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Ödənilən Məbləğ:', payCol2, curY + 10);
        doc.font(boldFont).fontSize(12).fillColor('#166534')
          .text(`${paidAmt} AZN (${booking.paymentType === 'DEPOSIT' ? 'Depozit' : 'Tam'})`, payCol2, curY + 24);

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Qalıq Öhdəlik:', payCol3, curY + 10);
        doc.font(boldFont).fontSize(13).fillColor(Number(remAmt) > 0 ? '#B91C1C' : '#166534')
          .text(`${remAmt} AZN`, payCol3, curY + 24);

        // --- 6. QR KOD VƏ VERİFİKASİYA BLOKU ---
        curY += 66;

        const signedToken = this.generateSignedToken(booking.id);
        const verifyUrl = `${getApiBaseUrl()}/api/v1/vouchers/${encodeURIComponent(signedToken)}/verify?bookingId=${encodeURIComponent(booking.id)}`;
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 140 });
        const base64Data = qrDataUrl.replace(/^data:image\/png;base64,/, '');
        const qrBuffer = Buffer.from(base64Data, 'base64');

        doc.roundedRect(margin, curY, 96, 96, 4).fillAndStroke('#FFFFFF', '#CBD5E1');
        doc.image(qrBuffer, margin + 4, curY + 4, { width: 88, height: 88 });

        const qrTextX = margin + 110;
        doc.font(boldFont).fontSize(10).fillColor('#0F172A')
          .text('Canlı Elektron Doğrulama və Sürətli Qeydiyyat (Check-in)', qrTextX, curY + 4);

        doc.font(regularFont).fontSize(8).fillColor('#475569')
          .text('Avtobusa minik və ya qeydiyyat zamanı bu QR kodu bələdçiyə təqdim edin. QR kod biletinizin orijinallığını TOURSALES təhlükəsizlik bazasında doğrulayır.', qrTextX, curY + 20, { width: contentWidth - 110 });

        doc.font(boldFont).fontSize(8).fillColor('#0F172A')
          .text('Kriptoqrafik Təsdiq Kodu:', qrTextX, curY + 54);

        doc.font(regularFont).fontSize(7.5).fillColor('#64748B')
          .text(`HMAC-SHA256: ${signedToken.split('.')[1].substring(0, 36)}...`, qrTextX, curY + 68);

        // --- 7. MÜHÜM TƏLİMATLAR VƏ QAYDALAR ---
        curY += 108;
        doc.roundedRect(margin, curY, contentWidth, 54, 4).fill('#F8FAFC');
        doc.font(boldFont).fontSize(8).fillColor('#0F172A')
          .text('Sərnişin üçün Vacib Qaydalar və Qeydlər:', margin + 10, curY + 8);

        doc.font(regularFont).fontSize(7.5).fillColor('#64748B')
          .text('1. Zəhmət olmasa toplanış vaxtından ən azı 15 dəqiqə əvvəl qeyd olunan toplanış yerində hazır olun.', margin + 10, curY + 20)
          .text('2. Şəxsiyyəti təsdiq edən sənədi (Şəxsiyyət vəsiqəsi və ya Xarici pasport) səyahət zamanı özünüzlə daşımağınız mütləqdir.', margin + 10, curY + 31)
          .text('3. Fors-major hallar və hava şəraiti ilə əlaqədar proqramda təşkilatçı tərəfindən təhlükəsizlik məqsədilə dəyişiklik edilə bilər.', margin + 10, curY + 42);

        // --- 8. FOOTER ---
        drawFooter();

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  static async generateHotelVoucherPDF(hotelBooking) {
    return new Promise(async (resolve, reject) => {
      try {
        const { regular, bold } = resolveFonts();
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          autoFirstPage: true,
          info: {
            Title: `Otel Vauçeri - ${hotelBooking.bookingNumber || hotelBooking.id}`,
            Author: 'TOURSALES Enterprise',
          }
        });

        doc.on('error', reject);

        if (regular) doc.registerFont('AppRegular', regular);
        if (bold) doc.registerFont('AppBold', bold);

        const regularFont = regular ? 'AppRegular' : 'Helvetica';
        const boldFont = bold ? 'AppBold' : 'Helvetica-Bold';
        doc.font(regularFont);

        const buffers = [];
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));

        const pageWidth = 595.28;
        const margin = 36;
        const contentWidth = pageWidth - (margin * 2);

        // Header
        doc.rect(margin, 36, contentWidth, 64).fill('#0F172A');
        doc.font(boldFont).fontSize(20).fillColor('#FFFFFF').text('TOURSALES', margin + 18, 48);
        doc.font(regularFont).fontSize(9).fillColor('#94A3B8')
          .text('RƏSMİ ELEKTRON OTEL VAUÇERİ (HOTEL VOUCHER)', margin + 18, 72);
        doc.font(boldFont).fontSize(14).fillColor('#93C5FD')
          .text(`VAUÇER: ${hotelBooking.bookingNumber || hotelBooking.id}`, margin, 52, { width: contentWidth - 18, align: 'right' });
        doc.font(regularFont).fontSize(8.5).fillColor('#94A3B8')
          .text(`Tarix: ${formatAzDate(hotelBooking.createdAt || new Date())}`, margin, 72, { width: contentWidth - 18, align: 'right' });

        // Status Bar
        let curY = 110;
        const isPaid = hotelBooking.paymentStatus === 'PAID';
        const isPartiallyPaid = hotelBooking.paymentStatus === 'PARTIALLY_PAID';
        const isCancelled = hotelBooking.status === 'CANCELLED';

        const badgeColor = isCancelled ? '#FEF2F2' : (isPaid ? '#ECFDF5' : '#FFFBEB');
        const badgeTextColor = isCancelled ? '#991B1B' : (isPaid ? '#065F46' : '#92400E');
        const badgeBorder = isCancelled ? '#FECACA' : (isPaid ? '#A7F3D0' : '#FDE68A');
        const statusLabel = isCancelled
          ? 'STATUS: LƏĞV EDİLİB'
          : isPaid
            ? 'STATUS: TƏSDİQLƏNİB (TAM ÖDƏNİLİB)'
            : isPartiallyPaid
              ? 'STATUS: QİSMƏN ÖDƏNİLİB (DEPOZİT)'
              : 'STATUS: ÖDƏNİŞ GÖZLƏNİLİR';

        doc.roundedRect(margin, curY, contentWidth, 26, 4).fillAndStroke(badgeColor, badgeBorder);
        doc.font(boldFont).fontSize(9.5).fillColor(badgeTextColor).text(statusLabel, margin + 12, curY + 7);
        doc.font(regularFont).fontSize(8.5).fillColor('#64748B')
          .text('HMAC-SHA256 Rəqəmsal Qorunma Şifrəsi', margin, curY + 8, { width: contentWidth - 12, align: 'right' });

        // Hotel & Room Info Box
        curY = 146;
        doc.roundedRect(margin, curY, contentWidth, 130, 6).fillAndStroke('#F8FAFC', '#E2E8F0');
        doc.font(boldFont).fontSize(13).fillColor('#0F172A')
          .text(hotelBooking.hotel?.name || 'Otel Rezervasiyası', margin + 16, curY + 12, { width: contentWidth - 32 });
        doc.font(regularFont).fontSize(9).fillColor('#64748B')
          .text(`${hotelBooking.hotel?.address || '-'}, ${hotelBooking.hotel?.city || '-'}`, margin + 16, curY + 28);

        doc.moveTo(margin + 16, curY + 44).lineTo(margin + contentWidth - 16, curY + 44)
          .strokeColor('#E2E8F0').lineWidth(0.8).stroke();

        const col1X = margin + 16;
        const col2X = margin + (contentWidth / 2) + 8;

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Giriş Tarixi:', col1X, curY + 54);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A')
          .text(`${formatAzDate(hotelBooking.checkInDate)} (${hotelBooking.hotel?.checkInTime || '14:00'})`, col1X + 75, curY + 54);

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Çıxış Tarixi:', col1X, curY + 76);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A')
          .text(`${formatAzDate(hotelBooking.checkOutDate)} (${hotelBooking.hotel?.checkOutTime || '12:00'})`, col1X + 75, curY + 76);

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Əsas Qonaq:', col1X, curY + 98);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A')
          .text(`${hotelBooking.primaryGuestName} (${hotelBooking.primaryGuestPhone || '-'})`, col1X + 75, curY + 98, { width: 175 });

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Otaq Növü:', col2X, curY + 54);
        doc.font(boldFont).fontSize(9.5).fillColor('#1D4ED8')
          .text(hotelBooking.roomType?.name || '-', col2X + 75, curY + 54, { width: 165 });

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Otaq / Gecə:', col2X, curY + 76);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A')
          .text(`${hotelBooking.roomsCount || 1} otaq, ${hotelBooking.nightsCount || 1} gecə`, col2X + 75, curY + 76);

        doc.font(boldFont).fontSize(8.5).fillColor('#475569').text('Qonaq Sayı:', col2X, curY + 98);
        doc.font(regularFont).fontSize(9.5).fillColor('#0F172A')
          .text(`${hotelBooking.guestsCount || 1} nəfər`, col2X + 75, curY + 98);

        // Payment Summary
        curY += 146;
        const totalAmt = Number(hotelBooking.totalAmount || 0);
        const paidAmt = Number(hotelBooking.paidAmount || 0);
        const remAmt = Math.max(0, totalAmt - paidAmt);

        doc.roundedRect(margin, curY, contentWidth, 54, 5).fillAndStroke('#F0FDF4', '#BBF7D0');
        const payCol1 = margin + 16;
        const payCol2 = margin + (contentWidth / 3) + 10;
        const payCol3 = margin + (2 * (contentWidth / 3)) + 10;

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Ümumi Məbləğ:', payCol1, curY + 10);
        doc.font(boldFont).fontSize(13).fillColor('#166534').text(`${totalAmt.toFixed(2)} AZN`, payCol1, curY + 24);

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Ödənilən Məbləğ:', payCol2, curY + 10);
        doc.font(boldFont).fontSize(13).fillColor('#166534').text(`${paidAmt.toFixed(2)} AZN`, payCol2, curY + 24);

        doc.font(regularFont).fontSize(8).fillColor('#166534').text('Qalıq Öhdəlik:', payCol3, curY + 10);
        doc.font(boldFont).fontSize(13).fillColor(remAmt > 0 ? '#B91C1C' : '#166534').text(`${remAmt.toFixed(2)} AZN`, payCol3, curY + 24);

        // QR Verification Block
        curY += 70;
        const signedToken = this.generateSignedToken(hotelBooking.id);
        const verifyUrl = `${getApiBaseUrl()}/api/v1/vouchers/${encodeURIComponent(signedToken)}/verify?bookingId=${encodeURIComponent(hotelBooking.id)}`;
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 140 });
        const qrBuffer = Buffer.from(qrDataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');

        doc.roundedRect(margin, curY, 96, 96, 4).fillAndStroke('#FFFFFF', '#CBD5E1');
        doc.image(qrBuffer, margin + 4, curY + 4, { width: 88, height: 88 });

        const qrTextX = margin + 110;
        doc.font(boldFont).fontSize(10).fillColor('#0F172A')
          .text('Otel Qeydiyyatında QR Doğrulama', qrTextX, curY + 4);
        doc.font(regularFont).fontSize(8).fillColor('#475569')
          .text('Otelin qəbul şöbəsində (Reception) bu elektron vauçeri və şəxsiyyəti təsdiq edən sənədinizi təqdim edin.', qrTextX, curY + 20, { width: contentWidth - 110 });
        doc.font(boldFont).fontSize(8).fillColor('#0F172A').text('Kriptoqrafik Təsdiq Kodu:', qrTextX, curY + 54);
        doc.font(regularFont).fontSize(7.5).fillColor('#64748B')
          .text(`HMAC-SHA256: ${signedToken.split('.')[1].substring(0, 36)}...`, qrTextX, curY + 68);

        // Footer
        doc.moveTo(margin, 800).lineTo(margin + contentWidth, 800).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
        doc.font(regularFont).fontSize(7.5).fillColor('#94A3B8')
          .text('TOURSALES Azərbaycan — Rəsmi Turizm Ekosistemi | support@toursales.az | www.toursales.az', margin, 808, { align: 'center', width: contentWidth });

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }

  static async generateInvoicePDF(booking, company) {
    return new Promise((resolve, reject) => {
      try {
        const { regular, bold } = resolveFonts();
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          autoFirstPage: true,
          info: {
            Title: `Faktura - INV-${booking.id}`,
            Author: 'TOURSALES Enterprise',
          }
        });

        doc.on('error', reject);

        if (regular) doc.registerFont('AppRegular', regular);
        if (bold) doc.registerFont('AppBold', bold);

        const regularFont = regular ? 'AppRegular' : 'Helvetica';
        const boldFont = bold ? 'AppBold' : 'Helvetica-Bold';
        doc.font(regularFont);

        const buffers = [];
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => resolve(Buffer.concat(buffers)));

        const pageWidth = 595.28;
        const margin = 36;
        const contentWidth = pageWidth - (margin * 2);

        // Header
        doc.rect(margin, 36, contentWidth, 60).fill('#0F172A');
        doc.font(boldFont).fontSize(18).fillColor('#FFFFFF')
          .text('RƏSMİ E-QAİMƏ KOMMERSİYA FAKTURASI', margin + 18, 48);
        doc.font(regularFont).fontSize(8.5).fillColor('#94A3B8')
          .text(`Faktura №: INV-${booking.id} | Tarix: ${formatAzDate(new Date())}`, margin + 18, 70);

        let curY = 110;
        doc.roundedRect(margin, curY, contentWidth, 90, 5).fillAndStroke('#F8FAFC', '#E2E8F0');

        doc.font(boldFont).fontSize(10).fillColor('#0F172A')
          .text('Xidmət Təchizatçısı (Şirkət):', margin + 16, curY + 12);
        doc.font(regularFont).fontSize(9.5).fillColor('#334155')
          .text(`Şirkət Adı: ${company?.name || 'Təyin edilməyib'}`, margin + 16, curY + 26)
          .text(`Hüquqi Adı: ${company?.legalName || company?.name || '-'}`, margin + 16, curY + 40)
          .text(`VÖEN: ${company?.voen || '-'}`, margin + 16, curY + 54)
          .text(`Əlaqə: ${company?.phoneNumber || '-'}`, margin + 16, curY + 68);

        const col2X = margin + (contentWidth / 2) + 10;
        doc.font(boldFont).fontSize(10).fillColor('#0F172A')
          .text('Sifarişçi (Müştəri):', col2X, curY + 12);
        doc.font(regularFont).fontSize(9.5).fillColor('#334155')
          .text(`Ad Soyad: ${booking.passengerName} ${booking.passengerSurname}`, col2X, curY + 26)
          .text(`Email: ${booking.contactEmail || '-'}`, col2X, curY + 40)
          .text(`Telefon: ${booking.contactNumber || '-'}`, col2X, curY + 54)
          .text(`Rezervasiya ID: ${booking.id}`, col2X, curY + 68);

        curY = 215;
        doc.rect(margin, curY, contentWidth, 22).fill('#F1F5F9');
        doc.font(boldFont).fontSize(8.5).fillColor('#475569');
        doc.text('Təsvir', margin + 10, curY + 7);
        doc.text('Yer', margin + 280, curY + 7);
        doc.text('ƏDV (0%)', margin + 350, curY + 7);
        doc.text('Yekun Məbləğ', margin + 440, curY + 7);

        curY += 22;
        doc.rect(margin, curY, contentWidth, 30).fill('#FFFFFF');
        doc.rect(margin, curY, contentWidth, 30).strokeColor('#E2E8F0').lineWidth(0.5).stroke();

        doc.font(regularFont).fontSize(8.5).fillColor('#0F172A')
          .text(booking.tour?.title || 'Turizm və Səyahət Xidməti', margin + 10, curY + 10, { width: 260 });
        doc.text(`${booking.seats}`, margin + 280, curY + 10);
        doc.text('0.00 AZN', margin + 350, curY + 10);
        doc.font(boldFont).text(`${Number(booking.totalAmount || 0).toFixed(2)} AZN`, margin + 440, curY + 10);

        curY += 40;
        doc.roundedRect(margin + contentWidth - 220, curY, 220, 50, 4).fill('#F0FDF4');
        doc.font(regularFont).fontSize(9).fillColor('#166534')
          .text('Cəmi Ödənilən Məbləğ:', margin + contentWidth - 210, curY + 10);
        doc.font(boldFont).fontSize(14).fillColor('#166534')
          .text(`${Number(booking.paidAmount || 0).toFixed(2)} AZN`, margin + contentWidth - 210, curY + 26);

        doc.moveTo(margin, 800).lineTo(margin + contentWidth, 800).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
        doc.font(regularFont).fontSize(7.5).fillColor('#94A3B8')
          .text('TOURSALES Azərbaycan — Maliyyə və Hesabat Sistemi | support@toursales.az', margin, 808, { align: 'center', width: contentWidth });

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}

export default PDFGenerator;
