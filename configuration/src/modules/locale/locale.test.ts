import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { Stage4Field } from '@/modules/stage4/stage4.model';
import { MstLanguage } from '@/db/models/mst-language.model';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';
import { findField } from '../../../tests/helpers/fields';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type Json = Record<string, unknown>;
type Section = { key: string; fields: Json[] };

/* eslint-disable @typescript-eslint/no-var-requires */
const seeders: Seeder[] = [
  require('../../db/seeders/20261214000201-mst-stage4.cjs'),
  require('../../db/seeders/20261214000202-dic-config-stage4.cjs'),
  require('../../db/seeders/20261214000301-mst-language.cjs'),
  require('../../db/seeders/20261214000302-mst-locale-setting.cjs'),
  require('../../db/seeders/20261214000303-dic-config-locale.cjs'),
];
const stage4Seed: { toBundleStage4: () => unknown } = require('../../db/seed-data/stage4.cjs');
const localeSeed: { toBundleLocale: () => Json } = require('../../db/seed-data/locale.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();
const WOMAN = 'womanMonitoring';
const NEWBORN = 'newbornMonitoring';

async function entry(key: string): Promise<Json> {
  const row = await DicConfig.findOne({ where: { key } });
  return JSON.parse(row?.value ?? 'null');
}

async function stage4Field(section: string, key: string): Promise<Json | undefined> {
  const { sections } = (await entry('screens.stage4')) as { sections: Section[] };
  return findField(sections.find((s) => s.key === section)?.fields ?? [], key);
}

async function fieldId(section: string, key: string): Promise<number> {
  const row = await Stage4Field.findOne({ where: { section, key } });
  if (!row) throw new Error(`no field ${section}.${key}`);
  return row.id;
}

function setUnit(temperatureUnit: string, auth = adminAuth()) {
  return request(app)
    .put('/api/locale/updateTemperatureUnit')
    .set('Authorization', auth)
    .send({ temperatureUnit });
}

function setRange(id: number, validation: object) {
  return request(app)
    .put(`/api/stage4/updateValidation/${id}`)
    .set('Authorization', adminAuth())
    .send({ validation });
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  for (const seeder of seeders) await seeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: {} });
});

afterAll(async () => {
  await sequelize.close();
});

/** A master-data language by code. */
async function languageId(code: string): Promise<string> {
  const row = await MstLanguage.findOne({ where: { code } });
  if (!row) throw new Error(`no language ${code}`);
  return row.id;
}

function setDefault(code: string, auth = adminAuth()) {
  return request(app)
    .put('/api/locale/updateDefaultLanguage')
    .set('Authorization', auth)
    .send({ code });
}

const LOCALE = {
  languages: [
    { code: 'en', name: 'English', enName: 'English', isDefault: true },
    { code: 'hi', name: 'हिंदी', enName: 'Hindi', isDefault: false },
    { code: 'ne', name: 'नेपाली', enName: 'Nepali', isDefault: false },
  ],
  calendar: null,
  dateFormat: null,
  timeFormat: '12h',
  temperatureUnit: 'degF',
};

describe('GET /api/locale/all', () => {
  it("401 without a token; the config's locale plus the °F unit by default", async () => {
    expect((await request(app).get('/api/locale/all')).status).toBe(401);
    const res = await request(app).get('/api/locale/all').set('Authorization', nurseAuth());
    expect(JSON.stringify(res.body.locale)).toBe(JSON.stringify(LOCALE));
  });

  it('the seeded bundle entry is what the service builds', async () => {
    expect(JSON.stringify(await entry('locale'))).toBe(JSON.stringify(localeSeed.toBundleLocale()));
    await setDefault('hi');
    await setDefault('en');
    expect(JSON.stringify(await entry('locale'))).toBe(JSON.stringify(LOCALE));
  });
});

describe('PUT /api/locale/updateDefaultLanguage', () => {
  it('makes another active language the default, unpublished, audited', async () => {
    expect((await setDefault('ne')).status).toBe(200);
    const { languages } = (await entry('locale')) as { languages: Json[] };
    expect(languages.map((l) => [l.code, l.isDefault])).toEqual([
      ['en', false],
      ['hi', false],
      ['ne', true],
    ]);
    const row = await DicConfig.findOne({ where: { key: 'locale' } });
    expect(row?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('LOCALE DEFAULT LANGUAGE UPDATED');
    expect(audit.description).toBe('Default language changed from en to ne.');
  });

  it('403 for a nurse; 400 for an unknown or inactive language; no-op when unchanged', async () => {
    expect((await setDefault('ne', nurseAuth())).status).toBe(403);
    expect((await setDefault('fr')).body.error.code).toBe('LANGUAGE_NOT_ACTIVE');
    await request(app)
      .delete(`/config/languages/${await languageId('hi')}`)
      .set('Authorization', adminAuth());
    expect((await setDefault('hi')).body.error.code).toBe('LANGUAGE_NOT_ACTIVE');
    await AuditTrail.destroy({ where: {} });
    expect((await setDefault('en')).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });
});

describe('master-data languages', () => {
  it('a new language joins locale.languages, unpublished', async () => {
    const res = await request(app)
      .post('/config/languages')
      .set('Authorization', adminAuth())
      .send({ code: 'bn', name: 'Bengali', nativeName: 'বাংলা', displayOrder: 4 });
    expect(res.status).toBe(201);
    const { languages } = (await entry('locale')) as { languages: Json[] };
    expect(languages[3]).toEqual({
      code: 'bn',
      name: 'বাংলা',
      enName: 'Bengali',
      isDefault: false,
    });
    expect((await DicConfig.findOne({ where: { key: 'locale' } }))?.published).toBe(false);
  });

  it('a deactivated or renamed language updates locale.languages', async () => {
    const hi = await languageId('hi');
    await request(app).delete(`/config/languages/${hi}`).set('Authorization', adminAuth());
    let { languages } = (await entry('locale')) as { languages: Json[] };
    expect(languages.map((l) => l.code)).toEqual(['en', 'ne']);
    await request(app)
      .put(`/config/languages/${await languageId('ne')}`)
      .set('Authorization', adminAuth())
      .send({ name: 'Nepali (Nepal)' });
    ({ languages } = (await entry('locale')) as { languages: Json[] });
    expect(languages[1]).toMatchObject({ code: 'ne', enName: 'Nepali (Nepal)' });
  });

  it('400 DEFAULT_LANGUAGE when deactivating or recoding the default language', async () => {
    const en = await languageId('en');
    const removed = await request(app)
      .delete(`/config/languages/${en}`)
      .set('Authorization', adminAuth());
    expect(removed.status).toBe(400);
    expect(removed.body.error.code).toBe('DEFAULT_LANGUAGE');
    const recoded = await request(app)
      .put(`/config/languages/${en}`)
      .set('Authorization', adminAuth())
      .send({ code: 'en-GB' });
    expect(recoded.body.error.code).toBe('DEFAULT_LANGUAGE');
    const deactivated = await request(app)
      .put(`/config/languages/${en}`)
      .set('Authorization', adminAuth())
      .send({ isActive: false });
    expect(deactivated.body.error.code).toBe('DEFAULT_LANGUAGE');
    expect((await MstLanguage.findByPk(en))?.isActive).toBe(true);
  });
});

describe('PUT /api/locale/updateTemperatureUnit', () => {
  it('403 for a nurse; 400 for an unknown unit', async () => {
    expect((await setUnit('degC', nurseAuth())).status).toBe(403);
    const res = await setUnit('kelvin');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('switches to °C: rewrites locale and Stage 4 unpublished, with one audit entry', async () => {
    expect((await setUnit('degC')).status).toBe(200);
    expect(await entry('locale')).toEqual({ ...LOCALE, temperatureUnit: 'degC' });
    const unpublished = await DicConfig.findAll({ where: { published: false } });
    expect(unpublished.map((row) => row.key).sort()).toEqual(['locale', 'screens.stage4']);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('LOCALE TEMPERATURE UNIT UPDATED');
    expect(audit.description).toBe('Temperature unit changed from degF to degC.');
  });

  it('publishes every Stage 4 temperature in °C', async () => {
    await setUnit('degC');
    expect(await stage4Field(WOMAN, 'temperature')).toMatchObject({
      inputType: 'Decimal',
      validation: { min: 32, max: 42.8, unit: 'degC', decimals: 1 },
      alert: { min: 35, minInclusive: true, max: 37.5, maxInclusive: false },
    });
    expect(await stage4Field(NEWBORN, 'temperature')).toMatchObject({
      inputType: 'Decimal',
      validation: { min: 32, max: 42.8, unit: 'degC', decimals: 1 },
      alert: { min: 36.5, minInclusive: true, max: 37.5, maxInclusive: true },
    });
    const complications = (await stage4Field(WOMAN, 'complicationSignsType'))?.options as Json[];
    expect(complications[1]).toMatchObject({ label: { en: 'Fever (Temp ≥37.5 °C)' } });
    expect(await stage4Field(WOMAN, 'pulse')).toMatchObject({
      validation: { min: 30, max: 250, unit: 'bpm' },
    });
  });

  it('switching back to °F gives the seeded Stage 4 exactly; no stored value changed', async () => {
    const before = await Stage4Field.findAll({ order: [['id', 'ASC']] });
    await setUnit('degC');
    await setUnit('degF');
    expect(JSON.stringify(await entry('screens.stage4'))).toBe(
      JSON.stringify(stage4Seed.toBundleStage4()),
    );
    const after = await Stage4Field.findAll({ order: [['id', 'ASC']] });
    expect(after.map((row) => row.validation)).toEqual(before.map((row) => row.validation));
  });

  it('does nothing when the unit is unchanged', async () => {
    expect((await setUnit('degF')).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });

  it('ships the unit in the published config', async () => {
    await setUnit('degC');
    await request(app).post('/api/config/publish').set('Authorization', adminAuth());
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.body.locale).toEqual({ ...LOCALE, temperatureUnit: 'degC' });
    expect(res.body.screens.stage4.sections[0].fields[3].validation.unit).toBe('degC');
  });
});

describe('Stage 4 temperature ranges in °C', () => {
  it('shows the °C guardrail and range to the admin', async () => {
    await setUnit('degC');
    const res = await request(app).get('/api/stage4/all').set('Authorization', adminAuth());
    const temperature = (res.body.stage4.sections[1].fields as Json[]).find(
      (f) => f.key === 'temperature',
    );
    expect(temperature).toMatchObject({
      validation: { min: 32, max: 42.8, unit: 'degC', decimals: 1 },
      guardrail: { min: 32, max: 42.8, unit: 'degC', decimals: 1 },
    });
  });

  it('takes a range in °C, stores it in °F and publishes it back unchanged', async () => {
    await setUnit('degC');
    const id = await fieldId(WOMAN, 'temperature');
    expect((await setRange(id, { min: 35.1, max: 41 })).status).toBe(200);
    expect((await Stage4Field.findByPk(id))?.validation).toEqual({
      min: 95.18,
      max: 105.8,
      unit: 'degF',
      decimals: 1,
    });
    expect((await stage4Field(WOMAN, 'temperature'))?.validation).toEqual({
      min: 35.1,
      max: 41,
      unit: 'degC',
      decimals: 1,
    });
    await setUnit('degF');
    expect((await stage4Field(WOMAN, 'temperature'))?.validation).toEqual({
      min: 95.2,
      max: 105.8,
      unit: 'degF',
      decimals: 1,
    });
  });

  it.each([
    ['below 32 °C', { min: 31.9, max: 40 }],
    ['above 42.8 °C', { min: 35, max: 42.9 }],
    ['°F numbers', { min: 95, max: 105 }],
    ['the °F unit', { min: 35, max: 40, unit: 'degF' }],
  ])('400 VALIDATION_ERROR for %s', async (_case, validation) => {
    await setUnit('degC');
    const res = await setRange(await fieldId(NEWBORN, 'temperature'), validation);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
