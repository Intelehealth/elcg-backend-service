import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { VisitDetailsField } from '@/modules/visit-details/visit-details.model';
import { FIELD_VALIDATION_SCHEMAS } from '@/modules/visit-details/visit-details.dto';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';
import { describeDiscardChanges } from '../../../tests/helpers/discard';
import { allFields, findField } from '../../../tests/helpers/fields';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type SeedField = { key: string; validation: Record<string, unknown> | null };
type Json = Record<string, unknown>;
type Option = { value: string; label: Record<string, string>; isEnabled: boolean };

/* eslint-disable @typescript-eslint/no-var-requires */
const fieldsSeeder: Seeder = require('../../db/seeders/20261211000201-mst-visit-details.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261211000202-dic-config-visit-details.cjs');
const seedData: {
  VISIT_DETAILS_DEFAULTS: SeedField[];
  toBundleVisitDetails: () => unknown;
} = require('../../db/seed-data/visit-details.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();

async function fieldId(key: string): Promise<number> {
  const row = await VisitDetailsField.findOne({ where: { key } });
  if (!row) throw new Error(`no field ${key}`);
  return row.id;
}

type Section = { key: string; label: Json; isEnabled: boolean; fields: Json[] };

/** The bundle's `screens.visitDetails` entry, parsed. */
async function visitDetails(): Promise<{ sections: Section[]; parityVsAge: Json }> {
  const row = await DicConfig.findOne({ where: { key: 'screens.visitDetails' } });
  return JSON.parse(row?.value ?? 'null');
}

/** Every section's top-level fields, in order. */
const topFields = (vd: { sections: Section[] }): Json[] => vd.sections.flatMap((s) => s.fields);

async function bundleField(key: string): Promise<Json | undefined> {
  return findField(topFields(await visitDetails()), key);
}

function put(path: string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/visitDetails${path}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'screens.visitDetails' } });
  await MstLanguage.bulkCreate([
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
  ]);
});

afterAll(async () => {
  await sequelize.close();
});

describe('seed data', () => {
  it('every seeded validation passes its own schema unchanged', () => {
    for (const { key, validation } of seedData.VISIT_DETAILS_DEFAULTS) {
      const schema = FIELD_VALIDATION_SCHEMAS[key];
      if (!schema) continue;
      expect(schema.parse(validation)).toEqual(validation);
    }
  });

  it('the seeded bundle entry is what the service builds', async () => {
    const id = await fieldId('bedNumber');
    await put(`/updateIsEnabled/${id}`, { isEnabled: false });
    await put(`/updateIsEnabled/${id}`, { isEnabled: true });
    expect(JSON.stringify(await visitDetails())).toBe(JSON.stringify(seedData.toBundleVisitDetails()));
  });
});

describe('dependent fields', () => {
  type Opt = { value: string; children?: Json[] };
  const childKeys = (field: Json | undefined, value: string): unknown[] =>
    ((field?.options as Opt[]).find((o) => o.value === value)?.children ?? []).map((c) => c.key);

  it('publishes each one under the option that reveals it, as the Phase 1 config does', async () => {
    const fields = topFields(await visitDetails());
    const top = (key: string) => fields.find((f) => f.key === key);
    expect(childKeys(top('ruptureMembraneStatus'), 'Known')).toEqual(['rupturedMembranesDate', 'rupturedMembranesTime']);
    expect(childKeys(top('riskFactors'), 'Other')).toEqual(['riskFactorsOther']);
    expect(fields.map((f) => f.key)).not.toContain('riskFactorsOther');
  });
});

describe('sections', () => {
  it("publishes the config's three sections, each with its fields in order", async () => {
    const { sections } = await visitDetails();
    expect(sections.map((s) => [s.key, s.label, s.isEnabled])).toEqual([
      ['admission', { en: 'Admission' }, true],
      ['obstetricHistory', { en: 'Obstetric history' }, true],
      ['labourDetails', { en: 'Labour details' }, true],
    ]);
    expect(sections.map((s) => s.fields.map((f) => f.key))).toEqual([
      ['admissionDate', 'admissionTime', 'hospitalId', 'bedNumber', 'primaryDoctor', 'secondaryDoctor'],
      ['lmp', 'edd', 'totalBirth', 'totalAbortion', 'gravida', 'riskFactors'],
      ['labourOnset', 'activeLabourDate', 'activeLabourTime', 'ruptureMembraneStatus'],
    ]);
    expect(Object.keys(await visitDetails())).toEqual(['sections', 'parityVsAge']);
  });

  it('no longer has Hospital / Maternity; admission time cannot be in the future', async () => {
    const all = allFields(topFields(await visitDetails())).map((f) => f.key);
    expect(all).toHaveLength(19);
    expect(all).not.toContain('hospitalMaternity');
    expect(all).not.toContain('hospitalMaternityOther');
    expect(await bundleField('admissionTime')).toMatchObject({
      validation: { maxTime: { value: 0, unit: 'minutes' } },
    });
  });
});

describe('GET /api/visitDetails/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/visitDetails/all')).status).toBe(401);
  });

  it('returns every field with its admin details', async () => {
    const res = await request(app).get('/api/visitDetails/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    const { sections } = res.body.visitDetails;
    expect(sections.map((s: Section) => s.key)).toEqual(['admission', 'obstetricHistory', 'labourDetails']);
    expect(topFields(res.body.visitDetails)).toHaveLength(16);
    expect(allFields(topFields(res.body.visitDetails))).toHaveLength(19);
    expect(sections[1].fields[2]).toMatchObject({
      id: expect.any(Number),
      name: 'Parity',
      section: 'obstetricHistory',
      key: 'totalBirth',
      isLocked: true,
      validation: { min: 0, max: 15 },
    });
  });
});

describe('PUT /api/visitDetails/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    expect((await put(`/updateIsEnabled/${await fieldId('bedNumber')}`, { isEnabled: false }, nurseAuth())).status).toBe(403);
  });

  it('hides a field, rewrites the bundle entry unpublished and audits it', async () => {
    expect((await put(`/updateIsEnabled/${await fieldId('secondaryDoctor')}`, { isEnabled: false })).status).toBe(200);
    expect(await bundleField('secondaryDoctor')).toMatchObject({ isEnabled: false });
    const entry = await DicConfig.findOne({ where: { key: 'screens.visitDetails' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('VISIT DETAILS FIELD STATUS UPDATED');
    expect(audit.description).toBe('Disabled "Secondary Doctor" visit details field.');
  });

  it.each(['admissionDate', 'totalBirth', 'gravida', 'rupturedMembranesDate', 'labourOnset', 'primaryDoctor'])(
    '400 FIELD_LOCKED for %s',
    async (key) => {
      const res = await put(`/updateIsEnabled/${await fieldId(key)}`, { isEnabled: false });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('FIELD_LOCKED');
    },
  );

  it('does nothing when the value is unchanged; 404 / 400 for bad input', async () => {
    expect((await put(`/updateIsEnabled/${await fieldId('bedNumber')}`, { isEnabled: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEnabled/9999', { isEnabled: false })).status).toBe(404);
    expect((await put('/updateIsEnabled/abc', { isEnabled: false })).status).toBe(400);
  });
});

describe('PUT /api/visitDetails/updateIsMandatory/:id', () => {
  it('makes a configurable field mandatory', async () => {
    expect((await put(`/updateIsMandatory/${await fieldId('hospitalId')}`, { isMandatory: true })).status).toBe(200);
    expect(await bundleField('hospitalId')).toMatchObject({ isMandatory: true });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('VISIT DETAILS FIELD MANDATORY STATUS UPDATED');
  });

  it('400 FIELD_LOCKED for a locked field', async () => {
    expect((await put(`/updateIsMandatory/${await fieldId('lmp')}`, { isMandatory: false })).status).toBe(400);
  });
});

describe('PUT /api/visitDetails/updateIsEditable/:id', () => {
  it('publishes isEditable after isMandatory, as the config has it, and returns it to admins', async () => {
    const fields = topFields(await visitDetails());
    expect(allFields(fields).filter((f) => f.isEditable === false).map((f) => f.key)).toEqual(['edd', 'gravida']);
    expect(Object.keys(fields[0]).slice(0, 6)).toEqual(['key', 'label', 'inputType', 'isEnabled', 'isMandatory', 'isEditable']);
    const res = await request(app).get('/api/visitDetails/all').set('Authorization', adminAuth());
    expect(res.body.visitDetails.sections[0].fields[0]).toMatchObject({ key: 'admissionDate', isEditable: true });
  });

  it('changes a locked field too, rewrites the bundle entry unpublished and audits it', async () => {
    expect((await put(`/updateIsEditable/${await fieldId('admissionDate')}`, { isEditable: false })).status).toBe(200);
    expect(await bundleField('admissionDate')).toMatchObject({ isEditable: false });
    const entry = await DicConfig.findOne({ where: { key: 'screens.visitDetails' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('VISIT DETAILS FIELD EDITABLE STATUS UPDATED');
    expect(audit.description).toBe('"Admission Date" visit details field marked as not editable.');
  });

  it('403 for a nurse; does nothing when unchanged; 404 / 400 for bad input', async () => {
    const id = await fieldId('bedNumber');
    expect((await put(`/updateIsEditable/${id}`, { isEditable: false }, nurseAuth())).status).toBe(403);
    expect((await put(`/updateIsEditable/${id}`, { isEditable: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEditable/9999', { isEditable: false })).status).toBe(404);
    expect((await put(`/updateIsEditable/${id}`, { isEditable: 'no' })).status).toBe(400);
  });
});

describe('PUT /api/visitDetails/updateValidation/:id', () => {
  it('narrows the parity maximum; the minimum stays 0', async () => {
    expect((await put(`/updateValidation/${await fieldId('totalBirth')}`, { validation: { max: 10 } })).status).toBe(200);
    expect(await bundleField('totalBirth')).toMatchObject({ validation: { min: 0, max: 10 } });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('VISIT DETAILS FIELD VALIDATION UPDATED');
  });

  it('sets the hospital ID and bed number maximum lengths in the config\'s shape', async () => {
    expect((await put(`/updateValidation/${await fieldId('hospitalId')}`, { validation: { maxLength: 20 } })).status).toBe(200);
    expect((await bundleField('hospitalId'))?.validation).toEqual({ pattern: null, allowedSymbols: '', minLength: 1, maxLength: 20 });
    expect((await put(`/updateValidation/${await fieldId('bedNumber')}`, { validation: { maxLength: 10 } })).status).toBe(200);
    expect((await bundleField('bedNumber'))?.validation).toEqual({ pattern: null, allowedSymbols: '', minLength: 1, maxLength: 10 });
  });

  it.each([
    ['parity above 15', 'totalBirth', { max: 16 }],
    ['abortions above 8', 'totalAbortion', { max: 9 }],
    ['a parity minimum other than 0', 'totalBirth', { min: 1, max: 10 }],
    ['hospital ID longer than 20', 'hospitalId', { maxLength: 21 }],
    ['bed number longer than 10', 'bedNumber', { maxLength: 11 }],
    ['a pattern', 'bedNumber', { maxLength: 5, pattern: '^[0-9]+$' }],
    ['allowed symbols', 'hospitalId', { maxLength: 10, allowedSymbols: '-' }],
  ])('400 VALIDATION_ERROR for %s', async (_case, key, validation) => {
    const res = await put(`/updateValidation/${await fieldId(key)}`, { validation });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each(['admissionDate', 'lmp', 'gravida', 'riskFactorsOther'])('400 VALIDATION_NOT_CONFIGURABLE for %s', async (key) => {
    const res = await put(`/updateValidation/${await fieldId(key)}`, { validation: { max: 1 } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_NOT_CONFIGURABLE');
  });
});

describe('PUT /api/visitDetails/updateSettings/:id', () => {
  it('is gone: nothing in the visit details has a setting an admin may change', async () => {
    const res = await put(`/updateSettings/${await fieldId('bedNumber')}`, { settings: { defaultValue: 'x' } });
    expect(res.status).toBe(404);
  });
});

describe('PUT /api/visitDetails/updateLabel/:id', () => {
  it('renames a field per language', async () => {
    const label = { en: 'Total abortions', hi: 'कुल गर्भपात' };
    expect((await put(`/updateLabel/${await fieldId('totalAbortion')}`, { label })).status).toBe(200);
    expect(await bundleField('totalAbortion')).toMatchObject({ label });
    expect((await put(`/updateLabel/${await fieldId('totalAbortion')}`, { label: { en: 'x', ne: 'y' } })).status).toBe(400);
  });
});

describe('risk factor options', () => {
  async function riskFactors(): Promise<Option[]> {
    return (await bundleField('riskFactors'))?.options as Option[];
  }

  it('hides and relabels an option', async () => {
    const id = await fieldId('riskFactors');
    expect((await put(`/updateOption/${id}`, { value: 'Syphilis', isEnabled: false })).status).toBe(200);
    expect((await put(`/updateOption/${id}`, { value: 'Syphilis', label: { en: 'Syphilis (VDRL +)' } })).status).toBe(200);
    expect((await riskFactors()).find((o) => o.value === 'Syphilis')).toEqual({
      value: 'Syphilis',
      label: { en: 'Syphilis (VDRL +)' },
      isEnabled: false,
    });
    const audit = await AuditTrail.findAll();
    expect(audit.map((a) => a.activityType)).toEqual(['VISIT DETAILS OPTION UPDATED', 'VISIT DETAILS OPTION UPDATED']);
  });

  it('reorders the options', async () => {
    const id = await fieldId('riskFactors');
    const values = (await riskFactors()).map((o) => o.value);
    const reordered = [values[values.length - 1], ...values.slice(0, -1)];
    expect((await put(`/updateOptionOrder/${id}`, { values: reordered })).status).toBe(200);
    expect((await riskFactors()).map((o) => o.value)).toEqual(reordered);
    expect((await put(`/updateOptionOrder/${id}`, { values: reordered.slice(1) })).status).toBe(400);
    expect((await put(`/updateOptionOrder/${id}`, { values: [...reordered.slice(1), 'New one'] })).status).toBe(400);
  });

  it('404 for an unknown option; 400 for a field whose options are fixed', async () => {
    expect((await put(`/updateOption/${await fieldId('riskFactors')}`, { value: 'Nope', isEnabled: false })).status).toBe(404);
    const res = await put(`/updateOption/${await fieldId('labourOnset')}`, { value: 'Induced', isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OPTIONS_NOT_CONFIGURABLE');
  });
});

describe('publish', () => {
  it('ships the visit details under screens.visitDetails, next to the registration', async () => {
    await put(`/updateIsEnabled/${await fieldId('bedNumber')}`, { isEnabled: false });
    expect((await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status).toBe(200);
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    expect(res.body.screens.visitDetails.sections[0].fields).toContainEqual(
      expect.objectContaining({ key: 'bedNumber', isEnabled: false }),
    );
  });
});

describeDiscardChanges(app, '/api/visitDetails', 'screens.visitDetails');
