import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

/**
 * Mints an access token exactly as auth-gateway's `signAccessToken` does
 * (`{ typ: 'access', username, role, roles }`, subject = the OpenMRS user uuid), signed with the
 * throwaway key `tests/setup.ts` writes to `keys/`.
 */
export function signTestToken(role: string, typ = 'access', claims: object = {}): string {
  const privateKey = fs.readFileSync(
    path.resolve(process.cwd(), 'keys', 'jwt-private.pem'),
    'utf8',
  );
  return jwt.sign({ typ, username: 'testadmin', role, roles: [role], ...claims }, privateKey, {
    algorithm: 'RS256',
    expiresIn: '15m',
    issuer: 'elcg-auth-gateway',
    audience: 'elcg-clients',
    subject: 'user-1',
    jwtid: 'test-jti',
  });
}

export const nurseAuth = (): string => `Bearer ${signTestToken('Nurse')}`;
export const adminAuth = (): string => `Bearer ${signTestToken('Admin')}`;
