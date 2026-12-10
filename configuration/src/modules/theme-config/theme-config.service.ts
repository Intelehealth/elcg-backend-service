import fs from 'fs';
import path from 'path';
import { Transaction } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { HttpError } from '@/middleware/error-handler';
import { logger } from '@/utils/logger';
import { PUBLIC_DIR, resolveInside, toPublicPath } from '@/utils/public-dir';
import * as themeConfigRepository from '@/modules/theme-config/theme-config.repository';
import * as configRepository from '@/modules/config/config.repository';
import * as auditTrailRepository from '@/modules/audit-trail/audit-trail.repository';
import { AUDIT_ACTIVITY } from '@/modules/audit-trail/audit-trail.model';
import {
  BOOLEAN_KEYS,
  COLOR_KEYS,
  HEX_COLOR,
  IMAGE_KEYS,
  JSON_KEYS,
  THEME_CONFIG_BUNDLE_KEY,
  THEME_KEY,
} from '@/modules/theme-config/theme-config.dto';
import type { AuditActor } from '@/modules/audit-trail/audit-trail.repository';
import type { ThemeConfig } from '@/modules/theme-config/theme-config.model';
import type {
  Slide,
  ThemeConfigBundleItem,
  ThemeConfigItem,
  UpdateThemeConfig,
} from '@/modules/theme-config/theme-config.dto';

/** Uploaded theme images, as in IH: `<PUBLIC_DIR>/assets/images` and its `slides/`. */
export const IMAGES_DIR = path.join(PUBLIC_DIR, 'assets', 'images');
export const SLIDES_DIR = path.join(IMAGES_DIR, 'slides');

/** Bundled default images carry this in their name and are never deleted. */
const DEFAULT_IMAGE_MARKER = 'default';

function isDefaultImage(filePath: string): boolean {
  return path.basename(filePath).includes(DEFAULT_IMAGE_MARKER);
}

function parseSlides(value: string | null): unknown {
  return value ? JSON.parse(value) : [];
}

/** Deletes a file multer has written for a request that then failed. */
export function discardUpload(file?: Express.Multer.File): void {
  if (!file) return;
  fs.promises.unlink(file.path).catch((err: unknown) => {
    logger.warn({ err, path: file.path }, 'Could not remove discarded upload');
  });
}

/** Deletes an earlier upload a key no longer points to. Bundled defaults stay. */
function removeReplacedImage(publicPath: string | null): void {
  if (!publicPath) return;
  const abs = resolveInside(IMAGES_DIR, publicPath);
  if (!abs || isDefaultImage(abs) || !fs.existsSync(abs)) return;
  fs.promises.unlink(abs).catch((err: unknown) => {
    logger.warn({ err, path: abs }, 'Could not remove replaced theme image');
  });
}

/** Deletes every slide image not in `keep`, except the bundled defaults (as IH). */
async function removeUnreferencedSlides(keep: string[]): Promise<void> {
  if (!fs.existsSync(SLIDES_DIR)) return;
  for (const file of await fs.promises.readdir(SLIDES_DIR)) {
    if (keep.includes(file) || isDefaultImage(file)) continue;
    await fs.promises.unlink(path.join(SLIDES_DIR, file));
  }
}

/** Rejects a value that would break the apps that read the key. */
function assertValidValue(key: string, value: string): void {
  if (JSON_KEYS.has(key)) {
    const endpoint = key === THEME_KEY.IMAGES_WITH_TEXT ? 'updateImagesText' : 'updateHelpTour';
    throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', `Use ${endpoint} to change "${key}"`);
  }
  if (COLOR_KEYS.has(key) && !HEX_COLOR.test(value)) {
    throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', `"${key}" must be a colour like #2E1E91`);
  }
  if (BOOLEAN_KEYS.has(key) && value !== 'true' && value !== 'false') {
    throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', `"${key}" must be "true" or "false"`);
  }
  if (IMAGE_KEYS.has(key) && !resolveInside(IMAGES_DIR, value)) {
    throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', `"${key}" must be a path under assets/images`);
  }
}

/**
 * The theme as it goes into the bundle (IH `getThemeConfigData`): an empty value falls
 * back to its default and the slides are parsed. The help tour stays a JSON string,
 * as IH publishes it.
 */
async function buildBundleThemeConfig(
  transaction: Transaction,
): Promise<ThemeConfigBundleItem[]> {
  const rows = await themeConfigRepository.findAll(transaction);
  return rows.map((row) => {
    const value = row.value === '' ? row.defaultValue : row.value;
    return {
      key: row.key,
      value: row.key === THEME_KEY.IMAGES_WITH_TEXT && value ? JSON.parse(value) : value,
      default_value: row.defaultValue,
    };
  });
}

/**
 * Stores one key, rewrites the bundle's `theme_config` entry (unpublished) and writes the
 * audit entry, all in one transaction. The bundle is read inside the transaction so it
 * sees the new value.
 */
async function saveThemeValue(
  key: string,
  value: string,
  actor: AuditActor,
  description: string,
): Promise<void> {
  await sequelize.transaction(async (transaction) => {
    await themeConfigRepository.updateValue(key, value, transaction);
    const bundle = await buildBundleThemeConfig(transaction);
    await configRepository.updateConfigValue(
      THEME_CONFIG_BUNDLE_KEY,
      JSON.stringify(bundle),
      transaction,
    );
    await auditTrailRepository.record(
      actor,
      AUDIT_ACTIVITY.THEME_CONFIG_UPDATED,
      description,
      transaction,
    );
  });
}

/** Every key with its stored value. The slides come back parsed (`[]` when empty). */
export async function getAll(): Promise<ThemeConfigItem[]> {
  const rows = await themeConfigRepository.findAll();
  return rows.map((row) => ({
    key: row.key,
    value: row.key === THEME_KEY.IMAGES_WITH_TEXT ? parseSlides(row.value) : row.value,
  }));
}

/**
 * Sets one key. When `file` is given (image keys only), its stored path becomes the
 * value and the image it replaces is deleted. Any failure deletes the uploaded file.
 */
export async function updateThemeConfig(
  input: UpdateThemeConfig,
  actor: AuditActor,
  file?: Express.Multer.File,
): Promise<ThemeConfig> {
  let current: ThemeConfig | null;
  try {
    current = await themeConfigRepository.findByKey(input.key);
    if (!current) {
      throw new HttpError(404, 'THEME_CONFIG_NOT_FOUND', 'Config not Found');
    }

    let value: string;
    if (file) {
      if (!IMAGE_KEYS.has(input.key)) {
        throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', `"${input.key}" does not take a file`);
      }
      value = toPublicPath(file.path);
    } else {
      if (input.value === undefined) {
        throw new HttpError(400, 'THEME_CONFIG_INVALID_VALUE', 'value or file is required');
      }
      assertValidValue(input.key, input.value);
      value = input.value;
    }

    await saveThemeValue(input.key, value, actor, `Updated "${input.key}" in theme config.`);
  } catch (err) {
    /* Nothing points at the upload yet, so it can go. */
    discardUpload(file);
    throw err;
  }

  if (file) removeReplacedImage(current.value);
  return (await themeConfigRepository.findByKey(input.key)) as ThemeConfig;
}

/** A slide image, stored for a later `updateImagesText`. */
export function describeSlideUpload(file?: Express.Multer.File) {
  if (!file) {
    throw new HttpError(400, 'FILE_REQUIRED', 'file is required');
  }
  return {
    fieldname: file.fieldname,
    originalname: file.originalname,
    mimetype: file.mimetype,
    filename: file.filename,
    size: file.size,
    image_path: toPublicPath(file.path),
  };
}

/**
 * Replaces the slides, then deletes every slide image they no longer use. An empty list
 * changes nothing, as in IH.
 */
export async function updateImagesText(data: Slide[], actor: AuditActor): Promise<void> {
  if (!data.length) return;

  await saveThemeValue(
    THEME_KEY.IMAGES_WITH_TEXT,
    JSON.stringify(data),
    actor,
    'Updated Images with Text in theme config.',
  );
  await removeUnreferencedSlides(data.map((slide) => path.basename(slide.image)));
}

/** Replaces the help tour with any JSON, stored stringified as IH does. */
export async function updateHelpTourConfig(helpTour: unknown, actor: AuditActor): Promise<void> {
  await saveThemeValue(
    THEME_KEY.HELP_TOUR_CONFIG,
    JSON.stringify(helpTour),
    actor,
    'Updated Help Tour in theme config.',
  );
}

/** Deletes an uploaded image. Only paths under `assets/images`; never a bundled default. */
export async function deleteImage(filePath: string): Promise<void> {
  const abs = resolveInside(IMAGES_DIR, filePath);
  if (!abs) {
    throw new HttpError(400, 'INVALID_FILE_PATH', 'filePath must be under assets/images');
  }
  if (isDefaultImage(abs)) {
    throw new HttpError(400, 'DEFAULT_IMAGE_PROTECTED', 'Default images cannot be deleted');
  }
  if (fs.existsSync(abs)) {
    await fs.promises.unlink(abs);
  }
}
