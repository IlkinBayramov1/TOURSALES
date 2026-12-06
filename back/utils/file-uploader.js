import crypto from 'crypto';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import ApiError from '../core/api.error.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Lazımi qovluqların mütləq yolları (CWD-dən asılı olmadan)
export const publicDir = path.resolve(__dirname, '../public/uploads');
export const secureDir = path.resolve(__dirname, '../secure_uploads');

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}
if (!fs.existsSync(secureDir)) {
  fs.mkdirSync(secureDir, { recursive: true });
}

const PUBLIC_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const PUBLIC_ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const SECURE_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const SECURE_ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const CHAT_MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'application/vnd.ms-excel': '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '.xlsx',
  'text/plain': '.txt',
};

const CHAT_ALLOWED_EXTS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.txt',
]);

const createStrictFileFilter = (mimeMap, allowedExts, errorMsg) => {
  return (_req, file, cb) => {
    const mappedExt = mimeMap[file.mimetype];
    if (!mappedExt) {
      return cb(ApiError.badRequest(errorMsg), false);
    }

    const originalExt = path.extname(file.originalname || '').toLowerCase();
    if (originalExt && !allowedExts.has(originalExt)) {
      return cb(ApiError.badRequest(errorMsg), false);
    }

    return cb(null, true);
  };
};

// İctimai fayllar üçün yaddaş yeri (Məsələn: Tur şəkilləri)
const publicStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, publicDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = PUBLIC_MIME_TO_EXT[file.mimetype];
    if (!safeExt) {
      return cb(ApiError.badRequest('Yalnız JPEG, PNG və WEBP formatlı şəkillərə icazə verilir.'));
    }
    const uniqueToken = crypto.randomBytes(12).toString('hex');
    cb(null, `public-${Date.now()}-${uniqueToken}${safeExt}`);
  },
});

// Qorumalı fayllar üçün yaddaş yeri (Məsələn: Müştəri pasportları)
const secureStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, secureDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = SECURE_MIME_TO_EXT[file.mimetype];
    if (!safeExt) {
      return cb(ApiError.badRequest('Yalnız JPEG, PNG, WEBP və PDF formatlı fayllara icazə verilir.'));
    }
    const uniqueToken = crypto.randomBytes(12).toString('hex');
    cb(null, `secure-${Date.now()}-${uniqueToken}${safeExt}`);
  },
});

// Çat qoşmaları üçün yaddaş yeri (Şəkillər və sənədlər)
const chatStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, publicDir);
  },
  filename: (_req, file, cb) => {
    const safeExt = CHAT_MIME_TO_EXT[file.mimetype];
    if (!safeExt) {
      return cb(
        ApiError.badRequest(
          'Yalnız JPEG, PNG, WEBP, GIF, PDF, DOC, DOCX, XLS, XLSX və TXT formatlı fayllara icazə verilir.'
        )
      );
    }
    const uniqueToken = crypto.randomBytes(12).toString('hex');
    cb(null, `chat-${Date.now()}-${uniqueToken}${safeExt}`);
  },
});

// Maksimum 5MB ölçülü ictimai şəkil faylları üçün
export const publicUpload = multer({
  storage: publicStorage,
  fileFilter: createStrictFileFilter(
    PUBLIC_MIME_TO_EXT,
    PUBLIC_ALLOWED_EXTS,
    'Yalnız JPEG, PNG və WEBP formatlı şəkillərə icazə verilir.'
  ),
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Maksimum 10MB ölçülü qorumalı sənəd və şəkil faylları üçün
export const secureUpload = multer({
  storage: secureStorage,
  fileFilter: createStrictFileFilter(
    SECURE_MIME_TO_EXT,
    SECURE_ALLOWED_EXTS,
    'Yalnız JPEG, PNG, WEBP və PDF formatlı fayllara icazə verilir.'
  ),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Maksimum 10MB ölçülü çat şəkil və sənəd faylları üçün
export const chatUpload = multer({
  storage: chatStorage,
  fileFilter: createStrictFileFilter(
    CHAT_MIME_TO_EXT,
    CHAT_ALLOWED_EXTS,
    'Yalnız JPEG, PNG, WEBP, GIF, PDF, DOC, DOCX, XLS, XLSX və TXT formatlı fayllara icazə verilir.'
  ),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const collectFilePaths = (files) => {
  if (!files) return [];
  if (typeof files === 'string') return [files];
  if (Array.isArray(files)) {
    return files.flatMap((item) => collectFilePaths(item));
  }
  if (typeof files === 'object') {
    if (typeof files.path === 'string') return [files.path];
    return Object.values(files).flatMap((val) => collectFilePaths(val));
  }
  return [];
};

const isWithinUploadDirs = (resolvedPath) => {
  const relPublic = path.relative(publicDir, resolvedPath);
  const relSecure = path.relative(secureDir, resolvedPath);
  const inPublic = Boolean(relPublic) && !relPublic.startsWith('..') && !path.isAbsolute(relPublic);
  const inSecure = Boolean(relSecure) && !relSecure.startsWith('..') && !path.isAbsolute(relSecure);
  return inPublic || inSecure;
};

/**
 * Validasiya və ya DB xətası zamanı yüklənmiş artıq (orphan) faylları diskdən təhlükəsiz silir.
 */
export const cleanupUploadedFiles = async (files) => {
  const paths = collectFilePaths(files);
  if (paths.length === 0) return;

  await Promise.all(
    paths.map(async (filePath) => {
      try {
        const resolved = path.resolve(filePath);
        if (!isWithinUploadDirs(resolved)) return;
        await fs.promises.unlink(resolved);
      } catch {
        // Fayl artıq silinibsə və ya mövcud deyilsə xəta yaratmırıq
      }
    })
  );
};

export default {
  publicUpload,
  secureUpload,
  chatUpload,
  cleanupUploadedFiles,
  publicDir,
  secureDir,
};
