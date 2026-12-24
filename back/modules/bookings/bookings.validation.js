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

  // multipart/form-data sorğularında JSON string kimi gələn massivləri açmaq
  if (typeof req.body.passengers === 'string') {
    const trimmed = req.body.passengers.trim();
    if (trimmed) {
      try {
        req.body.passengers = JSON.parse(trimmed);
      } catch {
        return fail('Sərnişin məlumatları (passengers) düzgün JSON formatında deyil.');
      }
    } else {
      req.body.passengers = [];
    }
  }

  if (req.body.passengers !== undefined && !Array.isArray(req.body.passengers)) {
    return fail('Sərnişin məlumatları (passengers) massiv formatında olmalıdır.');
  }

  if (typeof req.body.seatNumbers === 'string') {
    const trimmedSeats = req.body.seatNumbers.trim();
    if (trimmedSeats.startsWith('[')) {
      try {
        const parsedSeatArr = JSON.parse(trimmedSeats);
        if (Array.isArray(parsedSeatArr)) {
          req.body.seatNumbers = parsedSeatArr;
        }
      } catch {
        // Ignore non-JSON seatNumbers string
      }
    }
  }

  const hasPassengers = Array.isArray(req.body.passengers) && req.body.passengers.length > 0;

  if (hasPassengers) {
    for (let i = 0; i < req.body.passengers.length; i++) {
      const p = req.body.passengers[i];
      const fullName = typeof p?.fullName === 'string' ? p.fullName.trim() : '';
      if (fullName.length < 2) {
        return fail(`Sərnişin #${i + 1} üçün ad və soyad (minimum 2 simvol) daxil edilməlidir.`);
      }
    }

    const primary = req.body.passengers[0];
    const parts = primary.fullName.trim().split(/\s+/);
    if (!req.body.passengerName || !String(req.body.passengerName).trim()) {
      req.body.passengerName = parts[0] || '';
    }
    if (req.body.passengerSurname === undefined || req.body.passengerSurname === null || !String(req.body.passengerSurname).trim()) {
      req.body.passengerSurname = parts.slice(1).join(' ');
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

  if (!tourId || !contactNumber || !contactEmail || !seats) {
    return fail('Tour ID (tourId), Əlaqə nömrəsi, Email və Yer sayı vacibdir.');
  }

  const parsedSeats = parseInt(seats, 10);
  if (isNaN(parsedSeats) || parsedSeats <= 0) {
    return fail('Yer sayı (seats) 0-dan böyük olmalıdır.');
  }

  if (parsedSeats > 1 && (!Array.isArray(req.body.passengers) || req.body.passengers.length < parsedSeats)) {
    return fail(`Çoxnəfərlik sifarişdə bütün ${parsedSeats} sərnişinin adı daxil edilməlidir.`);
  }

  const trimmedFirstName = typeof passengerName === 'string' ? passengerName.trim() : '';
  const trimmedLastName = typeof passengerSurname === 'string' ? passengerSurname.trim() : '';

  if (!hasPassengers) {
    if (trimmedFirstName.length < 2 || trimmedLastName.length < 1) {
      return fail('Sərnişinin adı (minimum 2 simvol) və soyadı daxil edilməlidir.');
    }
  } else if (trimmedFirstName.length < 2) {
    return fail('Əsas sərnişinin adı (minimum 2 simvol) daxil edilməlidir.');
  }

  req.body.passengerName = trimmedFirstName;
  req.body.passengerSurname = trimmedLastName;

  if (paymentStatus !== 'PAID' && paymentStatus !== 'PARTIALLY_PAID' && paymentStatus !== 'PENDING') {
    return fail("Ödəniş statusu yalnız 'PAID', 'PARTIALLY_PAID' və ya 'PENDING' ola bilər.");
  }

  next();
};
