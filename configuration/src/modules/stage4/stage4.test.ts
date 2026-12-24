import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { Stage4Field } from '@/modules/stage4/stage4.model';
import { RANGE_GUARDRAILS, rangeValidationSchema } from '@/modules/stage4/stage4.dto';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';
import { describeDiscardChanges } from '../../../tests/helpers/discard';
import { allFields, findField } from '../../../tests/helpers/fields';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type Json = Record<string, unknown>;
type Section = { key: string; fields: Json[] } & Json;
type SeedField = { key: string; section: string; validation: Json | null };

/* eslint-disable @typescript-eslint/no-var-requires */
const fieldsSeeder: Seeder = require('../../db/seeders/20261214000201-mst-stage4.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261214000202-dic-config-stage4.cjs');
const seedData: {
  STAGE4_DEFAULTS: SeedField[];
  toBundleStage4: () => { sections: Section[] };
} = require('../../db/seed-data/stage4.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();
const WOMAN = 'womanMonitoring';
const NEWBORN = 'newbornMonitoring';

async function fieldId(section: string, key: string): Promise<number> {
  const row = await Stage4Field.findOne({ where: { section, key } });
  if (!row) throw new Error(`no field ${section}.${key}`);
  return row.id;
}

/** The bundle's `screens.stage4` entry, parsed. */
async function stage4(): Promise<{ sections: Section[] }> {
  const row = await DicConfig.findOne({ where: { key: 'screens.stage4' } });
  return JSON.parse(row?.value ?? 'null');
}

async function bundleField(section: string, key: string): Promise<Json | undefined> {
  return findField((await stage4()).sections.find((s) => s.key === section)?.fields ?? [], key);
}

function put(path: string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/stage4${path}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'screens.stage4' } });
  await MstLanguage.bulkCreate([
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
  ]);
});

afterAll(async () => {
  await sequelize.close();
});

describe('seed data', () => {
  it('every seeded range passes its own schema unchanged', () => {
    for (const { key, section, validation } of seedData.STAGE4_DEFAULTS) {
      const guardrail = RANGE_GUARDRAILS[`${section}.${key}`];
      if (!guardrail) continue;
      expect(JSON.stringify(rangeValidationSchema(guardrail).parse(validation))).toBe(
        JSON.stringify(validation),
      );
    }
  });

  it('the seeded bundle entry is what the service builds', async () => {
    const id = await fieldId(NEWBORN, 'spo2');
    await put(`/updateIsEnabled/${id}`, { isEnabled: false });
    await put(`/updateIsEnabled/${id}`, { isEnabled: true });
    expect(JSON.stringify(await stage4())).toBe(JSON.stringify(seedData.toBundleStage4()));
  });

  it('has the two sections, with keys repeating across them', async () => {
    const { sections } = await stage4();
    expect(sections.map((s) => [s.key, s.fields.length])).toEqual([
      [WOMAN, 12],
      [NEWBORN, 13],
    ]);
  });
});

describe('dependent fields', () => {
  type Opt = { value: string; children?: Json[] };
  const childKeys = (field: Json | undefined, value: string): unknown[] =>
    ((field?.options as Opt[]).find((o) => o.value === value)?.children ?? []).map((c) => c.key);

  it.each([WOMAN, NEWBORN])('nests the %s complication fields two levels deep', async (section) => {
    const { sections } = await stage4();
    const fields = sections.find((s) => s.key === section)?.fields ?? [];
    const signs = fields.find((f) => f.key === 'complicationSigns');
    expect(childKeys(signs, 'Y')).toEqual(['complicationSignsType']);
    expect(childKeys(await bundleField(section, 'complicationSignsType'), 'Other')).toEqual([
      'complicationSignsOther',
    ]);
    expect(fields.find((f) => f.key === 'complicationSignsType')).toBeUndefined();
    expect(((signs?.options as Opt[])[0] as Json).isAlert).toBe(true);
  });
});

describe('GET /api/stage4/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/stage4/all')).status).toBe(401);
  });

  it('returns every field with its guardrail, locks and option rule', async () => {
    const res = await request(app).get('/api/stage4/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    const [woman, newborn]: Section[] = res.body.stage4.sections;
    expect(woman.fields.find((f) => f.key === 'respiratoryRate')).toMatchObject({
      name: 'Respiratory rate (per min) (woman)',
      validation: { min: 10, max: 80, unit: 'perMin' },
      guardrail: { min: 10, max: 98, unit: 'perMin' },
      isLocked: false,
      followsParent: false,
      optionRule: null,
    });
    expect(newborn.fields.find((f) => f.key === 'grunting')).toMatchObject({
      guardrail: null,
      optionRule: { hide: false },
    });
    expect(findField(woman.fields, 'complicationSignsType')).toMatchObject({
      followsParent: true,
      optionRule: { hide: true },
    });
  });
});

describe('PUT /api/stage4/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    const id = await fieldId(NEWBORN, 'spo2');
    expect((await put(`/updateIsEnabled/${id}`, { isEnabled: false }, nurseAuth())).status).toBe(
      403,
    );
  });

  it("hides one section's field only, rewrites the bundle unpublished and audits it", async () => {
    expect(
      (await put(`/updateIsEnabled/${await fieldId(NEWBORN, 'temperature')}`, { isEnabled: false }))
        .status,
    ).toBe(200);
    expect(await bundleField(NEWBORN, 'temperature')).toMatchObject({ isEnabled: false });
    expect(await bundleField(WOMAN, 'temperature')).toMatchObject({ isEnabled: true });
    const entry = await DicConfig.findOne({ where: { key: 'screens.stage4' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 FIELD STATUS UPDATED');
    expect(audit.description).toBe('Disabled "Temperature (newborn)" stage 4 field.');
  });

  it.each([
    [WOMAN, 'complicationSignsType'],
    [WOMAN, 'complicationSignsOther'],
    [NEWBORN, 'complicationSignsType'],
    [NEWBORN, 'complicationSignsOther'],
  ])('400 FIELD_FOLLOWS_PARENT for %s %s', async (section, key) => {
    const res = await put(`/updateIsEnabled/${await fieldId(section, key)}`, { isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });

  it('does nothing when the value is unchanged; 404 for an unknown id', async () => {
    expect(
      (await put(`/updateIsEnabled/${await fieldId(WOMAN, 'plan')}`, { isEnabled: true })).status,
    ).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEnabled/9999', { isEnabled: false })).status).toBe(404);
  });
});

describe('PUT /api/stage4/updateIsMandatory/:id', () => {
  it('makes a field mandatory (every Stage 4 field is seeded optional)', async () => {
    expect(await bundleField(WOMAN, 'assessment')).toMatchObject({ isMandatory: false });
    expect(
      (
        await put(`/updateIsMandatory/${await fieldId(WOMAN, 'assessment')}`, {
          isMandatory: true,
        })
      ).status,
    ).toBe(200);
    expect(await bundleField(WOMAN, 'assessment')).toMatchObject({ isMandatory: true });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 FIELD MANDATORY STATUS UPDATED');
  });

  it('400 FIELD_FOLLOWS_PARENT for a follows-parent field', async () => {
    const res = await put(
      `/updateIsMandatory/${await fieldId(NEWBORN, 'complicationSignsOther')}`,
      {
        isMandatory: false,
      },
    );
    expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });
});

describe('PUT /api/stage4/updateIsEditable/:id', () => {
  it('publishes isEditable after isMandatory, every field editable', async () => {
    const fields = allFields((await stage4()).sections.flatMap((s) => s.fields));
    expect(fields.every((f) => f.isEditable === true)).toBe(true);
    expect(Object.keys(fields[0]).slice(0, 6)).toEqual([
      'key',
      'label',
      'inputType',
      'isEnabled',
      'isMandatory',
      'isEditable',
    ]);
  });

  it("changes one section's field only, rewrites the bundle unpublished and audits it", async () => {
    expect(
      (
        await put(`/updateIsEditable/${await fieldId(WOMAN, 'respiratoryRate')}`, {
          isEditable: false,
        })
      ).status,
    ).toBe(200);
    expect(await bundleField(WOMAN, 'respiratoryRate')).toMatchObject({ isEditable: false });
    expect(await bundleField(NEWBORN, 'respiratoryRate')).toMatchObject({ isEditable: true });
    const entry = await DicConfig.findOne({ where: { key: 'screens.stage4' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 FIELD EDITABLE STATUS UPDATED');
  });

  it('400 FIELD_FOLLOWS_PARENT for a follows-parent field', async () => {
    const res = await put(`/updateIsEditable/${await fieldId(WOMAN, 'complicationSignsType')}`, {
      isEditable: false,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });

  it('403 for a nurse; does nothing when unchanged; 404 for an unknown id', async () => {
    const id = await fieldId(WOMAN, 'pulse');
    expect((await put(`/updateIsEditable/${id}`, { isEditable: false }, nurseAuth())).status).toBe(
      403,
    );
    expect((await put(`/updateIsEditable/${id}`, { isEditable: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEditable/9999', { isEditable: false })).status).toBe(404);
  });
});

describe('PUT /api/stage4/updateValidation/:id', () => {
  it('narrows the pulse range; the unit stays', async () => {
    expect(
      (
        await put(`/updateValidation/${await fieldId(WOMAN, 'pulse')}`, {
          validation: { min: 40, max: 200 },
        })
      ).status,
    ).toBe(200);
    expect((await bundleField(WOMAN, 'pulse'))?.validation).toEqual({
      min: 40,
      max: 200,
      unit: 'bpm',
    });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 FIELD VALIDATION UPDATED');
  });

  it("sets a temperature range with one decimal, in the config's shape", async () => {
    const id = await fieldId(NEWBORN, 'temperature');
    expect(
      (await put(`/updateValidation/${id}`, { validation: { min: 93.2, max: 107.6 } })).status,
    ).toBe(200);
    expect((await bundleField(NEWBORN, 'temperature'))?.validation).toEqual({
      min: 93.2,
      max: 107.6,
      unit: 'degF',
      decimals: 1,
    });
  });

  it('widens the woman respiratory rate up to its guardrail of 98', async () => {
    const id = await fieldId(WOMAN, 'respiratoryRate');
    expect(
      (await put(`/updateValidation/${id}`, { validation: { min: 10, max: 98 } })).status,
    ).toBe(200);
  });

  it.each([
    ['pulse below 30', WOMAN, 'pulse', { min: 29, max: 200 }],
    ['systolic BP above 300', WOMAN, 'systolicBp', { min: 30, max: 301 }],
    ['blood loss above 3000', WOMAN, 'bloodLoss', { min: 0, max: 3001 }],
    ['SpO2 above 100', NEWBORN, 'spo2', { min: 30, max: 101 }],
    ['newborn respiratory rate above 98', NEWBORN, 'respiratoryRate', { min: 10, max: 99 }],
    ['temperature in Celsius', WOMAN, 'temperature', { min: 35, max: 42 }],
    ['temperature with two decimals', WOMAN, 'temperature', { min: 95.55, max: 105 }],
    ['a decimal pulse', WOMAN, 'pulse', { min: 40.5, max: 200 }],
    ['min not below max', WOMAN, 'diastolicBp', { min: 100, max: 100 }],
    ['another unit', WOMAN, 'pulse', { min: 40, max: 200, unit: 'perMin' }],
    ['an unknown property', WOMAN, 'pulse', { min: 40, max: 200, step: 1 }],
  ])('400 VALIDATION_ERROR for %s', async (_case, section, key, validation) => {
    const res = await put(`/updateValidation/${await fieldId(section, key)}`, { validation });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    [WOMAN, 'complicationSignsOther'],
    [WOMAN, 'hematoma'],
    [NEWBORN, 'plan'],
  ])('400 VALIDATION_NOT_CONFIGURABLE for %s %s', async (section, key) => {
    const res = await put(`/updateValidation/${await fieldId(section, key)}`, {
      validation: { min: 1, max: 2 },
    });
    expect(res.body.error.code).toBe('VALIDATION_NOT_CONFIGURABLE');
  });
});

describe('PUT /api/stage4/updateLabel/:id', () => {
  it('renames a field in one section per language', async () => {
    const label = { en: 'Pulse rate', hi: 'नाड़ी' };
    expect((await put(`/updateLabel/${await fieldId(WOMAN, 'pulse')}`, { label })).status).toBe(
      200,
    );
    expect(await bundleField(WOMAN, 'pulse')).toMatchObject({ label });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 FIELD LABEL UPDATED');
  });
});

describe('PUT /api/stage4/updateOption/:id', () => {
  it('relabels a Yes / No answer and keeps its alert flag', async () => {
    const id = await fieldId(NEWBORN, 'grunting');
    expect(
      (await put(`/updateOption/${id}`, { value: 'Y', label: { en: 'Yes', hi: 'हाँ' } })).status,
    ).toBe(200);
    expect((await bundleField(NEWBORN, 'grunting'))?.options).toEqual([
      { value: 'Y', label: { en: 'Yes', hi: 'हाँ' }, isEnabled: true, isAlert: true },
      { value: 'N', label: { en: 'No' }, isEnabled: true },
    ]);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 4 OPTION UPDATED');
  });

  it('will not hide a Yes / No answer', async () => {
    const res = await put(`/updateOption/${await fieldId(WOMAN, 'hematoma')}`, {
      value: 'N',
      isEnabled: false,
    });
    expect(res.body.error.code).toBe('OPTION_HIDE_NOT_ALLOWED');
  });

  it.each([
    [WOMAN, 'Moderate pallor'],
    [NEWBORN, 'Sepsis'],
  ])('hides a %s complication', async (section, value) => {
    const id = await fieldId(section, 'complicationSignsType');
    expect((await put(`/updateOption/${id}`, { value, isEnabled: false })).status).toBe(200);
    const options = (await bundleField(section, 'complicationSignsType'))?.options as Json[];
    expect(options.find((o) => o.value === value)).toMatchObject({ isEnabled: false });
  });

  it('keeps at least one complication shown', async () => {
    const id = await fieldId(NEWBORN, 'complicationSignsType');
    for (const value of ['Respiratory distress', 'Hypothermia', 'Sepsis', 'Poor feeding']) {
      expect((await put(`/updateOption/${id}`, { value, isEnabled: false })).status).toBe(200);
    }
    const res = await put(`/updateOption/${id}`, { value: 'Other', isEnabled: false });
    expect(res.body.error.code).toBe('LAST_OPTION');
  });

  it('400 OPTIONS_NOT_CONFIGURABLE for a field without options', async () => {
    const pulse = await put(`/updateOption/${await fieldId(WOMAN, 'pulse')}`, {
      value: 'Y',
      label: { en: 'x' },
    });
    expect(pulse.body.error.code).toBe('OPTIONS_NOT_CONFIGURABLE');
  });
});

describe('publish', () => {
  it('ships Stage 4 under screens.stage4', async () => {
    await put(`/updateIsEnabled/${await fieldId(NEWBORN, 'spo2')}`, { isEnabled: false });
    expect(
      (await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status,
    ).toBe(200);
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    expect(res.body.screens.stage4.sections[1].fields).toContainEqual(
      expect.objectContaining({ key: 'spo2', isEnabled: false }),
    );
  });
});

describeDiscardChanges(app, '/api/stage4', 'screens.stage4');
