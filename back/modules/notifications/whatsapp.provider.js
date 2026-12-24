import env from '../../config/env.js';
import prisma from '../../config/db.js';

class WhatsAppProvider {
  constructor() {
    this.apiToken = process.env.WHATSAPP_API_TOKEN || '';
    this.phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    this.apiUrl = `https://graph.facebook.com/v19.0/${this.phoneNumberId}/messages`;
    this.isSimulation = !this.apiToken || process.env.NODE_ENV !== 'production';
  }

  /**
   * Telefon nömrəsini beynəlxalq formata standartlaşdırır (məs: 994501234567)
   */
  normalizePhone(phone) {
    if (!phone) return '';
    let cleaned = phone.replace(/[^0-9]/g, '');
    if (cleaned.startsWith('0')) {
      cleaned = '994' + cleaned.substring(1);
    } else if (cleaned.length === 9 && !cleaned.startsWith('994')) {
      cleaned = '994' + cleaned;
    }
    return cleaned;
  }

  /**
   * Əsas göndərmə və loqlaşdırma metodu
   */
  async sendMessage({ to, text, templateName = 'custom', bookingId = null, metadata = {} }) {
    const recipient = this.normalizePhone(to);
    const logId = `NDL-${Math.floor(100000 + Math.random() * 900000)}`;

    const isTourBooking = bookingId && (bookingId.startsWith('TR-') || bookingId.startsWith('B-'));
    const deliveryRecord = {
      id: logId,
      bookingId: isTourBooking ? bookingId : null,
      channel: 'WHATSAPP',
      recipient,
      templateName,
      status: 'SENT',
      payload: JSON.stringify({ text, metadata: { ...metadata, bookingId } }),
      sentAt: new Date()
    };

    if (this.isSimulation) {
      console.log('[WHATSAPP BUSINESS SIMULATOR]', {
        to: `+${recipient}`,
        templateName,
        bookingId: bookingId || null,
        text
      });

      try {
        await prisma.notificationDeliveryLog.create({ data: deliveryRecord });
      } catch (err) {
        console.error('[WhatsAppProvider] Loq yazılarkən xəta:', err.message);
      }

      return { success: true, simulated: true, logId, recipient };
    }

    // Production Meta WhatsApp Cloud API Call
    try {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipient,
          type: 'text',
          text: { preview_url: true, body: text }
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(JSON.stringify(data));
      }

      deliveryRecord.status = 'DELIVERED';
      await prisma.notificationDeliveryLog.create({ data: deliveryRecord });

      return { success: true, simulated: false, data, logId };
    } catch (error) {
      const errMsg = error?.response?.data ? JSON.stringify(error.response.data) : error.message;
      console.error('[WhatsAppProvider ERROR]', errMsg);

      deliveryRecord.status = 'FAILED';
      deliveryRecord.errorDetails = errMsg;
      await prisma.notificationDeliveryLog.create({ data: deliveryRecord }).catch(() => {});

      return { success: false, error: errMsg };
    }
  }

  /**
   * 1. Bilet və Sifariş Təsdiqi
   */
  async sendBookingConfirmation(booking, tour, { voucherBaseUrl = env.FRONTEND_WEB_URL || 'https://toursales.az' } = {}) {
    const passengerName = `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Səyahətçi';
    const tourTitle = tour?.title || 'Azərbaycan Turu';
    const startDate = tour?.startDate ? new Date(tour.startDate).toLocaleDateString('az-AZ') : 'Təyin edilməyib';
    const meetingPoint = tour?.meetingPointAddress || 'Təyin edilməyib';
    const seatNumber = booking.busSeatNumber || 'Avtomatik təyin ediləcək';
    const voucherUrl = `${voucherBaseUrl}/voucher/${booking.id}`;
    const mapsLink = tour?.meetingPointLat && tour?.meetingPointLng
      ? `https://www.google.com/maps?q=${tour.meetingPointLat},${tour.meetingPointLng}`
      : (tour?.meetingPointAddress
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meetingPoint)}`
          : 'Təyin edilməyib');

    const isForeign = tour?.type === 'FOREIGN';
    let text = '';

    if (isForeign) {
      const flightMeeting = 'Heydər Əliyev Beynəlxalq Aeroportu (GYD) - Terminal 1';
      const passportInfo = booking.passengerPassport ? `\n- Xarici Pasport: ${booking.passengerPassport}` : '';
      text =
`Hörmətli ${passengerName}, "${tourTitle}" beynəlxalq səyahətiniz üçün rezervasiyanız təsdiqləndi.

- Rezervasiya ID: ${booking.id}
- Sərnişin Sayı: ${booking.seats || 1} nəfər${passportInfo}
- Uçuş Tarixi: ${startDate}
- Uçuş və Qeydiyyat: ${flightMeeting}
- Toplanış: Uçuşdan 3 saat əvvəl Terminal 1-də qeydiyyat

Rəsmi Beynəlxalq Bilet və QR Vauçeriniz:
${voucherUrl}

Aeroportda qeydiyyatdan keçərkən xarici pasportunuzu və elektron QR vauçeri təqdim etməyiniz xahiş olunur.
Hörmətlə, TOURSALES`;
    } else {
      text =
`Hörmətli ${passengerName}, "${tourTitle}" səyahətiniz üçün biletiniz təsdiqləndi.

- Bilet Nömrəsi: ${booking.id}
- Oturacaq Nömrəniz: ${seatNumber}
- Çıxış Tarixi: ${startDate}
- Toplanış Yeri: ${meetingPoint}
- Xəritə Naviqasiya: ${mapsLink}

Elektron QR Vauçeriniz:
${voucherUrl}

Avtobusa minərkən elektron QR kodu bələdçiyə təqdim etməyiniz xahiş olunur.
Hörmətlə, TOURSALES`;
    }

    return this.sendMessage({
      to: booking.contactNumber,
      text,
      templateName: isForeign ? 'flight_booking_confirmation' : 'booking_confirmation',
      bookingId: booking.id,
      metadata: { tourId: tour?.id, isForeign, seatNumber: isForeign ? null : seatNumber, voucherUrl }
    });
  }

  /**
   * 2. Çıxışa 24 Saat Qalmış Xatırlatma
   */
  async sendDepartureReminder24h(booking, tour) {
    const passengerName = `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Səyahətçi';
    const tourTitle = tour?.title || 'Tur';
    const isForeign = tour?.type === 'FOREIGN';

    let text = '';
    if (isForeign) {
      text =
`Sabahkı beynəlxalq uçuşunuzla bağlı xatırlatma

Hörmətli ${passengerName}, sabah "${tourTitle}" səyahəti üçün yola düşürük.
- Uçuş Yeri: Heydər Əliyev Beynəlxalq Aeroportu (GYD) - Terminal 1
- Qeydiyyat: Uçuşdan ən azı 3 saat əvvəl aeroportda olmağınız xahiş olunur.
- Baqaj Norması: 23 kq təhvil baqajı + 8 kq əl yükü

Qeyd: Xarici pasportunuzu (minimum 6 ay etibarlı), elektron aviabilet və sığorta vauçerinizi hazır saxlayın.
Hörmətlə, TOURSALES`;
    } else {
      const meetingPoint = tour?.meetingPointAddress || 'Təyin edilməyib';
      const departureTime = tour?.startDate ? new Date(tour.startDate).toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' }) : 'Təyin edilməyib';
      const guideName = tour?.guide?.name || 'Təyin edilməyib';
      const guidePhone = tour?.guide?.phoneNumber || process.env.SUPPORT_PHONE || '';
      const guideContact = guidePhone ? `${guideName} (${guidePhone})` : guideName;

      text =
`Sabahkı səyahətinizlə bağlı xatırlatma

Hörmətli ${passengerName}, sabah "${tourTitle}" turu üçün yola düşürük.
- Toplanış Yeri: ${meetingPoint}
- Toplanış Vaxtı: ${departureTime}
- Oturacaq: ${booking.busSeatNumber || 'Biletə baxın'}
- Bələdçi: ${guideContact}

Qeyd: Şəxsiyyət vəsiqənizi və ya pasportunuzu götürməyi, toplanış vaxtından 15 dəqiqə əvvəl gəlməyi unutmayın.
Hörmətlə, TOURSALES`;
    }

    return this.sendMessage({
      to: booking.contactNumber,
      text,
      templateName: isForeign ? 'flight_reminder_24h' : 'departure_reminder_24h',
      bookingId: booking.id,
      metadata: { tourId: tour?.id, isForeign }
    });
  }

  /**
   * 3. Çıxışa 2 Saat Qalmış Avtobus Məlumatı
   */
  async sendDepartureReminder2h(booking, tour) {
    const passengerName = `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Səyahətçi';
    const tourTitle = tour?.title || 'Tur';
    const isForeign = tour?.type === 'FOREIGN';

    let text = '';
    if (isForeign) {
      text =
`Uçuş qeydiyyatı davam edir

Hörmətli ${passengerName}, "${tourTitle}" üçün Heydər Əliyev Beynəlxalq Aeroportu Terminal 1-də qeydiyyat masasına yaxınlaşmağınız xahiş olunur.
Xarici pasportunuzu və aviabilet vauçerinizi hazır saxlayın.
Hörmətlə, TOURSALES`;
    } else {
      const plate = tour?.busPlateNumber || 'Təyin edilməyib';
      const driver = tour?.driverName ? `${tour.driverName}${tour.driverPhone ? ` (${tour.driverPhone})` : ''}` : 'Təyin edilməyib';
      const guideName = tour?.guide?.name || 'Bələdçimiz';

      text =
`Avtobus toplanış yerinə yaxınlaşır

Hörmətli ${passengerName}, "${tourTitle}" üçün avtobus toplanış nöqtəsindədir:
- Dövlət Qeydiyyat Nişanı: ${plate}
- Sürücü: ${driver}
- Bələdçi: ${guideName} sizi toplanış yerində qarşılayır.

Gecikməməyiniz xahiş olunur.
Hörmətlə, TOURSALES`;
    }

    return this.sendMessage({
      to: booking.contactNumber,
      text,
      templateName: isForeign ? 'flight_checkin_reminder_2h' : 'departure_reminder_2h',
      bookingId: booking.id,
      metadata: { tourId: tour?.id, isForeign }
    });
  }

  /**
   * 4. Turdan Sonra Rəy və 50 Bonus Xalı
   */
  async sendReviewRequest(booking, tour, { reviewBaseUrl = env.FRONTEND_WEB_URL || 'https://toursales.az' } = {}) {
    const passengerName = `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Səyahətçi';
    const tourTitle = tour?.title || 'Tur';
    const reviewUrl = `${reviewBaseUrl}/tours/${tour?.id || ''}?review=open`;

    const text =
`"${tourTitle}" səyahətinizlə bağlı rəyiniz bizim üçün önəmlidir.

Hörmətli ${passengerName},
Təəssüratlarınızı və bələdçimizi 1 dəqiqə ərzində qiymətləndirib hesabınıza 50 Loyallıq Xalı qazana bilərsiniz:
${reviewUrl}

Hörmətlə, TOURSALES`;

    return this.sendMessage({
      to: booking.contactNumber,
      text,
      templateName: 'trip_feedback_request',
      bookingId: booking.id,
      metadata: { tourId: tour?.id, reviewUrl }
    });
  }

  async sendWhatsAppMessage({ to, text, bodyText, templateName = 'custom', bookingId = null, metadata = {} }) {
    return this.sendMessage({ to, text: text || bodyText, templateName, bookingId, metadata });
  }

  async sendBookingConfirmationTemplate({ booking, tour, voucherUrl }) {
    return this.sendBookingConfirmation(booking, tour);
  }
}

export const whatsappProvider = new WhatsAppProvider();
export default whatsappProvider;
