import { QueryInterface } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { PatientRegistrationField } from '@/modules/patient-registration/patient-registration.model';
import * as patientRegistrationService from '@/modules/patient-registration/patient-registration.service';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };

/* eslint-disable @typescript-eslint/no-var-requires */
const migration: {
  addData: (queryInterface: QueryInterface) => Promise<void>;
  removeData: (queryInterface: QueryInterface) => Promise<void>;
} = require('./migrations/20261215000002-add-profile-photo-to-patient-registration.cjs');
const fieldsSeeder: Seeder = require('./seeders/20261209000101-mst-patient-registration.cjs');
const bundleSeeder: Seeder = require('./seeders/20261209000102-dic-config-patient-registration.cjs');
const { toBundleRegistration } = require('./seed-data/patient-registration.cjs');
/* eslint-enable @typescript-eslint/no-var-requires */

async function bundleEntry(): Promise<DicConfig | null> {
  return DicConfig.findOne({ where: { key: 'screens.registration' } });
}

/** A database as seeded before the migration: no photo, every sort order 0, published. */
async function seedBeforeMigration(): Promise<void> {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  await fieldsSeeder.up(queryInterface);
  await bundleSeeder.up(queryInterface);
  await migration.removeData(queryInterface);
  await PatientRegistrationField.update({ sortOrder: 0 }, { where: {} });
  await DicConfig.update({ published: true }, { where: { key: 'screens.registration' } });
}

beforeEach(seedBeforeMigration);

afterAll(async () => {
  await sequelize.close();
});

/*
 * The column change is plain DDL, which SQLite cannot undo on this table; this covers the
 * data step on a database seeded before the migration.
 */
describe('migration: profile photo and sort order for patient registration', () => {
  it('the state before: no photo in the table or the bundle', async () => {
    expect(await PatientRegistrationField.count({ where: { key: 'profilePhoto' } })).toBe(0);
    expect((await bundleEntry())?.value).not.toContain('profilePhoto');
  });

  it('adds the photo first, in the table and the bundle, and marks the bundle unpublished', async () => {
    await migration.addData(sequelize.getQueryInterface());

    const expected = JSON.stringify(toBundleRegistration());
    const entry = await bundleEntry();
    expect(entry?.value).toBe(expected);
    expect(entry?.defaultValue).toBe(expected);
    expect(entry?.published).toBe(false);

    /* The service, reading the migrated rows, builds the same bundle. */
    const { sections } = await patientRegistrationService.getAll();
    expect(sections[0].fields.map((f) => f.key)[0]).toBe('profilePhoto');
    expect(sections[0].fields[0]).toMatchObject({ isLocked: false, platform: 'Mobile' });
  });

  it('is safe to run twice', async () => {
    const queryInterface = sequelize.getQueryInterface();
    await migration.addData(queryInterface);
    await migration.addData(queryInterface);
    expect(await PatientRegistrationField.count({ where: { key: 'profilePhoto' } })).toBe(1);
    expect((await bundleEntry())?.value).toBe(JSON.stringify(toBundleRegistration()));
  });

  it('does nothing on a database not yet seeded', async () => {
    await sequelize.sync({ force: true });
    await migration.addData(sequelize.getQueryInterface());
    expect(await PatientRegistrationField.count()).toBe(0);
    expect(await bundleEntry()).toBeNull();
  });
});
