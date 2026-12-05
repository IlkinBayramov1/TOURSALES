import ApiError from '../../core/api.error.js';

export const validateCampaign = (req, res, next) => {
  const { promoCode, discountValue, discountType = 'PERCENTAGE', startDate, endDate } = req.body;

  if (!promoCode || !String(promoCode).trim() || discountValue === undefined || discountValue === null || !startDate || !endDate) {
    return next(
      ApiError.badRequest(
        'Promokod (promoCode), endirim məbləği/faizi (discountValue), başlama tarixi (startDate) və bitmə tarixi (endDate) vacibdir.'
      )
    );
  }

  const normalizedType = String(discountType).toUpperCase();
  if (normalizedType !== 'PERCENTAGE' && normalizedType !== 'FIXED') {
    return next(ApiError.badRequest("Endirim növü (discountType) yalnız 'PERCENTAGE' və ya 'FIXED' ola bilər."));
  }

  const numericDiscount = Number(discountValue);
  if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
    return next(ApiError.badRequest('Endirim dəyəri (discountValue) 0-dan böyük olmalıdır.'));
  }

  if (normalizedType === 'PERCENTAGE' && numericDiscount > 100) {
    return next(ApiError.badRequest('Faiz endirimi (PERCENTAGE) 100%-dən böyük ola bilməz.'));
  }

  const parsedStart = new Date(startDate);
  const parsedEnd = new Date(endDate);
  if (isNaN(parsedStart.getTime()) || isNaN(parsedEnd.getTime())) {
    return next(ApiError.badRequest('Başlama və bitmə tarixləri düzgün formatda olmalıdır.'));
  }

  if (parsedStart >= parsedEnd) {
    return next(ApiError.badRequest('Başlama tarixi (startDate) bitmə tarixindən (endDate) əvvəl olmalıdır.'));
  }

  req.body.discountType = normalizedType;
  next();
};
