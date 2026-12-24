import request from 'supertest';
import type { Application } from 'express';
import type { Model, QueryInterface } from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { DicConfig } from '@/modules/config/config.model';
import { AuditTrail } from '@/modules/audit-trail/audit-trail.model';
import { SECTION_TABLES, snapshotRows } from '@/modules/config/section-tables';
import { adminAuth, nurseAuth } from './tokens';

type Row = Model & { id: number; isEnabled: boolean };
type Seeder = { up: (queryInterface: QueryInterface, Sequelize: unknown) => Promise<void> };

/* eslint-disable-next-line @typescript-eslint/no-var-requires */
const baselineSeeder: Seeder = require('../../src/db/seeders/20261224000001-dic-config-baseline.cjs');

/**
 * The Discard Changes tests every field section shares: `POST {base}/discardChanges` puts
 * the rows back to the seed before the first publish, and to the last publish after one.
 * Changes are made through the section's own `updateIsEnabled`, on fields an admin can
 * switch (not locked, not following a parent). Call it after the file's `beforeEach`
 * has seeded the section.
 */
export function describeDiscardChanges(app: Application, base: string, key: string): void {
  const tables = SECTION_TABLES[key];

  async function switchable(): Promise<Row[]> {
    const rows = (await tables.fields.findAll({ order: [['id', 'ASC']] })) as Row[];
    return rows.filter((row) => !row.get('isLocked') && !row.get('followsParent')).slice(0, 2);
  }

  async function flip(row: Row): Promise<void> {
    const current = (await tables.fields.findByPk(row.id)) as Row;
    const res = await request(app)
      .put(`${base}/updateIsEnabled/${row.id}`)
      .set('Authorization', adminAuth())
      .send({ isEnabled: !current.isEnabled });
    expect(res.status).toBe(200);
  }

  const isEnabled = async (row: Row) => ((await tables.fields.findByPk(row.id)) as Row).isEnabled;
  const entry = async () => (await DicConfig.findOne({ where: { key } })) as DicConfig;
  const discard = (auth = adminAuth()) =>
    request(app).post(`${base}/discardChanges`).set('Authorization', auth);
  const publish = () =>
    request(app)
      .post('/api/config/publish')
      .set('Authorization', adminAuth())
      .send({ keys: [key] });
  async function status() {
    const res = await request(app).get('/api/config/status').set('Authorization', adminAuth());
    return res.body.keys.find((k: { key: string }) => k.key === key);
  }

  describe(`POST ${base}/discardChanges`, () => {
    beforeEach(async () => {
      /* As seeded: never published. */
      await DicConfig.update({ published: false, publishId: null }, { where: { key } });
    });

    it('the seeded baseline is the seeded rows', async () => {
      expect(JSON.parse((await entry()).baseline as string)).toEqual(await snapshotRows(tables));
      expect(await status()).toMatchObject({ hasChanges: false, lastPublish: null });
    });

    it('the baseline seeder adds the column to an older database and fills an unpublished section', async () => {
      const seeded = (await entry()).baseline;
      const queryInterface = sequelize.getQueryInterface();
      await queryInterface.removeColumn('dic_config', 'baseline');
      await baselineSeeder.up(queryInterface, sequelize.constructor);
      expect((await entry()).baseline).toBe(seeded);
      expect(await status()).toMatchObject({ hasChanges: false });
    });

    it('the baseline seeder leaves a published section to its next publish', async () => {
      await DicConfig.update({ baseline: null, publishId: 1 }, { where: { key } });
      await baselineSeeder.up(sequelize.getQueryInterface(), sequelize.constructor);
      expect((await entry()).baseline).toBeNull();
    });

    it('403 for a non-admin', async () => {
      expect((await discard(nurseAuth())).status).toBe(403);
    });

    it('400 NOTHING_TO_DISCARD without changes', async () => {
      const res = await discard();
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('NOTHING_TO_DISCARD');
    });

    it('before any publish: back to the seeded rows', async () => {
      const [field] = await switchable();
      const seeded = await isEnabled(field);
      await flip(field);
      expect(await status()).toMatchObject({ hasChanges: true });

      expect((await discard()).status).toBe(200);
      expect(await isEnabled(field)).toBe(seeded);
      const row = await entry();
      expect(JSON.parse(row.value as string)).toEqual(JSON.parse(row.defaultValue as string));
      expect(await status()).toMatchObject({ published: false, hasChanges: false });
      const audit = await AuditTrail.findOne({
        where: { activityType: 'CONFIG CHANGES DISCARDED' },
      });
      expect(audit).not.toBeNull();
    });

    it('after a publish: back to that version, keeping what it shipped', async () => {
      const [shipped, later] = await switchable();
      const shippedValue = !(await isEnabled(shipped));
      const laterValue = await isEnabled(later);
      await flip(shipped);
      expect((await publish()).status).toBe(200);
      const published = (await entry()).value;
      await flip(later);

      expect((await discard()).status).toBe(200);
      expect(await isEnabled(shipped)).toBe(shippedValue);
      expect(await isEnabled(later)).toBe(laterValue);
      expect(JSON.parse((await entry()).value as string)).toEqual(JSON.parse(published as string));
      expect(await status()).toMatchObject({ published: true, hasChanges: false });
    });

    it('400 NO_BASELINE for a version published before Discard Changes existed', async () => {
      const [field] = await switchable();
      expect((await publish()).status).toBe(200);
      await DicConfig.update({ baseline: null }, { where: { key } });
      await flip(field);
      const res = await discard();
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('NO_BASELINE');
    });
  });
}
