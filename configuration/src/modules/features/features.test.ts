import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { Feature } from '@/modules/features/features.model';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };

/* eslint-disable @typescript-eslint/no-var-requires */
const featuresSeeder: Seeder = require('../../db/seeders/20261211000101-mst-feature.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261211000102-dic-config-features.cjs');
const seedData: { toBundleFeatures: () => unknown } = require('../../db/seed-data/features.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();

async function featureId(key: string): Promise<number> {
  const feature = await Feature.findOne({ where: { key } });
  if (!feature) throw new Error(`no feature ${key}`);
  return feature.id;
}

/** The bundle's `features` entry, parsed. */
async function bundle(): Promise<Record<string, Record<string, unknown>>> {
  const row = await DicConfig.findOne({ where: { key: 'features' } });
  return JSON.parse(row?.value ?? 'null');
}

function setEnabled(id: number | string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/feature/updateIsEnabled/${id}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await featuresSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'features' } });
});

afterAll(async () => {
  await sequelize.close();
});

describe('seed data', () => {
  it('starts with every feature on, as the Phase 1 config has them', async () => {
    expect(await bundle()).toEqual({
      stage4: { isEnabled: true },
      chat: { isEnabled: true },
      videoCall: { isEnabled: true },
      viewLcg: { isEnabled: true, paperSize: 'A4' },
      postpartumReport: { isEnabled: true },
    });
  });

  it('the seeded bundle entry is what the service builds', async () => {
    const id = await featureId('chat');
    await setEnabled(id, { isEnabled: false });
    await setEnabled(id, { isEnabled: true });
    expect(await bundle()).toEqual(seedData.toBundleFeatures());
  });
});

describe('GET /api/feature/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/feature/all')).status).toBe(401);
  });

  it('returns every feature in seed order', async () => {
    const res = await request(app).get('/api/feature/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    expect(res.body.features.map((f: { key: string }) => f.key)).toEqual([
      'stage4',
      'chat',
      'videoCall',
      'viewLcg',
      'postpartumReport',
    ]);
    expect(res.body.features[3]).toMatchObject({
      id: expect.any(Number),
      key: 'viewLcg',
      name: 'View LCG',
      isEnabled: true,
      settings: { paperSize: 'A4' },
      platform: 'Both',
    });
  });
});

describe('GET /api/feature/getByKey/:key', () => {
  it('returns one feature', async () => {
    const res = await request(app).get('/api/feature/getByKey/videoCall').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    expect(res.body.feature).toMatchObject({ key: 'videoCall', isEnabled: true });
  });

  it('404 for an unknown key, with IH\'s message', async () => {
    const res = await request(app).get('/api/feature/getByKey/nope').set('Authorization', nurseAuth());
    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({ code: 'FEATURE_NOT_FOUND', message: 'Feature field not found' });
  });
});

describe('PUT /api/feature/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    expect((await setEnabled(await featureId('chat'), { isEnabled: true }, nurseAuth())).status).toBe(403);
  });

  it('switches a feature off, rewrites the bundle entry unpublished and audits it', async () => {
    const res = await setEnabled(await featureId('chat'), { isEnabled: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    expect((await bundle()).chat).toEqual({ isEnabled: false });
    const entry = await DicConfig.findOne({ where: { key: 'features' } });
    expect(entry?.published).toBe(false);

    const audit = await AuditTrail.findAll();
    expect(audit).toHaveLength(1);
    expect(audit[0].activityType).toBe('FEATURE CONFIG UPDATED');
    expect(audit[0].description).toBe('Disabled "chat" config.');
  });

  it('keeps a feature\'s settings when it is switched', async () => {
    await setEnabled(await featureId('viewLcg'), { isEnabled: false });
    expect((await bundle()).viewLcg).toEqual({ isEnabled: false, paperSize: 'A4' });
  });

  it('does nothing when the value is unchanged', async () => {
    expect((await setEnabled(await featureId('stage4'), { isEnabled: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    const entry = await DicConfig.findOne({ where: { key: 'features' } });
    expect(entry?.published).toBe(true);
  });

  it('404 for an unknown id; 400 for a bad id or body', async () => {
    expect((await setEnabled(9999, { isEnabled: true })).status).toBe(404);
    expect((await setEnabled('abc', { isEnabled: true })).status).toBe(400);
    expect((await setEnabled(await featureId('chat'), { is_enabled: true })).status).toBe(400);
  });
});

describe('publish', () => {
  it('ships features in the published bundle', async () => {
    await setEnabled(await featureId('videoCall'), { isEnabled: false });
    expect((await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status).toBe(200);

    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    expect(res.body.features.videoCall).toEqual({ isEnabled: false });
    expect(res.body.features.chat).toEqual({ isEnabled: true });
  });
});
