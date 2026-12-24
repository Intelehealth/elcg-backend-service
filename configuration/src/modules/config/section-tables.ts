import type { Model, ModelStatic, Transaction } from 'sequelize';
import {
  PatientRegistrationField,
  PatientRegistrationSection,
} from '@/modules/patient-registration/patient-registration.model';
import {
  VisitDetailsField,
  VisitDetailsSection,
} from '@/modules/visit-details/visit-details.model';
import { Stage3Field, Stage3Section } from '@/modules/stage3/stage3.model';
import { Stage4Field, Stage4Section } from '@/modules/stage4/stage4.model';
import { PATIENT_REGISTRATION_BUNDLE_KEY } from '@/modules/patient-registration/patient-registration.dto';
import { VISIT_DETAILS_BUNDLE_KEY } from '@/modules/visit-details/visit-details.dto';
import { STAGE3_BUNDLE_KEY } from '@/modules/stage3/stage3.dto';
import { STAGE4_BUNDLE_KEY } from '@/modules/stage4/stage4.dto';

/*
 * A field section's baseline (`dic_config.baseline`): its rows as the seed set them, then as
 * the key's last publish shipped them. Discard Changes puts the rows back to it. Only the
 * columns an admin can change are kept, each row named by its key (fields by section and
 * key). Mirrors `toBaseline` in `src/db/seed-data/baseline.cjs`, which the seeders use.
 */

/** The section and field tables behind one bundle key. */
export interface SectionTables {
  sections: ModelStatic<Model>;
  fields: ModelStatic<Model>;
}

/** The bundle keys whose admin screens have a Discard Changes. */
export const SECTION_TABLES: Readonly<Record<string, SectionTables>> = {
  [PATIENT_REGISTRATION_BUNDLE_KEY]: {
    sections: PatientRegistrationSection,
    fields: PatientRegistrationField,
  },
  [VISIT_DETAILS_BUNDLE_KEY]: { sections: VisitDetailsSection, fields: VisitDetailsField },
  [STAGE3_BUNDLE_KEY]: { sections: Stage3Section, fields: Stage3Field },
  [STAGE4_BUNDLE_KEY]: { sections: Stage4Section, fields: Stage4Field },
};

const SECTION_COLUMNS = ['label', 'isEnabled', 'settings'] as const;
const FIELD_COLUMNS = [
  'label',
  'isEnabled',
  'isMandatory',
  'isEditable',
  'validation',
  'options',
  'settings',
] as const;

type Row = Record<string, unknown>;

export interface Baseline {
  sections: Row[];
  fields: Row[];
}

function pick(row: Row, columns: readonly string[]): Row {
  return Object.fromEntries(columns.map((column) => [column, row[column] ?? null]));
}

/**
 * The tables' rows now, as a baseline: plain JSON, as it is stored and read back, so it
 * compares equal to a stored baseline with the same rows.
 */
export async function snapshotRows(
  tables: SectionTables,
  transaction?: Transaction,
): Promise<Baseline> {
  const [sections, fields] = await Promise.all([
    tables.sections.findAll({ order: [['id', 'ASC']], transaction }),
    tables.fields.findAll({ order: [['id', 'ASC']], transaction }),
  ]);
  const plain = (row: Model): Row => row.get({ plain: true }) as Row;
  const baseline: Baseline = {
    sections: sections.map(plain).map((s) => ({ key: s.key, ...pick(s, SECTION_COLUMNS) })),
    fields: fields
      .map(plain)
      .map((f) => ({ section: f.section, key: f.key, ...pick(f, FIELD_COLUMNS) })),
  };
  return JSON.parse(JSON.stringify(baseline)) as Baseline;
}

/** The columns of `row` that `table` has. */
function columnsOf(table: ModelStatic<Model>, row: Row, columns: readonly string[]): Row {
  const attributes = table.getAttributes();
  return Object.fromEntries(columns.filter((c) => c in attributes).map((c) => [c, row[c]]));
}

/**
 * Puts the tables' rows back to `baseline`. A row the baseline does not name is left as it
 * is, and a baseline row the tables no longer have is skipped.
 */
export async function restoreRows(
  tables: SectionTables,
  baseline: Baseline,
  transaction: Transaction,
): Promise<void> {
  for (const section of baseline.sections) {
    await tables.sections.update(columnsOf(tables.sections, section, SECTION_COLUMNS), {
      where: { key: section.key as string },
      transaction,
    });
  }
  for (const field of baseline.fields) {
    await tables.fields.update(columnsOf(tables.fields, field, FIELD_COLUMNS), {
      where: { section: field.section as string, key: field.key as string },
      transaction,
    });
  }
}
