import { asyncHandler } from '../../core/utils.js';
import currencyService from './currency.service.js';
import geofenceService from './geofence.service.js';
import i18nService from './i18n.service.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import { AZ_REGIONS_CATALOG, AZ_DEPARTURE_CITIES, getAzRegionsGrouped } from '../../config/azRegions.js';
import { VEHICLE_CATALOG } from '../../config/vehicles.js';

class CommonController {
  getCurrencies = asyncHandler(async (req, res) => {
    const result = currencyService.getAllRates();
    return res.json({
      status: 'success',
      msg: 'Məzənnə cədvəli gətirildi',
      data: result
    });
  });

  convertCurrency = asyncHandler(async (req, res) => {
    const { amount, from = 'AZN', to = 'AZN' } = req.query;
    const numericAmount = parseFloat(amount);
    if (!amount || !Number.isFinite(numericAmount)) {
      throw ApiError.badRequest('Etibarlı məbləğ (amount) daxil edilməlidir.');
    }
    const converted = currencyService.convert(numericAmount, from, to);
    return res.json({
      status: 'success',
      msg: 'Valyuta konversiyası uğurla tamamlandı',
      data: {
        originalAmount: numericAmount,
        fromCurrency: String(from).toUpperCase(),
        toCurrency: String(to).toUpperCase(),
        convertedAmount: converted
      }
    });
  });

  checkGeofence = asyncHandler(async (req, res) => {
    const { guideLocation, meetingLocation, radiusMeters = 200 } = req.body;
    if (!guideLocation || !meetingLocation) {
      throw ApiError.badRequest('Bələdçi koordinatları və toplanış nöqtəsi tələb olunur.');
    }
    const result = geofenceService.checkGeofenceArrival(guideLocation, meetingLocation, radiusMeters);
    return res.json({
      status: 'success',
      msg: 'Geofence yoxlanışı icra edildi',
      data: result
    });
  });

  translate = asyncHandler(async (req, res) => {
    const { key, lang = 'az', params = {} } = req.body;
    if (!key) throw ApiError.badRequest('Açar (key) daxil edilməlidir.');
    const text = i18nService.translate(key, lang, params);
    return res.json({
      status: 'success',
      data: { key, lang, translation: text }
    });
  });

  uploadImage = asyncHandler(async (req, res) => {
    if (!req.file) {
      throw ApiError.badRequest('Şəkil faylı seçilməyib və ya formatı dəstəklənmir.');
    }

    const relativeUrl = `/public/uploads/${req.file.filename}`;
    const apiBaseUrl = (env.API_BASE_URL || 'http://localhost:5000').replace(/\/+$/, '');
    const fullUrl = `${apiBaseUrl}${relativeUrl}`;

    return res.status(201).json({
      status: 'success',
      msg: 'Şəkil uğurla yükləndi',
      data: {
        url: relativeUrl,
        fullUrl,
        filename: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        mimetype: req.file.mimetype
      }
    });
  });

  getAzRegions = asyncHandler(async (_req, res) => {
    return res.json({
      status: 'success',
      msg: 'Azərbaycan rayon və şəhər kataloqu gətirildi',
      data: {
        regions: AZ_REGIONS_CATALOG,
        groups: getAzRegionsGrouped(),
        departureCities: AZ_DEPARTURE_CITIES,
      }
    });
  });

  getVehicles = asyncHandler(async (_req, res) => {
    return res.json({
      status: 'success',
      msg: 'Nəqliyyat vasitələri kataloqu gətirildi',
      data: {
        vehicles: VEHICLE_CATALOG,
      }
    });
  });
}

export const commonController = new CommonController();
export default commonController;
