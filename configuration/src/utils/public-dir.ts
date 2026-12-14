import path from 'path';
import { env } from '@/config/env';

/** Absolute path of the directory served as static files (IH: `dist/public`). */
export const PUBLIC_DIR = path.resolve(process.cwd(), env.PUBLIC_DIR);

/**
 * `<PUBLIC_DIR>/assets/images/logo.png` → `assets/images/logo.png`: the form IH stores
 * in the DB and clients prefix with the service URL.
 */
export function toPublicPath(absPath: string): string {
  return path.relative(PUBLIC_DIR, absPath).split(path.sep).join('/');
}

/**
 * Resolves a stored public path, or returns null when it points outside `baseDir`
 * (`../`, absolute paths). Every file delete goes through this: IH deleted whatever
 * path the request sent.
 */
export function resolveInside(baseDir: string, publicPath: string): string | null {
  const abs = path.resolve(PUBLIC_DIR, publicPath);
  const rel = path.relative(baseDir, abs);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return abs;
}
