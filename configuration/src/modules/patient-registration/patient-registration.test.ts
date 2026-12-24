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
import { describeDiscardChanges } from '../../../tests/helpers/discard';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type SeedField = { key: string; validation: Record<string, unknown> | null };
type Json = Record<string, unknown>;
type Section = { key: string; label: Json; isEnabled: boolean; addressHierarchy?: { levels: Json[] }; fields: Json[] };

/* eslint-disable @typescript-eslint/no-var-requires */
const fieldsSeeder: Seeder = require('../../db/seeders/20261209000101-mst-patient-registration.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261209000102-dic-config-patient-registration.cjs');
const seedData: {
  PATIENT_REGISTRATION_DEFAULTS: SeedField[];
  toBundleRegistration: () => unknown;
} = require('../../db/seed-data/patient-registration.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();

async function field(key: string): Promise<PatientRegistrationField> {
  const row = await PatientRegistrationField.findOne({ where: { key } });
  if (!row) throw new Error(`no field ${key}`);
  return row;
}

async function fieldId(key: string): Promise<number> {
  return (await field(key)).id;
}

/** The bundle's `screens.registration` entry, parsed. */
async function registration(): Promise<{ sections: Section[] }> {
  const row = await DicConfig.findOne({ where: { key: 'screens.registration' } });
  return JSON.parse(row?.value ?? 'null');
}

/** A field or hierarchy level from the bundle entry. */
async function bundleField(key: string): Promise<Json | undefined> {
  const { sections } = await registration();
  return sections
    .flatMap((s) => [...(s.addressHierarchy?.levels ?? []), ...s.fields])
    .find((f) => f.key === key);
}

function put(path: string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/pr${path}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'screens.registration' } });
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
  it('every seeded validation passes its own schema unchanged', () => {
    for (const { key, validation } of seedData.PATIENT_REGISTRATION_DEFAULTS) {
      const schema = FIELD_VALIDATION_SCHEMAS[key];
      if (!schema) continue;
      expect(schema.parse(validation)).toEqual(validation);
    }
  });

  it('the seeded bundle entry is what the service builds', async () => {
    const id = await fieldId('firstName');
    await put(`/updateIsEditable/${id}`, { isEditable: false });
    await put(`/updateIsEditable/${id}`, { isEditable: true });
    expect(await registration()).toEqual(seedData.toBundleRegistration());
  });

  it('has the Phase 1 config shape: sections, address hierarchy, fields', async () => {
    const { sections } = await registration();
    expect(sections.map((s) => s.key)).toEqual(['personal', 'address']);
    expect(sections[0]).toMatchObject({ key: 'personal', label: { en: 'Personal' }, isEnabled: true });
    expect(sections[0].addressHierarchy).toBeUndefined();
    expect(sections[0].fields.map((f) => f.key)).toEqual([
      'profilePhoto', 'firstName', 'middleName', 'lastName', 'gender', 'dateOfBirth', 'age', 'mobileNumber', 'alternateMobileNumber',
    ]);
    expect(sections[1].addressHierarchy?.levels.map((f) => f.key)).toEqual(['country', 'state', 'district']);
    expect(sections[1].fields.map((f) => f.key)).toEqual([
      'villageTownCity', 'addressLine1', 'addressLine2', 'postalCode',
    ]);
  });

  it('publishes each field in the config\'s property order, without settings that do not apply', async () => {
    expect(Object.keys((await bundleField('dateOfBirth')) as Json)).toEqual([
      'key', 'label', 'inputType', 'isEnabled', 'isMandatory', 'isEditable', 'validation', 'captureMode', 'derivedFrom',
    ]);
    expect(await bundleField('dateOfBirth')).toMatchObject({
      validation: { maxDate: { value: -13, unit: 'years' }, belowMinAge: 'block' },
      captureMode: 'dobOrAge',
      derivedFrom: 'age',
    });
    expect(await bundleField('age')).toMatchObject({
      validation: { min: 13, max: 99, unit: 'years', belowMinAge: 'block' },
      derivedFrom: 'dateOfBirth',
    });
    expect(await bundleField('gender')).toEqual({
      key: 'gender',
      label: { en: 'Gender' },
      inputType: 'Option',
      isEnabled: true,
      isMandatory: true,
      isEditable: false,
      options: [{ value: 'Female', label: { en: 'Female' }, isEnabled: true }],
      multiSelect: false,
      defaultValue: 'Female',
    });
    expect(await bundleField('country')).toEqual({
      key: 'country',
      label: { en: 'Country' },
      inputType: 'Option',
      isEnabled: true,
      isMandatory: true,
      isEditable: false,
      multiSelect: false,
      source: 'masterData',
      defaultValue: 'India',
      hideWhenSingleOption: false,
    });
  });
});

describe('profile photo', () => {
  it('is the first personal field: optional, editable, no validation or settings', async () => {
    const { sections } = await registration();
    expect(sections[0].fields[0]).toEqual({
      key: 'profilePhoto',
      label: { en: 'Profile photo' },
      inputType: 'Photo',
      isEnabled: true,
      isMandatory: false,
      isEditable: true,
    });
    const res = await request(app).get('/api/pr/all').set('Authorization', adminAuth());
    expect(res.body.registration.sections[0].fields[0]).toMatchObject({ name: 'Profile Photo', isLocked: false });
  });

  it('can be hidden, made mandatory, made read-only and renamed', async () => {
    const id = await fieldId('profilePhoto');
    expect((await put(`/updateIsEnabled/${id}`, { isEnabled: false })).status).toBe(200);
    expect((await put(`/updateIsMandatory/${id}`, { isMandatory: true })).status).toBe(200);
    expect((await put(`/updateIsEditable/${id}`, { isEditable: false })).status).toBe(200);
    expect((await put(`/updateLabel/${id}`, { label: { en: 'Photo', hi: 'फ़ोटो' } })).status).toBe(200);
    expect(await bundleField('profilePhoto')).toMatchObject({
      label: { en: 'Photo', hi: 'फ़ोटो' },
      isEnabled: false,
      isMandatory: true,
      isEditable: false,
    });
  });

  it('400 for validation and settings, which it does not have', async () => {
    const id = await fieldId('profilePhoto');
    const validation = await put(`/updateValidation/${id}`, { validation: { maxSizeKb: 500 } });
    expect(validation.body.error.code).toBe('VALIDATION_NOT_CONFIGURABLE');
    const settings = await put(`/updateSettings/${id}`, { settings: { source: 'camera' } });
    expect(settings.body.error.code).toBe('SETTINGS_NOT_CONFIGURABLE');
  });

  it('keeps its place first when ids are out of order (sortOrder, not id)', async () => {
    await PatientRegistrationField.update({ sortOrder: 99 }, { where: { key: 'firstName' } });
    const res = await request(app).get('/api/pr/all').set('Authorization', adminAuth());
    const keys = res.body.registration.sections[0].fields.map((f: Json) => f.key);
    expect(keys[0]).toBe('profilePhoto');
    expect(keys[keys.length - 1]).toBe('firstName');
  });
});

describe('GET /api/pr/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/pr/all')).status).toBe(401);
  });

  it('returns the registration as published, each field with its admin details', async () => {
    const res = await request(app).get('/api/pr/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    const [personal, address] = res.body.registration.sections;
    expect(personal.fields[1]).toMatchObject({
      id: expect.any(Number),
      name: 'First Name',
      key: 'firstName',
      isLocked: true,
      platform: 'Mobile',
      label: { en: 'First Name' },
      validation: { pattern: '^[A-Za-z ]+$', minLength: 1 },
    });
    expect(address.addressHierarchy.levels[1]).toMatchObject({ key: 'state', isLocked: false });
  });
});

describe('PUT /api/pr/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    const id = await fieldId('middleName');
    expect((await put(`/updateIsEnabled/${id}`, { isEnabled: false }, nurseAuth())).status).toBe(403);
  });

  it('hides a field, rewrites the bundle entry unpublished and audits it', async () => {
    const res = await put(`/updateIsEnabled/${await fieldId('middleName')}`, { isEnabled: false });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });

    expect(await bundleField('middleName')).toMatchObject({ isEnabled: false });
    const entry = await DicConfig.findOne({ where: { key: 'screens.registration' } });
    expect(entry?.published).toBe(false);

    const audit = await AuditTrail.findAll();
    expect(audit).toHaveLength(1);
    expect(audit[0].activityType).toBe('PATIENT REGISTRATION FIELD STATUS UPDATED');
    expect(audit[0].description).toBe('Disabled "Middle Name" patient registration field.');
  });

  it('hides an address hierarchy level', async () => {
    expect((await put(`/updateIsEnabled/${await fieldId('district')}`, { isEnabled: false })).status).toBe(200);
    expect(await bundleField('district')).toMatchObject({ isEnabled: false });
  });

  it("400 FIELD_LOCKED for a locked field, with IH's message", async () => {
    const res = await put(`/updateIsEnabled/${await fieldId('firstName')}`, { isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'FIELD_LOCKED',
      message: 'Can not update enable status for default compulsory field',
    });
    expect(await AuditTrail.count()).toBe(0);
  });

  it('does nothing when the value is unchanged', async () => {
    expect((await put(`/updateIsEnabled/${await fieldId('middleName')}`, { isEnabled: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    const entry = await DicConfig.findOne({ where: { key: 'screens.registration' } });
    expect(entry?.published).toBe(true);
  });

  it('404 for an unknown id; 400 for a bad id or body', async () => {
    expect((await put('/updateIsEnabled/9999', { isEnabled: false })).status).toBe(404);
    expect((await put('/updateIsEnabled/abc', { isEnabled: false })).status).toBe(400);
    const id = await fieldId('middleName');
    expect((await put(`/updateIsEnabled/${id}`, { is_enabled: false })).status).toBe(400);
  });
});

describe('PUT /api/pr/updateIsMandatory/:id', () => {
  it('makes a field optional and audits it', async () => {
    expect((await put(`/updateIsMandatory/${await fieldId('lastName')}`, { isMandatory: false })).status).toBe(200);
    expect(await bundleField('lastName')).toMatchObject({ isMandatory: false });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD MANDATORY STATUS UPDATED');
    expect(audit.description).toBe('"Last Name" patient registration field marked as not mandatory.');
  });

  it('400 FIELD_LOCKED for a locked field', async () => {
    const res = await put(`/updateIsMandatory/${await fieldId('dateOfBirth')}`, { isMandatory: false });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Can not update mandatory status for default compulsory field');
  });
});

describe('PUT /api/pr/updateIsEditable/:id', () => {
  it('changes a locked field too, as IH does', async () => {
    expect((await put(`/updateIsEditable/${await fieldId('firstName')}`, { isEditable: false })).status).toBe(200);
    expect(await bundleField('firstName')).toMatchObject({ isEditable: false });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD EDITABLE STATUS UPDATED');
  });

  it('400 EDITABLE_NOT_APPLICABLE for gender and the address hierarchy levels', async () => {
    for (const key of ['gender', 'country']) {
      const res = await put(`/updateIsEditable/${await fieldId(key)}`, { isEditable: false });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('EDITABLE_NOT_APPLICABLE');
    }
  });
});

describe('PUT /api/pr/updateValidation/:id', () => {
  const mobile = { minLength: 11, maxLength: 11, callingCode: '+880' };

  it('sets an 11-digit mobile, copies it to Alternate Mobile and audits old and new', async () => {
    expect((await put(`/updateValidation/${await fieldId('mobileNumber')}`, { validation: mobile })).status).toBe(200);

    const expected = { minLength: 11, maxLength: 11, pattern: null, callingCode: '+880' };
    expect(await bundleField('mobileNumber')).toMatchObject({ validation: expected });
    expect(await bundleField('alternateMobileNumber')).toMatchObject({ validation: expected });

    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD VALIDATION UPDATED');
    expect(audit.description).toContain('"maxLength":10');
    expect(audit.description).toContain('"maxLength":11');
  });

  it.each([
    ['below the guardrail', { ...mobile, minLength: 6 }],
    ['above the guardrail', { ...mobile, maxLength: 16 }],
    ['minLength above maxLength', { ...mobile, minLength: 12 }],
    ['a bad calling code', { ...mobile, callingCode: '880' }],
    ['an unknown setting', { ...mobile, pattern: '.*' }],
    ['a pattern (fixed in Phase 1)', { ...mobile, pattern: '^[0-9]+$' }],
    ['the removed charset setting', { ...mobile, charset: 'digits' }],
  ])('400 VALIDATION_ERROR for %s', async (_case, validation) => {
    const res = await put(`/updateValidation/${await fieldId('mobileNumber')}`, { validation });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await AuditTrail.count()).toBe(0);
  });

  it('sets a 4-digit postal code; the null pattern is filled in when omitted', async () => {
    const id = await fieldId('postalCode');
    expect((await put(`/updateValidation/${id}`, { validation: { minLength: 4, maxLength: 4 } })).status).toBe(200);
    expect(await bundleField('postalCode')).toMatchObject({
      validation: { minLength: 4, maxLength: 4, pattern: null },
    });
    expect((await put(`/updateValidation/${id}`, { validation: { minLength: 2, maxLength: 4 } })).status).toBe(400);
  });

  it("moving Date of birth's limit moves Age's minimum with it", async () => {
    const res = await put(`/updateValidation/${await fieldId('dateOfBirth')}`, {
      validation: { maxDate: { value: -12 } },
    });
    expect(res.status).toBe(200);
    expect(await bundleField('dateOfBirth')).toMatchObject({
      validation: { maxDate: { value: -12, unit: 'years' }, belowMinAge: 'block' },
    });
    expect(await bundleField('age')).toMatchObject({
      validation: { min: 12, max: 99, unit: 'years', belowMinAge: 'block' },
    });
  });

  it("moving Age's minimum moves Date of birth's limit with it", async () => {
    const res = await put(`/updateValidation/${await fieldId('age')}`, { validation: { min: 15, max: 90 } });
    expect(res.status).toBe(200);
    expect(await bundleField('age')).toMatchObject({ validation: { min: 15, max: 90 } });
    expect(await bundleField('dateOfBirth')).toMatchObject({ validation: { maxDate: { value: -15 } } });
  });

  it('keeps the age guardrails (10 to 99) and the soft warning', async () => {
    const dob = await fieldId('dateOfBirth');
    const age = await fieldId('age');
    expect((await put(`/updateValidation/${dob}`, { validation: { maxDate: { value: -9 } } })).status).toBe(400);
    expect((await put(`/updateValidation/${dob}`, { validation: { maxDate: { value: -99 } } })).status).toBe(400);
    expect((await put(`/updateValidation/${age}`, { validation: { min: 9, max: 99 } })).status).toBe(400);
    expect((await put(`/updateValidation/${age}`, { validation: { min: 13, max: 100 } })).status).toBe(400);
    expect((await put(`/updateValidation/${age}`, { validation: { min: 13, max: 99, belowMinAge: 'allow' } })).status).toBe(400);
  });

  it.each(['firstName', 'villageTownCity', 'addressLine1', 'gender', 'country'])(
    '400 VALIDATION_NOT_CONFIGURABLE for %s',
    async (key) => {
      const res = await put(`/updateValidation/${await fieldId(key)}`, { validation: { minLength: 1 } });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_NOT_CONFIGURABLE');
    },
  );

  it('400 FIELD_FOLLOWS_PARENT for Alternate Mobile', async () => {
    const res = await put(`/updateValidation/${await fieldId('alternateMobileNumber')}`, { validation: mobile });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });

  it('does nothing when the validation is unchanged, whatever its key order', async () => {
    const res = await put(`/updateValidation/${await fieldId('mobileNumber')}`, {
      validation: { callingCode: '+91', pattern: null, maxLength: 10, minLength: 10 },
    });
    expect(res.status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
  });
});

describe('under-age rule', () => {
  it('is blocking by default; switching it on Date of birth switches Age too, and moving a limit keeps it', async () => {
    const dob = await fieldId('dateOfBirth');
    expect((await put(`/updateValidation/${dob}`, { validation: { maxDate: { value: -13 }, belowMinAge: 'softWarning' } })).status).toBe(200);
    expect(await bundleField('age')).toMatchObject({ validation: { belowMinAge: 'softWarning' } });
    expect((await put(`/updateValidation/${dob}`, { validation: { maxDate: { value: -14 } } })).status).toBe(200);
    expect(await bundleField('dateOfBirth')).toMatchObject({ validation: { maxDate: { value: -14 }, belowMinAge: 'softWarning' } });
    expect(await bundleField('age')).toMatchObject({ validation: { min: 14, belowMinAge: 'softWarning' } });
  });
});

describe('fixed editable setting', () => {
  it.each(['gender', 'country', 'state', 'district'])('400 EDITABLE_NOT_APPLICABLE for %s', async (key) => {
    const res = await put(`/updateIsEditable/${await fieldId(key)}`, { isEditable: true });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('EDITABLE_NOT_APPLICABLE');
  });
});

describe('PUT /api/pr/updateSettings/:id', () => {
  it("changes Date of birth's capture mode and audits it", async () => {
    const res = await put(`/updateSettings/${await fieldId('dateOfBirth')}`, { settings: { captureMode: 'dob' } });
    expect(res.status).toBe(200);
    expect(await bundleField('dateOfBirth')).toMatchObject({ captureMode: 'dob', derivedFrom: 'age' });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD SETTINGS UPDATED');
    expect((await put(`/updateSettings/${await fieldId('dateOfBirth')}`, { settings: { captureMode: 'yob' } })).status).toBe(400);
  });

  it("changes Country's default and keeps its fixed source", async () => {
    const id = await fieldId('country');
    const res = await put(`/updateSettings/${id}`, { settings: { defaultValue: 'Nepal', hideWhenSingleOption: true } });
    expect(res.status).toBe(200);
    expect(await bundleField('country')).toMatchObject({
      source: 'masterData',
      defaultValue: 'Nepal',
      hideWhenSingleOption: true,
    });
    expect((await put(`/updateSettings/${id}`, { settings: {} })).status).toBe(400);
    expect((await put(`/updateSettings/${id}`, { settings: { source: 'freeText' } })).status).toBe(400);
  });

  it.each(['firstName', 'age', 'state'])('400 SETTINGS_NOT_CONFIGURABLE for %s', async (key) => {
    const res = await put(`/updateSettings/${await fieldId(key)}`, { settings: { captureMode: 'dob' } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('SETTINGS_NOT_CONFIGURABLE');
  });
});

describe('PUT /api/pr/updateLabel/:id', () => {
  it('sets the label per language and audits it', async () => {
    const label = { en: 'Mobile No.', hi: 'मोबाइल नंबर' };
    expect((await put(`/updateLabel/${await fieldId('mobileNumber')}`, { label })).status).toBe(200);
    expect(await bundleField('mobileNumber')).toMatchObject({ label });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('PATIENT REGISTRATION FIELD LABEL UPDATED');
  });

  it('400 for a language that is not active, or without English', async () => {
    const id = await fieldId('mobileNumber');
    const inactive = await put(`/updateLabel/${id}`, { label: { en: 'Mobile', ne: 'मोबाइल' } });
    expect(inactive.status).toBe(400);
    expect(inactive.body.error.code).toBe('LABEL_LANGUAGE_NOT_SUPPORTED');
    expect((await put(`/updateLabel/${id}`, { label: { hi: 'मोबाइल' } })).status).toBe(400);
  });
});

describe('publish', () => {
  it('ships the registration under screens.registration', async () => {
    await put(`/updateIsEnabled/${await fieldId('postalCode')}`, { isEnabled: false });
    expect((await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status).toBe(200);

    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    const address = res.body.screens.registration.sections[1];
    expect(address.fields).toContainEqual(expect.objectContaining({ key: 'postalCode', isEnabled: false }));
  });
});

describeDiscardChanges(app, '/api/pr', 'screens.registration');
