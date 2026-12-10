import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { PatientRegistrationField } from '@/modules/patient-registration/patient-registration.model';
import { FIELD_VALIDATION_SCHEMAS } from '@/modules/patient-registration/patient-registration.dto';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type SeedField = { key: string; validations: Record<string, unknown> | null };

/* eslint-disable @typescript-eslint/no-var-requires */
const fieldsSeeder: Seeder = require('../../db/seeders/20261209000101-mst-patient-registration.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261209000102-dic-config-patient-registration.cjs');
const seedData: {
  PATIENT_REGISTRATION_DEFAULTS: SeedField[];
  toBundlePatientRegistration: () => unknown;
} = require('../../db/seed-data/patient-registration.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();

async function fieldId(key: string): Promise<number> {
  const field = await PatientRegistrationField.findOne({ where: { key } });
  if (!field) throw new Error(`no field ${key}`);
  return field.id;
}

async function field(key: string): Promise<PatientRegistrationField> {
  return (await PatientRegistrationField.findOne({ where: { key } })) as PatientRegistrationField;
}

/** The bundle's `patientRegistration` entry, parsed. */
async function bundle(): Promise<Record<string, Array<Record<string, unknown>>>> {
  const row = await DicConfig.findOne({ where: { key: 'patientRegistration' } });
  return JSON.parse(row?.value ?? 'null');
}

async function bundleField(key: string): Promise<Record<string, unknown> | undefined> {
  const grouped = await bundle();
  return Object.values(grouped)
    .flat()
    .find((item) => item.key === key);
}

function put(path: string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/pr${path}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'patientRegistration' } });
  await MstLanguage.bulkCreate([
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
    { code: 'ne', name: 'Nepali', isActive: false },
  ]);
});

afterAll(async () => {
  await sequelize.close();
});

describe('seed data', () => {
  it('every seeded validations object passes its own schema unchanged', () => {
    for (const { key, validations } of seedData.PATIENT_REGISTRATION_DEFAULTS) {
      const schema = FIELD_VALIDATION_SCHEMAS[key];
      if (!schema) continue;
      expect(schema.parse(validations)).toEqual(validations);
    }
  });

  it('the seeded bundle entry is what the service builds', async () => {
    const id = await fieldId('p_profile_photo');
    await put(`/updateIsEditable/${id}`, { isEditable: true });
    await put(`/updateIsEditable/${id}`, { isEditable: false });
    expect(await bundle()).toEqual(seedData.toBundlePatientRegistration());
  });

  it('has only the Personal and Address sections', async () => {
    expect(Object.keys(await bundle())).toEqual(['personal', 'address']);
  });
});

describe('GET /api/pr/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/pr/all')).status).toBe(401);
  });

  it('returns every field grouped by section, with the admin details, in camelCase', async () => {
    const res = await request(app).get('/api/pr/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.patientRegistration)).toEqual(['personal', 'address']);
    expect(res.body.patientRegistration.personal).toHaveLength(9);
    expect(res.body.patientRegistration.address).toHaveLength(7);
    expect(res.body.patientRegistration.personal[1]).toMatchObject({
      id: expect.any(Number),
      name: 'First Name',
      key: 'p_first_name',
      isMandatory: true,
      isEditable: false,
      isEnabled: true,
      isLocked: true,
      platform: 'Mobile',
      label: { en: 'First Name' },
      validations: { charset: 'letters', allowedSymbols: " -'", minLength: 1 },
    });
  });
});

describe('PUT /api/pr/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    const id = await fieldId('p_middle_name');
    expect((await put(`/updateIsEnabled/${id}`, { isEnabled: false }, nurseAuth())).status).toBe(403);
  });

  it('hides a field, rewrites the bundle entry unpublished and audits it', async () => {
    const id = await fieldId('p_middle_name');
    const res = await put(`/updateIsEnabled/${id}`, { isEnabled: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    expect((await field('p_middle_name')).isEnabled).toBe(false);
    expect(await bundleField('p_middle_name')).toMatchObject({ isEnabled: false });
    const entry = await DicConfig.findOne({ where: { key: 'patientRegistration' } });
    expect(entry?.published).toBe(false);

    const audit = await AuditTrail.findAll();
    expect(audit).toHaveLength(1);
    expect(audit[0].activityType).toBe('PATIENT REGISTRATION FIELD STATUS UPDATED');
    expect(audit[0].description).toBe('Disabled "Middle Name" patient registration field.');
  });

  it('400 FIELD_LOCKED for a locked field, with IH\'s message', async () => {
    const res = await put(`/updateIsEnabled/${await fieldId('p_first_name')}`, { isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'FIELD_LOCKED',
      message: 'Can not update enable status for default compulsory field',
    });
    expect(await AuditTrail.count()).toBe(0);
  });

  it('does nothing when the value is unchanged', async () => {
    const res = await put(`/updateIsEnabled/${await fieldId('p_middle_name')}`, { isEnabled: true });
    expect(res.status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    const entry = await DicConfig.findOne({ where: { key: 'patientRegistration' } });
    expect(entry?.published).toBe(true);
  });

  it('404 for an unknown id; 400 for a bad id or body', async () => {
    expect((await put('/updateIsEnabled/9999', { isEnabled: false })).status).toBe(404);
    expect((await put('/updateIsEnabled/abc', { isEnabled: false })).status).toBe(400);
    const id = await fieldId('p_middle_name');
    expect((await put(`/updateIsEnabled/${id}`, { is_enabled: false })).status).toBe(400);
  });
});

describe('PUT /api/pr/updateIsMandatory/:id', () => {
  it('makes a field optional and audits it', async () => {
    const res = await put(`/updateIsMandatory/${await fieldId('p_last_name')}`, { isMandatory: false });
    expect(res.status).toBe(200);
    expect(await bundleField('p_last_name')).toMatchObject({ isMandatory: false });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD MANDATORY STATUS UPDATED');
    expect(audit.description).toBe('"Last Name" patient registration field marked as not mandatory.');
  });

  it('400 FIELD_LOCKED for a locked field', async () => {
    const res = await put(`/updateIsMandatory/${await fieldId('p_date_of_birth')}`, { isMandatory: false });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Can not update mandatory status for default compulsory field');
  });
});

describe('PUT /api/pr/updateIsEditable/:id', () => {
  it('changes a locked field too, as IH does', async () => {
    const res = await put(`/updateIsEditable/${await fieldId('p_first_name')}`, { isEditable: true });
    expect(res.status).toBe(200);
    expect(await bundleField('p_first_name')).toMatchObject({ isEditable: true });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD EDITABLE STATUS UPDATED');
  });
});

describe('PUT /api/pr/updateValidations/:id', () => {
  const phone = { minLength: 11, maxLength: 11, callingCode: '+880' };

  it('sets an 11-digit mobile, copies it to Alternate Mobile and audits old and new', async () => {
    const res = await put(`/updateValidations/${await fieldId('p_phone_number')}`, { validations: phone });
    expect(res.status).toBe(200);

    const expected = { charset: 'digits', ...phone };
    expect((await field('p_phone_number')).validations).toEqual(expected);
    expect((await field('p_alternate_phone_number')).validations).toEqual(expected);
    expect(await bundleField('p_phone_number')).toMatchObject({ validations: expected });
    expect(await bundleField('p_alternate_phone_number')).toMatchObject({ validations: expected });

    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD VALIDATION UPDATED');
    expect(audit.description).toContain('"maxLength":10');
    expect(audit.description).toContain('"maxLength":11');
  });

  it.each([
    ['below the guardrail', { ...phone, minLength: 6 }],
    ['above the guardrail', { ...phone, maxLength: 16 }],
    ['minLength above maxLength', { ...phone, minLength: 12 }],
    ['a bad calling code', { ...phone, callingCode: '880' }],
    ['an unknown setting', { ...phone, pattern: '.*' }],
    ['another charset', { ...phone, charset: 'letters' }],
  ])('400 VALIDATION_ERROR for %s', async (_case, validations) => {
    const res = await put(`/updateValidations/${await fieldId('p_phone_number')}`, { validations });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await AuditTrail.count()).toBe(0);
  });

  it('sets a 4-digit postal code; the charset is filled in when omitted', async () => {
    const id = await fieldId('a_postal_address');
    const res = await put(`/updateValidations/${id}`, { validations: { minLength: 4, maxLength: 4 } });
    expect(res.status).toBe(200);
    expect((await field('a_postal_address')).validations).toEqual({
      charset: 'digits',
      minLength: 4,
      maxLength: 4,
    });
    expect((await put(`/updateValidations/${id}`, { validations: { minLength: 2, maxLength: 4 } })).status).toBe(400);
  });

  it.each(['p_first_name', 'a_village_town_city', 'a_corresponding_address_1', 'p_gender'])(
    '400 VALIDATIONS_NOT_CONFIGURABLE for %s (fixed in Phase 1)',
    async (key) => {
      const res = await put(`/updateValidations/${await fieldId(key)}`, {
        validations: { minLength: 1 },
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATIONS_NOT_CONFIGURABLE');
    },
  );

  it('turns Age off for capture mode dob, and on again for either', async () => {
    const id = await fieldId('p_date_of_birth');
    const dob = { captureMode: 'dob', minAgeYears: 13, belowMinAge: 'warn', maxAgeYears: 99 };
    expect((await put(`/updateValidations/${id}`, { validations: dob })).status).toBe(200);
    expect((await field('p_age')).isEnabled).toBe(false);
    expect(await bundleField('p_age')).toMatchObject({ isEnabled: false });

    const either = { ...dob, captureMode: 'either' };
    expect((await put(`/updateValidations/${id}`, { validations: either })).status).toBe(200);
    expect((await field('p_age')).isEnabled).toBe(true);
  });

  it('keeps the age guardrails (10 to 99) and the under-age warning', async () => {
    const id = await fieldId('p_date_of_birth');
    const base = { captureMode: 'either', minAgeYears: 13, maxAgeYears: 99 };
    expect((await put(`/updateValidations/${id}`, { validations: { ...base, minAgeYears: 9 } })).status).toBe(400);
    expect((await put(`/updateValidations/${id}`, { validations: { ...base, maxAgeYears: 100 } })).status).toBe(400);
    expect((await put(`/updateValidations/${id}`, { validations: { ...base, belowMinAge: 'block' } })).status).toBe(400);

    expect((await put(`/updateValidations/${id}`, { validations: { ...base, minAgeYears: 12 } })).status).toBe(200);
    expect((await field('p_date_of_birth')).validations).toEqual({ ...base, minAgeYears: 12, belowMinAge: 'warn' });
  });

  it('400 FIELD_FOLLOWS_PARENT for Alternate Mobile and Age', async () => {
    for (const key of ['p_alternate_phone_number', 'p_age']) {
      const res = await put(`/updateValidations/${await fieldId(key)}`, { validations: phone });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
    }
  });

  it('does nothing when the validations are unchanged, whatever their key order', async () => {
    const res = await put(`/updateValidations/${await fieldId('p_phone_number')}`, {
      validations: { callingCode: '+91', maxLength: 10, minLength: 10, charset: 'digits' },
    });
    expect(res.status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });
});

describe('PUT /api/pr/updateLabel/:id', () => {
  it('sets the label per language and audits it', async () => {
    const label = { en: 'Mobile Number', hi: 'मोबाइल नंबर' };
    const res = await put(`/updateLabel/${await fieldId('p_phone_number')}`, { label });
    expect(res.status).toBe(200);
    expect(await bundleField('p_phone_number')).toMatchObject({ label });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD LABEL UPDATED');
  });

  it('400 for a language that is not active, or without English', async () => {
    const id = await fieldId('p_phone_number');
    const inactive = await put(`/updateLabel/${id}`, { label: { en: 'Mobile', ne: 'मोबाइल' } });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe('LABEL_LANGUAGE_NOT_SUPPORTED');
    expect((await put(`/updateLabel/${id}`, { label: { hi: 'मोबाइल' } })).status).toBe(400);
  });
});

describe('publish', () => {
  it('ships patientRegistration in the published bundle', async () => {
    await put(`/updateIsEnabled/${await fieldId('a_postal_address')}`, { isEnabled: false });
    expect((await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status).toBe(200);

    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    expect(res.body.patientRegistration.address).toContainEqual(
      expect.objectContaining({ key: 'a_postal_address', isEnabled: false }),
    );
  });
});
