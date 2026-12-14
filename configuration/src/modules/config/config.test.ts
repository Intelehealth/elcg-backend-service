import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { DicPublish } from '@/modules/config/publish.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { CONFIGS_DIR } from '@/modules/config/config.service';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';

const app = createApp();

beforeEach(async () => {
  await sequelize.sync({ force: true });
  await DicConfig.bulkCreate([
    { key: 'themeConfig', type: 'array', value: JSON.stringify([{ key: 'logo', value: 'a.png' }]), defaultValue: null },
    { key: 'chat', type: 'boolean', value: '1', defaultValue: null },
    { key: 'welcome', type: 'string', value: 'Hi', defaultValue: null },
  ]);
});

afterAll(async () => {
  await sequelize.close();
});

describe('GET /api/config/getApplicationConfig', () => {
  it('returns every key parsed by its type, without a token', async () => {
    const res = await request(app).get('/api/config/getApplicationConfig');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      schemaVersion: 1,
      profile: {
        id: 'default',
        clientName: 'India',
        countryCode: 'IN',
        updatedAt: '2026-11-26T00:00:00Z',
      },
      themeConfig: [{ key: 'logo', value: 'a.png' }],
      chat: true,
      welcome: 'Hi',
    });
  });

  it('nests a dotted key, so modules can share a parent such as screens', async () => {
    await DicConfig.bulkCreate([
      { key: 'screens.registration', type: 'json', value: '{"sections":[]}', defaultValue: null },
      { key: 'screens.visitDetails', type: 'json', value: '{"fields":[]}', defaultValue: null },
    ]);
    const res = await request(app).get('/api/config/getApplicationConfig');
    expect(res.body.screens).toEqual({
      registration: { sections: [] },
      visitDetails: { fields: [] },
    });
  });
});

describe('GET /api/config/getPublishedConfig', () => {
  it('400 NOTHING_PUBLISHED before the first publish', async () => {
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NOTHING_PUBLISHED');
  });

  it('500 PUBLISHED_CONFIG_MISSING when the bundle file is gone', async () => {
    await DicPublish.create({ name: 'config-1.json', path: 'configs/config-1.json' });
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('PUBLISHED_CONFIG_MISSING');
  });

  it('never reads outside the configs dir', async () => {
    await DicPublish.create({ name: 'evil', path: '../../package.json' });
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('PUBLISHED_CONFIG_MISSING');
  });
});

describe('POST /api/config/publish', () => {
  it('401 without a token, 403 for a nurse', async () => {
    expect((await request(app).post('/api/config/publish')).status).toBe(401);
    const res = await request(app).post('/api/config/publish').set('Authorization', nurseAuth());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AUTH_FORBIDDEN');
  });

  it('publishes every key as version 1 and serves it publicly', async () => {
    const res = await request(app).post('/api/config/publish').set('Authorization', adminAuth());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    const published = await request(app).get('/api/config/getPublishedConfig');
    expect(published.status).toBe(200);
    expect(published.body).toEqual({
      schemaVersion: 1,
      version: 1,
      profile: {
        id: 'default',
        clientName: 'India',
        countryCode: 'IN',
        updatedAt: '2026-11-26T00:00:00Z',
      },
      themeConfig: [{ key: 'logo', value: 'a.png' }],
      chat: true,
      welcome: 'Hi',
      publishedAt: expect.any(String),
      publishedBy: 'Test Admin',
    });
    expect(Object.keys(published.body).slice(0, 3)).toEqual([
      'schemaVersion',
      'version',
      'profile',
    ]);
    expect(new Date(published.body.publishedAt).toISOString()).toBe(published.body.publishedAt);
    expect(published.body).not.toHaveProperty('publishedById');

    const [row] = await DicPublish.findAll();
    expect(row.path).toMatch(/^configs\/config-\d+\.json$/);
    expect(fs.existsSync(path.join(CONFIGS_DIR, path.basename(row.path)))).toBe(true);
    expect(await DicConfig.count({ where: { published: false } })).toBe(0);

    const audit = await AuditTrail.findAll();
    expect(audit).toHaveLength(1);
    expect(audit[0].activityType).toBe('CONFIG PUBLISHED');
    expect(audit[0].description).toBe('Config version 1 published.');
    expect(audit[0].userId).toBe('user-1');
  });

  it('400 NOTHING_TO_PUBLISH when nothing changed, then version 2 after a change', async () => {
    await request(app).post('/api/config/publish').set('Authorization', adminAuth());

    const again = await request(app).post('/api/config/publish').set('Authorization', adminAuth());
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('NOTHING_TO_PUBLISH');

    await DicConfig.update({ value: 'Hello', published: false }, { where: { key: 'welcome' } });
    await request(app).post('/api/config/publish').set('Authorization', adminAuth());

    const published = await request(app).get('/api/config/getPublishedConfig');
    expect(published.body.version).toBe(2);
    expect(published.body.welcome).toBe('Hello');
  });
});
