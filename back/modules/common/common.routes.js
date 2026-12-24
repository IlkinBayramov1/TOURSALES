import express from 'express';
import { commonController } from './common.controller.js';
import { cmsController } from '../cms/cms.controller.js';
import { publicUpload, chatUpload } from '../../utils/file-uploader.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { roleMiddleware } from '../../middlewares/role.middleware.js';
import { uploadRateLimiter } from '../../middlewares/rate-limiter.middleware.js';
import { ROLES, ADMIN_STAFF_ROLES } from '../../config/constants.js';

const router = express.Router();

// Middleware to handle both 'image' and 'file' field names gracefully
const handleUploadFile = (req, res, next) => {
  const uploader = req.query.scope === 'chat' ? chatUpload : publicUpload;
  uploader.fields([
    { name: 'image', maxCount: 1 },
    { name: 'file', maxCount: 1 }
  ])(req, res, (err) => {
    if (err) return next(err);
    req.file = req.files?.image?.[0] || req.files?.file?.[0] || null;
    next();
  });
};

router.get('/currencies', commonController.getCurrencies);
router.get('/currencies/convert', commonController.convertCurrency);
router.get('/az-regions', commonController.getAzRegions);
router.get('/vehicles', commonController.getVehicles);
router.post('/geofence/check-arrival', commonController.checkGeofence);
router.post('/i18n/translate', commonController.translate);
router.post(
  '/upload',
  authMiddleware(),
  roleMiddleware(ROLES.VENDOR, ...ADMIN_STAFF_ROLES, ROLES.USER),
  uploadRateLimiter,
  handleUploadFile,
  commonController.uploadImage
);

// CMS aliases for web client
router.get('/blogs', cmsController.getBlogs);
router.get('/blogs/:id', cmsController.getBlogById);
router.get('/faqs', cmsController.getFAQs);
router.get('/pages/:slug', cmsController.getStaticPage);

export default router;
