import fs from 'fs';
import ApiError from '../../core/api.error.js';

function cleanupUploadedFiles(files) {
  if (!Array.isArray(files) || files.length === 0) return;
  for (const file of files) {
    if (file?.path) {
      try {
        if (fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export const validateBooking = (req, res, next) => {
  const fail = (message) => {
    cleanupUploadedFiles(req.files);
    return next(ApiError.badRequest(message));
  };

  // Avtomatik olaraq sərnişinlər massivindən əsas sifarişçi məlumatlarını çıxarmaq
  if (Array.isArray(req.body.passengers) && req.body.passengers.length > 0) {
    const primary = req.body.passengers[0];
    if (!req.body.passengerName && primary.fullName) {
      const parts = primary.fullName.trim().split(/\s+/);
      req.body.passengerName = parts[0] || 'Müştəri';
      req.body.passengerSurname = parts.slice(1).join(' ') || 'Sərnişin';
    }
    if (!req.body.contactNumber && primary.phone) {
      req.body.contactNumber = primary.phone;
    }
    if (!req.body.seats) {
      req.body.seats = req.body.seatNumbers?.length || req.body.passengers.length;
    }
    if (!req.body.passengerPassport && (primary.passportNumber || primary.finCode || primary.idNumber)) {
      req.body.passengerPassport = primary.passportNumber || primary.finCode || primary.idNumber;
    }
  }

  if (!req.body.contactEmail) {
    req.body.contactEmail = req.user?.email || 'guest@toursales.az';
  }

  if (!req.body.paymentStatus) {
    req.body.paymentStatus = 'PENDING';
  }

  const { tourId, passengerName, passengerSurname, contactNumber, contactEmail, seats, paymentStatus } = req.body;

  if (!tourId || !passengerName || !passengerSurname || !contactNumber || !contactEmail || !seats) {
    return fail('Tour ID (tourId), Sərnişin adı və soyadı, Əlaqə nömrəsi və emaili, Yer sayı vacibdir.');
  }

  const parsedSeats = parseInt(seats, 10);
  if (isNaN(parsedSeats) || parsedSeats <= 0) {
    return fail('Yer sayı (seats) 0-dan böyük olmalıdır.');
  }

  if (paymentStatus !== 'PAID' && paymentStatus !== 'PARTIALLY_PAID' && paymentStatus !== 'PENDING') {
    return fail("Ödəniş statusu yalnız 'PAID', 'PARTIALLY_PAID' və ya 'PENDING' ola bilər.");
  }

  next();
};
