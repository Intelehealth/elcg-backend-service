import { QueryInterface } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import '@/modules/visit-details/visit-details.model';
import '@/modules/stage3/stage3.model';
import '@/modules/stage4/stage4.model';

type Seeder = { up: (queryInterface: QueryInterface) => Promise<void> };
type Field = Record<string, unknown>;

/* eslint-disable @typescript-eslint/no-var-requires */
const migration: {
  rewriteBundleEntries: (
    queryInterface: QueryInterface,
    change: (field: Field) => Field,
  ) => Promise<void>;
  withIsEditable: (field: Field) => Field;
  withoutIsEditable: (field: Field) => Field;
} = require('./migrations/20261215000001-add-is-editable-to-visit-details-stage3-stage4.cjs');
const SEEDERS: Seeder[] = [
  require('./seeders/20261211000202-dic-config-visit-details.cjs'),
  require('./seeders/20261214000102-dic-config-stage3.cjs'),
  require('./seeders/20261214000202-dic-config-stage4.cjs'),
];
const BUNDLES: Record<string, () => unknown> = {
  'screens.visitDetails': require('./seed-data/visit-details.cjs').toBundleVisitDetails,
  'screens.stage3': require('./seed-data/stage3.cjs').toBundleStage3,
  'screens.stage4': require('./seed-data/stage4.cjs').toBundleStage4,
};
/* eslint-enable @typescript-eslint/no-var-requires */

async function entries(): Promise<DicConfig[]> {
  return DicConfig.findAll({ where: { key: Object.keys(BUNDLES) } });
}

beforeEach(async () => {
  await sequelize.sync({ force: true });
  const queryInterface = sequelize.getQueryInterface();
  for (const seeder of SEEDERS) await seeder.up(queryInterface);
  await DicConfig.update({ published: true }, { where: { key: Object.keys(BUNDLES) } });
});

afterAll(async () => {
  await sequelize.close();
});

/*
 * The column change is plain DDL, which SQLite cannot undo on these tables; this covers the
 * data step: bundle entries seeded before the migration (without `isEditable`) come out as
 * the seeders now write them.
 */
describe('migration: isEditable for visit details, Stage 3 and Stage 4', () => {
  it('adds isEditable: true after isMandatory to entries seeded without it, published flag kept', async () => {
    const queryInterface = sequelize.getQueryInterface();
    await migration.rewriteBundleEntries(queryInterface, migration.withoutIsEditable);
    const before = await entries();
    expect(before).toHaveLength(3);
    for (const entry of before) {
      expect(entry.value).not.toContain('isEditable');
      expect(entry.defaultValue).not.toContain('isEditable');
    }

    await migration.rewriteBundleEntries(queryInterface, migration.withIsEditable);
    for (const entry of await entries()) {
      const expected = JSON.stringify(BUNDLES[entry.key]());
      expect(entry.value).toBe(expected);
      expect(entry.defaultValue).toBe(expected);
      expect(entry.published).toBe(true);
    }
  });

  it('keeps an admin change and is safe to run twice', () => {
    const field = { key: 'x', isEnabled: true, isMandatory: false, isEditable: false, options: [] };
    expect(migration.withIsEditable(migration.withIsEditable(field))).toEqual(field);
    expect(
      Object.keys(migration.withIsEditable({ key: 'x', isMandatory: true, label: {} })),
    ).toEqual(['key', 'isMandatory', 'isEditable', 'label']);
  });
});
