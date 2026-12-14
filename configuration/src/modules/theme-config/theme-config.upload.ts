import fs from 'fs';
import { Request, RequestHandler } from 'express';
import multer from 'multer';
import { env } from '@/config/env';
import { HttpError } from '@/middleware/error-handler';
import { IMAGES_DIR, SLIDES_DIR } from '@/modules/theme-config/theme-config.service';

/** Accepted image types and the extension each is stored with. */
const IMAGE_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

/** IH names theme images `<key>-<ms>`; the key is used only when it is a plain identifier. */
const SAFE_PREFIX = /^[a-z0-9_]{1,100}$/i;

function themeImagePrefix(req: Request): string {
  const key: unknown = req.body?.key;
  return typeof key === 'string' && SAFE_PREFIX.test(key) ? key : 'image';
}

const imageFilter: multer.Options['fileFilter'] = (_req, file, cb) => {
  if (IMAGE_EXTENSIONS[file.mimetype]) {
    cb(null, true);
    return;
  }
  cb(new HttpError(415, 'UPLOAD_TYPE_NOT_ALLOWED', 'Only PNG, JPEG, WebP or SVG images are allowed'));
};

/**
 * Files go to `dir`, named `<prefix>-<ms>.<ext>`. The extension comes from the MIME type,
 * never from the client's file name, and nothing from the request reaches the path
 * unchecked. IH built the name from `req.body.key` as sent.
 */
function imageUpload(dir: string, prefixFor: (req: Request) => string): RequestHandler {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        cb(null, `${prefixFor(req)}-${Date.now()}.${IMAGE_EXTENSIONS[file.mimetype]}`);
      },
    }),
    fileFilter: imageFilter,
    limits: { fileSize: env.UPLOAD_MAX_BYTES, files: 1 },
  }).single('file');
}

/** Turns multer's own errors (size, field name) into the service's error envelope. */
function withUploadErrors(upload: RequestHandler): RequestHandler {
  return (req, res, next) => {
    upload(req, res, (err?: unknown) => {
      if (err instanceof multer.MulterError) {
        const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        next(new HttpError(status, err.code, err.message));
        return;
      }
      next(err);
    });
  };
}

/** `updateThemeConfig`: an optional logo / thumbnail / splash image in `file`. */
export const themeImageUpload = withUploadErrors(imageUpload(IMAGES_DIR, themeImagePrefix));

/** `uploadImage`: a login-carousel slide in `file`. */
export const slideImageUpload = withUploadErrors(imageUpload(SLIDES_DIR, () => 'slide'));
