import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

/**
 * Mints an access token the way auth-gateway does, signed with the throwaway key
 * `tests/setup.ts` writes to `keys/`.
 */
export function signTestToken(roles: string[]): string {
  const privateKey = fs.readFileSync(path.resolve(process.cwd(), 'keys', 'jwt-private.pem'), 'utf8');
  return jwt.sign(
    { data: { sessionId: 'sess', userId: 'user-1', name: 'Test Admin', roles } },
    privateKey,
    {
      algorithm: 'RS256',
      expiresIn: '15m',
      issuer: 'elcg-auth-gateway',
      audience: 'elcg-clients',
      jwtid: 'test-jti',
    },
  );
}

export const nurseAuth = (): string => `Bearer ${signTestToken(['Nurse'])}`;
export const adminAuth = (): string => `Bearer ${signTestToken(['Admin'])}`;
