import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { DicPublish } from '@/modules/config/publish.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { CONFIGS_DIR } from '@/modules/config/config.service';
import { adminAuth, nurseAuth, signTestToken } from '../../../tests/helpers/tokens';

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
    expect(res.body).toEqual({
      success: true,
      version: 1,
      keys: ['themeConfig', 'chat', 'welcome'],
    });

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
      publishedBy: 'testadmin',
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

function publish(body?: object) {
  const req = request(app).post('/api/config/publish').set('Authorization', adminAuth());
  return body ? req.send(body) : req;
}

async function change(key: string, value: string): Promise<void> {
  await DicConfig.update({ value, published: false }, { where: { key } });
}

function status() {
  return request(app).get('/api/config/status').set('Authorization', nurseAuth());
}

type KeyStatus = { key: string; published: boolean; lastPublish: { version: number } | null };

async function statusOf(key: string): Promise<KeyStatus | undefined> {
  return ((await status()).body.keys as KeyStatus[]).find((k) => k.key === key);
}

describe('POST /api/config/publish { keys }: one section at a time', () => {
  it("ships only the given keys' changes; other keys keep their published value and stay pending", async () => {
    await publish();
    await change('welcome', 'Hello');
    await change('chat', '0');

    const res = await publish({ keys: ['welcome'] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, version: 2, keys: ['welcome'] });

    const published = (await request(app).get('/api/config/getPublishedConfig')).body;
    expect(published).toMatchObject({
      version: 2,
      welcome: 'Hello',
      chat: true,
      publishedBy: 'testadmin',
    });
    expect(Object.keys(published)).toEqual([
      'schemaVersion',
      'version',
      'profile',
      'themeConfig',
      'chat',
      'welcome',
      'publishedAt',
      'publishedBy',
    ]);

    expect(await statusOf('welcome')).toMatchObject({
      published: true,
      lastPublish: { version: 2 },
    });
    expect(await statusOf('chat')).toMatchObject({ published: false, lastPublish: { version: 1 } });
    expect(await statusOf('themeConfig')).toMatchObject({
      published: true,
      lastPublish: { version: 1 },
    });

    const audit = await AuditTrail.findAll({ order: [['id', 'ASC']] });
    expect(audit.map((a) => a.description)).toEqual([
      'Config version 1 published.',
      'Config version 2 published: welcome.',
    ]);
  });

  it('a later publish of everything ships the rest; unchanged keys keep their version', async () => {
    await publish();
    await change('welcome', 'Hello');
    await change('chat', '0');
    await publish({ keys: ['welcome'] });

    expect((await publish()).body).toEqual({ success: true, version: 3, keys: ['chat'] });
    expect((await request(app).get('/api/config/getPublishedConfig')).body).toMatchObject({
      version: 3,
      chat: false,
      welcome: 'Hello',
    });
    expect(await statusOf('chat')).toMatchObject({ published: true, lastPublish: { version: 3 } });
    expect(await statusOf('welcome')).toMatchObject({ lastPublish: { version: 2 } });
    expect(await statusOf('themeConfig')).toMatchObject({ lastPublish: { version: 1 } });
  });

  it('keeps the other parts of a dotted parent such as screens', async () => {
    await DicConfig.bulkCreate([
      { key: 'screens.registration', type: 'json', value: '{"sections":[]}', defaultValue: null },
      { key: 'screens.visitDetails', type: 'json', value: '{"fields":[]}', defaultValue: null },
    ]);
    await publish();
    await change('screens.registration', '{"sections":[1]}');
    await change('screens.visitDetails', '{"fields":[1]}');

    await publish({ keys: ['screens.registration'] });
    expect((await request(app).get('/api/config/getPublishedConfig')).body.screens).toEqual({
      registration: { sections: [1] },
      visitDetails: { fields: [] },
    });
  });

  it('before any publish, ships only the given keys', async () => {
    await publish({ keys: ['themeConfig'] });
    const published = (await request(app).get('/api/config/getPublishedConfig')).body;
    expect(published.themeConfig).toEqual([{ key: 'logo', value: 'a.png' }]);
    expect(published).not.toHaveProperty('chat');
    expect(published).not.toHaveProperty('welcome');
    expect(await statusOf('chat')).toEqual({ key: 'chat', published: false, hasChanges: true, lastPublish: null });
  });

  it('400 NOTHING_TO_PUBLISH when the given keys have no change, even if others do', async () => {
    await publish();
    await change('chat', '0');
    const res = await publish({ keys: ['welcome'] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NOTHING_TO_PUBLISH');
    expect(await DicPublish.count()).toBe(1);
  });

  it('400 UNKNOWN_CONFIG_KEY for a key that does not exist; 400 for an empty list', async () => {
    const unknown = await publish({ keys: ['welcome', 'nope'] });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe('UNKNOWN_CONFIG_KEY');
    expect(unknown.body.error.message).toContain('nope');
    expect((await publish({ keys: [] })).status).toBe(400);
    expect(await DicPublish.count()).toBe(0);
  });

  it('500 PUBLISHED_CONFIG_MISSING when the last bundle file is gone', async () => {
    await DicPublish.create({ name: 'config-1.json', path: 'configs/config-1.json' });
    const res = await publish({ keys: ['welcome'] });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('PUBLISHED_CONFIG_MISSING');
  });
});

describe('GET /api/config/status', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/config/status')).status).toBe(401);
  });

  it('before any publish: no version, every key unpublished', async () => {
    const res = await status();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      latest: null,
      keys: [
        { key: 'themeConfig', published: false, hasChanges: true, lastPublish: null },
        { key: 'chat', published: false, hasChanges: true, lastPublish: null },
        { key: 'welcome', published: false, hasChanges: true, lastPublish: null },
      ],
    });
  });

  it('after a publish: the version, when and by whom, for the bundle and each key', async () => {
    await publish();
    const { body } = await status();
    const info = { version: 1, publishedAt: expect.any(String), publishedBy: 'testadmin' };
    expect(body.latest).toEqual(info);
    expect(body.keys[0]).toEqual({
      key: 'themeConfig',
      published: true,
      hasChanges: false,
      lastPublish: info,
    });
    expect(new Date(body.latest.publishedAt).toISOString()).toBe(body.latest.publishedAt);
  });

  it('before any publish, a key with a default has changes only once it differs from it', async () => {
    await DicConfig.update({ defaultValue: '1' }, { where: { key: 'chat' } });
    await DicConfig.update({ defaultValue: 'Hello' }, { where: { key: 'welcome' } });
    const { body } = await status();
    const changes = (key: string) =>
      body.keys.find((k: { key: string }) => k.key === key).hasChanges;
    expect(changes('chat')).toBe(false);
    expect(changes('welcome')).toBe(true);
  });

  it('once published, a key has changes until the next publish', async () => {
    await publish();
    await DicConfig.update({ value: '0', published: false }, { where: { key: 'chat' } });
    const { body } = await status();
    expect(body.keys.find((k: { key: string }) => k.key === 'chat')).toMatchObject({
      published: false,
      hasChanges: true,
    });
  });
});

describe("the publisher's name", () => {
  it("is the token's first and last name in the bundle, the status and the audit entry", async () => {
    const named = `Bearer ${signTestToken('Admin', 'access', { name: 'Sakshi Patil' })}`;
    expect((await request(app).post('/api/config/publish').set('Authorization', named)).status).toBe(200);

    expect((await request(app).get('/api/config/getPublishedConfig')).body.publishedBy).toBe('Sakshi Patil');
    const status = await request(app).get('/api/config/status').set('Authorization', named);
    expect(status.body.latest.publishedBy).toBe('Sakshi Patil');
    const [audit] = await AuditTrail.findAll();
    expect(audit.userName).toBe('Sakshi Patil');
  });
});
