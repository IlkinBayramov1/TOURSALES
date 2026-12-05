export const getTicketCategoryLabel = (category?: string): string => {
  switch (category) {
    case 'REFUND_REQUEST':
      return 'Geri Ödəniş Tələbi';
    case 'DATE_OR_SEAT_CHANGE':
      return 'Tarix / Oturacaq Dəyişikliyi';
    case 'COMPLAINT':
      return 'Xidmət Şikayəti';
    case 'PAYMENT_ISSUE':
      return 'Ödəniş Problemi';
    case 'HOTEL_INQUIRY':
      return 'Otel Sorğusu';
    case 'GENERAL_SUPPORT':
      return 'Ümumi Dəstək';
    default:
      return category ? category.replace(/_/g, ' ') : 'Müraciət';
  }
};
