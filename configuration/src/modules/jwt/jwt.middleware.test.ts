import fs from 'fs';
import path from 'path';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { requireAuth } from '@/modules/jwt/jwt.middleware';
import { ADMIN_ROLES, requireRoles } from '@/modules/jwt/roles.middleware';
import { errorHandler } from '@/middleware/error-handler';
import { signTestToken } from '../../../tests/helpers/tokens';

/** A route behind the same guards as every admin write, echoing the signed-in user. */
const app = express();
app.get('/me', requireAuth, (req, res) => res.json(req.user));
app.get('/admin', requireAuth, requireRoles(...ADMIN_ROLES), (_req, res) => res.json({ ok: true }));
app.use(errorHandler);

const privateKey = (): string =>
  fs.readFileSync(path.resolve(process.cwd(), 'keys', 'jwt-private.pem'), 'utf8');

function sign(payload: object, subject?: string): string {
  return jwt.sign(payload, privateKey(), {
    algorithm: 'RS256',
    expiresIn: '15m',
    issuer: 'elcg-auth-gateway',
    audience: 'elcg-clients',
    jwtid: 'jti-1',
    ...(subject ? { subject } : {}),
  });
}

const get = (url: string, token: string) =>
  request(app).get(url).set('Authorization', `Bearer ${token}`);

describe('requireAuth with auth-gateway access tokens', () => {
  it('reads sub, username and role', async () => {
    const res = await get('/me', signTestToken('Nurse'));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ userId: 'user-1', name: 'testadmin', roles: ['Nurse'] });
  });

  it("names the user by the token's first and last name, else its username", async () => {
    const named = sign(
      { typ: 'access', username: 'admin', role: 'Admin', name: 'Sakshi Patil' },
      'u-2',
    );
    expect((await get('/me', named)).body).toMatchObject({ userId: 'u-2', name: 'Sakshi Patil' });

    const blank = sign({ typ: 'access', username: 'admin', role: 'Admin', name: '  ' }, 'u-2');
    expect((await get('/me', blank)).body).toMatchObject({ name: 'admin' });
  });

  it.each([
    ['a refresh token', signTestToken('Admin', 'refresh')],
    ['a password-reset token', signTestToken('Admin', 'password_reset')],
    ['the old { data } shape', sign({ data: { userId: 'u', name: 'n', roles: ['Admin'] } })],
    ['a token without a subject', sign({ typ: 'access', username: 'x', role: 'Admin' })],
  ])('401 AUTH_INVALID_TOKEN for %s, never a 500', async (_case, token) => {
    const res = await get('/me', token);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('AUTH_INVALID_TOKEN');
  });
});

describe('requireRoles(ADMIN_ROLES) on the token roles', () => {
  it('lets a user through whose admin role is not the first one', async () => {
    const token = sign(
      {
        typ: 'access',
        username: 'admin',
        role: 'Provider',
        roles: ['Provider', 'Organizational: System Administrator'],
      },
      'user-3',
    );
    expect((await get('/admin', token)).status).toBe(200);
  });

  it('403 when none of the roles is an admin role', async () => {
    const token = sign(
      {
        typ: 'access',
        username: 'n',
        role: 'Provider',
        roles: ['Provider', 'Organizational: Nurse'],
      },
      'user-4',
    );
    expect((await get('/admin', token)).status).toBe(403);
  });

  it('falls back to the single role in a token without roles', async () => {
    const token = sign(
      { typ: 'access', username: 'admin', role: 'Organizational: System Administrator' },
      'user-5',
    );
    expect((await get('/admin', token)).status).toBe(200);
  });

  it.each(['Admin', 'System Administrator', 'Organizational: System Administrator'])(
    'lets %s through',
    async (role) => {
      expect((await get('/admin', signTestToken(role))).status).toBe(200);
    },
  );

  it.each(['Nurse', 'Doctor', 'System Developer', ''])('403 for role "%s"', async (role) => {
    const res = await get('/admin', sign({ typ: 'access', username: 'x', role }, 'user-2'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AUTH_FORBIDDEN');
  });
});
