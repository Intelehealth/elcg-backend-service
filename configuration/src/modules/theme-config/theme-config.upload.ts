import fs from 'fs';
import { Request, RequestHandler } from 'express';
import multer from 'multer';
import { env } from '@/config/env';
import { HttpError } from '@/middleware/error-handler';
import { IMAGES_DIR, SLIDES_DIR } from '@/modules/theme-config/theme-config.service';
import { IMAGE_KEYS } from '@/modules/theme-config/theme-config.dto';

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
function imageMulter(
  dir: string,
  prefixFor: (req: Request, file: Express.Multer.File) => string,
  files: number,
): multer.Multer {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        cb(null, `${prefixFor(req, file)}-${Date.now()}.${IMAGE_EXTENSIONS[file.mimetype]}`);
      },
    }),
    fileFilter: imageFilter,
    limits: { fileSize: env.UPLOAD_MAX_BYTES, files },
  });
}

function imageUpload(dir: string, prefixFor: (req: Request) => string): RequestHandler {
  return imageMulter(dir, prefixFor, 1).single('file');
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

/**
 * `save`: at most one file per image key, in a part named after the key (`logo`, …) and
 * stored as `<key>-<ms>.<ext>`. A part with any other name is refused (400).
 */
export const themeSaveUpload = withUploadErrors(
  imageMulter(IMAGES_DIR, (_req, file) => file.fieldname, IMAGE_KEYS.size).fields(
    [...IMAGE_KEYS].map((name) => ({ name, maxCount: 1 })),
  ),
);

/** `uploadImage`: a login-carousel slide in `file`. */
export const slideImageUpload = withUploadErrors(imageUpload(SLIDES_DIR, () => 'slide'));
