import fs from 'fs';
import path from 'path';
import jwt, { Algorithm, JwtPayload } from 'jsonwebtoken';
import { NextFunction, Request, Response } from 'express';
import { env } from '@/config/env';
import { HttpError } from '@/middleware/error-handler';
import { logger } from '@/utils/logger';

/**
 * JWT validation middleware. Portal does NOT issue tokens — only validates
 * tokens signed by auth-gateway, using the same RS256 public key.
 *
 * Claims of an access token minted by auth-gateway (`signAccessToken`), kept in sync with
 * its `AccessTokenClaims` by hand as portal does: `sub` is the OpenMRS user uuid, `role`
 * the user's first OpenMRS role, `roles` all of them, `name` the user's first and last name.
 */
export interface JwtClaims {
  sub: string;
  jti: string;
  exp: number;
  iat: number;
  iss: string;
  aud: string;
  typ: 'access';
  username: string;
  role: string;
  /** Every OpenMRS role; absent from tokens issued before auth-gateway added it. */
  roles?: string[];
  /** First and last name; absent from tokens issued before auth-gateway added it. */
  name?: string;
}

/** The signed-in user, as the routes use it. */
export interface RequestUser {
  userId: string;
  /** Who the user is in `publishedBy` and audit entries: first and last name, else the username. */
  name: string;
  roles: string[];
  jti: string;
  exp: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: RequestUser;
    accessToken?: string;
  }
}

function toRequestUser(claims: JwtClaims): RequestUser {
  return {
    userId: claims.sub,
    name: (typeof claims.name === 'string' && claims.name.trim()) || claims.username,
    roles: Array.isArray(claims.roles) ? claims.roles : claims.role ? [claims.role] : [],
    jti: claims.jti,
    exp: claims.exp,
  };
}

let publicKey: string | null = null;
function loadPublicKey(): string {
  if (publicKey) return publicKey;
  const abs = path.isAbsolute(env.JWT_PUBLIC_KEY_PATH)
    ? env.JWT_PUBLIC_KEY_PATH
    : path.resolve(process.cwd(), env.JWT_PUBLIC_KEY_PATH);
  publicKey = fs.readFileSync(abs, 'utf8');
  return publicKey;
}

const ALG: Algorithm = env.JWT_ALGORITHM;

/**
 * Verifies an auth-gateway access token: RS256 signature, issuer, audience, expiry, and
 * that it is an access token (`typ: 'access'`, with a subject and username). A refresh or
 * password-reset token, or any other shape, is refused rather than half-read.
 */
export function verifyAccessToken(token: string): JwtClaims | null {
  let decoded: JwtPayload | string;
  try {
    decoded = jwt.verify(token, loadPublicKey(), {
      algorithms: [ALG],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
  } catch (err) {
    logger.debug({ err: (err as Error).message }, 'JWT verify failed');
    return null;
  }
  if (
    typeof decoded === 'string' ||
    decoded.typ !== 'access' ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.username !== 'string'
  ) {
    logger.debug({ typ: typeof decoded === 'string' ? null : decoded.typ }, 'Not an access token');
    return null;
  }
  return decoded as JwtClaims;
}

/**
 * Bearer JWT guard — rejects missing / invalid / expired tokens.
 *
 * NOTE: Portal does NOT check the blacklist directly. The auth-gateway is the
 * sole place blacklist entries are written; portal trusts the access token's
 * 15-min TTL. When you logout, the token still works on portal until it expires.
 * If we need cross-service revocation faster than 15 min, we'd add a shared
 * Redis (deferred to Phase 2 per Satyadeep #5) OR a portal-side cache of the
 * blacklist table.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.header('Authorization') ?? '';
  if (!header.startsWith('Bearer ')) {
    return next(new HttpError(401, 'AUTH_REQUIRED', 'Authorization header missing'));
  }
  const token = header.slice('Bearer '.length).trim();
  const claims = verifyAccessToken(token);
  if (!claims) {
    return next(new HttpError(401, 'AUTH_INVALID_TOKEN', 'Token is invalid or expired'));
  }
  req.user = toRequestUser(claims);
  req.accessToken = token;
  next();
}

/** Soft variant — attaches req.user if a valid token is present; doesn't reject. */
export function attachUserIfPresent(req: Request, _res: Response, next: NextFunction): void {
  const header = req.header('Authorization') ?? '';
  if (header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    const claims = verifyAccessToken(token);
    if (claims) {
      req.user = toRequestUser(claims);
      req.accessToken = token;
    }
  }
  next();
}
