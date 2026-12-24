import request from 'supertest';
import { QueryInterface } from 'sequelize';
import { createApp } from '@/app';
import { sequelize } from '@/db/sequelize';
import { MstLanguage } from '@/db/models/mst-language.model';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { Stage3Field } from '@/modules/stage3/stage3.model';
import { adminAuth, nurseAuth } from '../../../tests/helpers/tokens';
import { describeDiscardChanges } from '../../../tests/helpers/discard';
import { allFields, findField } from '../../../tests/helpers/fields';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type Json = Record<string, unknown>;
type Section = { key: string; fields: Json[] } & Json;
type Option = { value: string; label: Record<string, string>; isEnabled: boolean };

/* eslint-disable @typescript-eslint/no-var-requires */
const fieldsSeeder: Seeder = require('../../db/seeders/20261214000101-mst-stage3.cjs');
const bundleSeeder: Seeder = require('../../db/seeders/20261214000102-dic-config-stage3.cjs');
const seedData: {
  toBundleStage3: () => { sections: Section[] };
} = require('../../db/seed-data/stage3.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

const app = createApp();

async function fieldId(key: string): Promise<number> {
  const row = await Stage3Field.findOne({ where: { key } });
  if (!row) throw new Error(`no field ${key}`);
  return row.id;
}

/** The bundle's `screens.stage3` entry, parsed. */
async function stage3(): Promise<{ sections: Section[] }> {
  const row = await DicConfig.findOne({ where: { key: 'screens.stage3' } });
  return JSON.parse(row?.value ?? 'null');
}

async function bundleField(key: string): Promise<Json | undefined> {
  return findField(
    (await stage3()).sections.flatMap((s) => s.fields),
    key,
  );
}

async function options(key: string): Promise<Option[]> {
  return (await bundleField(key))?.options as Option[];
}

function put(path: string, body: object, auth = adminAuth()) {
  return request(app).put(`/api/stage3${path}`).set('Authorization', auth).send(body);
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: 'screens.stage3' } });
  await MstLanguage.bulkCreate([
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi' },
  ]);
});

afterAll(async () => {
  await sequelize.close();
});

describe('seed data', () => {
  it('the seeded bundle entry is what the service builds', async () => {
    const id = await fieldId('resuscitation');
    await put(`/updateIsEnabled/${id}`, { isEnabled: false });
    await put(`/updateIsEnabled/${id}`, { isEnabled: true });
    expect(JSON.stringify(await stage3())).toBe(JSON.stringify(seedData.toBundleStage3()));
  });

  it('has the three sections, newborn details repeating once', async () => {
    const { sections } = await stage3();
    expect(sections.map((s) => [s.key, s.fields.length])).toEqual([
      ['deliveryDetails', 4],
      ['placentaAndMembranes', 5],
      ['newbornDetails', 10],
    ]);
    expect(Object.keys(sections[2])).toEqual(['key', 'label', 'isEnabled', 'repeat', 'fields']);
    expect(sections[2].repeat).toEqual({ maxCount: 1 });
  });
});

describe('dependent fields', () => {
  type Opt = { value: string; children?: Json[] };
  const childKeys = (field: Json | undefined, value: string): unknown[] =>
    ((field?.options as Opt[]).find((o) => o.value === value)?.children ?? []).map((c) => c.key);

  it('publishes each one under the option that reveals it, as the Phase 1 config does', async () => {
    const { sections } = await stage3();
    const top = (key: string) => sections.flatMap((s) => s.fields).find((f) => f.key === key);
    expect(childKeys(top('modeOfDelivery'), 'Other')).toEqual(['modeOfDeliveryOther']);
    expect(childKeys(top('perinealTear'), 'Yes')).toEqual(['perinealTearDegree']);
    expect(childKeys(top('placentaCordAbnormality'), 'Yes')).toEqual([
      'placentaCordAbnormalityDetails',
    ]);
    expect(childKeys(top('amtslMedications'), 'Other')).toEqual(['amtslMedicationsOther']);
    expect(childKeys(top('typeOfBirth'), 'Stillbirth')).toEqual(['typeOfStillbirth']);
    expect(childKeys(top('typeOfBirth'), 'Live Birth')).toEqual([]);
    expect(childKeys(top('congenitalAnomalies'), 'Yes')).toEqual(['congenitalAnomalyType']);
    expect(childKeys(await bundleField('congenitalAnomalyType'), 'Other')).toEqual([
      'congenitalAnomalyOther',
    ]);
    expect(top('congenitalAnomalyOther')).toBeUndefined();
    expect(top('apgar1')).toMatchObject({ appliesTo: ['Live Birth'] });
  });

  it('a change to a nested field shows in the published tree', async () => {
    const label = { en: 'Other mode (specify)' };
    expect(
      (await put(`/updateLabel/${await fieldId('modeOfDeliveryOther')}`, { label })).status,
    ).toBe(200);
    expect(await bundleField('modeOfDeliveryOther')).toMatchObject({ label });
  });

  it('a parent option change keeps its children', async () => {
    const id = await fieldId('amtslMedications');
    await put(`/updateOption/${id}`, { value: 'Other', label: { en: 'Other medicine' } });
    const other = ((await bundleField('amtslMedications'))?.options as Opt[]).find(
      (o) => o.value === 'Other',
    );
    expect(other).toMatchObject({ label: { en: 'Other medicine' } });
    expect(other?.children?.map((c) => c.key)).toEqual(['amtslMedicationsOther']);
  });
});

describe('GET /api/stage3/all', () => {
  it('401 without a token', async () => {
    expect((await request(app).get('/api/stage3/all')).status).toBe(401);
  });

  it('returns every field with its locks and option rule', async () => {
    const res = await request(app).get('/api/stage3/all').set('Authorization', nurseAuth());
    expect(res.status).toBe(200);
    const fields = allFields(res.body.stage3.sections.flatMap((s: Section) => s.fields));
    expect(fields).toHaveLength(26);
    expect(fields.find((f) => f.key === 'gestation')).toMatchObject({
      id: expect.any(Number),
      name: 'Gestation (weeks)',
      isLocked: true,
      isMandatoryLocked: false,
      followsParent: false,
      optionRule: null,
    });
    expect(fields.find((f) => f.key === 'perinealTearDegree')).toMatchObject({
      optionRule: { hide: true, reorder: false },
    });
    expect(fields.find((f) => f.key === 'modeOfDeliveryOther')).toMatchObject({
      followsParent: true,
      optionRule: null,
      parentKey: 'modeOfDelivery',
      parentValue: 'Other',
    });
    expect(fields.find((f) => f.key === 'gestation')).toMatchObject({
      parentKey: null,
      parentValue: null,
    });
  });
});

describe('PUT /api/stage3/updateIsEnabled/:id', () => {
  it('403 for a nurse', async () => {
    const id = await fieldId('resuscitation');
    expect((await put(`/updateIsEnabled/${id}`, { isEnabled: false }, nurseAuth())).status).toBe(
      403,
    );
  });

  it('hides a field, rewrites the bundle entry unpublished and audits it', async () => {
    expect(
      (await put(`/updateIsEnabled/${await fieldId('skinToSkinContact')}`, { isEnabled: false }))
        .status,
    ).toBe(200);
    expect(await bundleField('skinToSkinContact')).toMatchObject({ isEnabled: false });
    const entry = await DicConfig.findOne({ where: { key: 'screens.stage3' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 3 FIELD STATUS UPDATED');
    expect(audit.description).toBe('Disabled "Skin-to-skin contact" stage 3 field.');
  });

  it.each(['deliveryDate', 'modeOfDelivery', 'typeOfBirth', 'apgar1', 'birthWeight', 'gestation'])(
    '400 FIELD_LOCKED for %s',
    async (key) => {
      const res = await put(`/updateIsEnabled/${await fieldId(key)}`, { isEnabled: false });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('FIELD_LOCKED');
    },
  );

  it.each(['modeOfDeliveryOther', 'amtslMedicationsOther', 'congenitalAnomalyType'])(
    '400 FIELD_FOLLOWS_PARENT for %s',
    async (key) => {
      const res = await put(`/updateIsEnabled/${await fieldId(key)}`, { isEnabled: false });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
    },
  );

  it('does nothing when the value is unchanged; 404 / 400 for bad input', async () => {
    expect(
      (await put(`/updateIsEnabled/${await fieldId('resuscitation')}`, { isEnabled: true })).status,
    ).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEnabled/9999', { isEnabled: false })).status).toBe(404);
    expect((await put('/updateIsEnabled/abc', { isEnabled: false })).status).toBe(400);
  });
});

describe('PUT /api/stage3/updateIsMandatory/:id', () => {
  it('placenta delivery time is seeded mandatory; type of stillbirth optional and locked', async () => {
    expect(await bundleField('placentaDeliveryTime')).toMatchObject({ isMandatory: true });
    expect(await bundleField('typeOfStillbirth')).toMatchObject({ isMandatory: false });
  });

  it('changes a configurable field, gestation included', async () => {
    expect(
      (
        await put(`/updateIsMandatory/${await fieldId('placentaDeliveryTime')}`, {
          isMandatory: false,
        })
      ).status,
    ).toBe(200);
    expect(
      (await put(`/updateIsMandatory/${await fieldId('gestation')}`, { isMandatory: false }))
        .status,
    ).toBe(200);
    expect(await bundleField('gestation')).toMatchObject({ isMandatory: false });
    const audit = await AuditTrail.findAll();
    expect(audit.map((a) => a.activityType)).toEqual([
      'STAGE 3 FIELD MANDATORY STATUS UPDATED',
      'STAGE 3 FIELD MANDATORY STATUS UPDATED',
    ]);
  });

  it('400 for a mandatory-locked or follows-parent field', async () => {
    const locked = await put(`/updateIsMandatory/${await fieldId('typeOfStillbirth')}`, {
      isMandatory: true,
    });
    expect(locked.body.error.code).toBe('FIELD_LOCKED');
    const child = await put(`/updateIsMandatory/${await fieldId('congenitalAnomalyOther')}`, {
      isMandatory: false,
    });
    expect(child.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });
});

describe('PUT /api/stage3/updateIsEditable/:id', () => {
  it('publishes isEditable after isMandatory, every field editable', async () => {
    const fields = allFields((await stage3()).sections.flatMap((s) => s.fields));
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

  it('changes a locked field too, rewrites the bundle entry unpublished and audits it', async () => {
    expect(
      (await put(`/updateIsEditable/${await fieldId('typeOfBirth')}`, { isEditable: false }))
        .status,
    ).toBe(200);
    expect(await bundleField('typeOfBirth')).toMatchObject({ isEditable: false });
    const entry = await DicConfig.findOne({ where: { key: 'screens.stage3' } });
    expect(entry?.published).toBe(false);
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 3 FIELD EDITABLE STATUS UPDATED');
    expect(audit.description).toBe('"Type of birth" stage 3 field marked as not editable.');
  });

  it('400 FIELD_FOLLOWS_PARENT for a follows-parent field', async () => {
    const res = await put(`/updateIsEditable/${await fieldId('congenitalAnomalyOther')}`, {
      isEditable: false,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FIELD_FOLLOWS_PARENT');
  });

  it('403 for a nurse; does nothing when unchanged; 404 for an unknown id', async () => {
    const id = await fieldId('resuscitation');
    expect((await put(`/updateIsEditable/${id}`, { isEditable: false }, nurseAuth())).status).toBe(
      403,
    );
    expect((await put(`/updateIsEditable/${id}`, { isEditable: true })).status).toBe(200);
    expect(await AuditTrail.count()).toBe(0);
    expect((await put('/updateIsEditable/9999', { isEditable: false })).status).toBe(404);
  });
});

describe('PUT /api/stage3/updateLabel/:id', () => {
  it('renames any field per language, locked ones included', async () => {
    const label = { en: 'Date of birth of baby', hi: 'प्रसव की तारीख' };
    expect((await put(`/updateLabel/${await fieldId('deliveryDate')}`, { label })).status).toBe(
      200,
    );
    expect(await bundleField('deliveryDate')).toMatchObject({ label });
    const [audit] = await AuditTrail.findAll();
    expect(audit.activityType).toBe('STAGE 3 FIELD LABEL UPDATED');
    expect(
      (await put(`/updateLabel/${await fieldId('deliveryDate')}`, { label: { en: 'x', ne: 'y' } }))
        .status,
    ).toBe(400);
  });
});

describe('options', () => {
  it('hides, relabels and reorders where the rule allows it', async () => {
    const id = await fieldId('amtslMedications');
    const value = 'Carbetocin 100 µg intravenous (IV)';
    expect((await put(`/updateOption/${id}`, { value, isEnabled: false })).status).toBe(200);
    expect((await options('amtslMedications')).find((o) => o.value === value)?.isEnabled).toBe(
      false,
    );
    const values = (await options('amtslMedications')).map((o) => o.value);
    const reordered = [...values.slice(1), values[0]];
    expect((await put(`/updateOptionOrder/${id}`, { values: reordered })).status).toBe(200);
    expect((await options('amtslMedications')).map((o) => o.value)).toEqual(reordered);
    const audit = await AuditTrail.findAll();
    expect(audit.map((a) => a.activityType)).toEqual([
      'STAGE 3 OPTION UPDATED',
      'STAGE 3 OPTION ORDER UPDATED',
    ]);
  });

  it('relabels a Yes / No option but will not hide it', async () => {
    const id = await fieldId('perinealTear');
    expect(
      (await put(`/updateOption/${id}`, { value: 'Yes', label: { en: 'Yes', hi: 'हाँ' } })).status,
    ).toBe(200);
    const yes = (await options('perinealTear'))[0] as Option & { children: Json[] };
    expect(yes).toMatchObject({ value: 'Yes', label: { en: 'Yes', hi: 'हाँ' }, isEnabled: true });
    expect(yes.children.map((child) => child.key)).toEqual(['perinealTearDegree']);
    const res = await put(`/updateOption/${id}`, { value: 'No', isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OPTION_HIDE_NOT_ALLOWED');
  });

  it('hides a perineal tear degree but does not reorder the scale', async () => {
    const id = await fieldId('perinealTearDegree');
    expect(
      (await put(`/updateOption/${id}`, { value: 'Fourth Degree', isEnabled: false })).status,
    ).toBe(200);
    const res = await put(`/updateOptionOrder/${id}`, {
      values: ['Fourth Degree', 'First Degree', 'Second Degree', 'Third Degree'],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OPTION_REORDER_NOT_ALLOWED');
  });

  it('keeps at least one option shown', async () => {
    const id = await fieldId('placentaStatus');
    expect((await put(`/updateOption/${id}`, { value: 'Retained', isEnabled: false })).status).toBe(
      200,
    );
    const res = await put(`/updateOption/${id}`, { value: 'Complete', isEnabled: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('LAST_OPTION');
  });

  it.each(['apgar1', 'gestation', 'congenitalAnomalies', 'birthWeight'])(
    '400 OPTIONS_NOT_CONFIGURABLE for %s',
    async (key) => {
      const res = await put(`/updateOption/${await fieldId(key)}`, {
        value: '0',
        label: { en: 'x' },
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('OPTIONS_NOT_CONFIGURABLE');
    },
  );

  it('404 for an unknown option; 400 for an incomplete order', async () => {
    const id = await fieldId('modeOfDelivery');
    expect(
      (await put(`/updateOption/${id}`, { value: 'Caesarean', isEnabled: false })).status,
    ).toBe(404);
    expect((await put(`/updateOptionOrder/${id}`, { values: ['Other'] })).status).toBe(400);
  });
});

describe('publish', () => {
  it('ships Stage 3 under screens.stage3', async () => {
    await put(`/updateIsEnabled/${await fieldId('resuscitation')}`, { isEnabled: false });
    expect(
      (await request(app).post('/api/config/publish').set('Authorization', adminAuth())).status,
    ).toBe(200);
    const res = await request(app).get('/api/config/getPublishedConfig');
    expect(res.status).toBe(200);
    expect(res.body.screens.stage3.sections[2].fields).toContainEqual(
      expect.objectContaining({ key: 'resuscitation', isEnabled: false }),
    );
  });
});

describeDiscardChanges(app, '/api/stage3', 'screens.stage3');
