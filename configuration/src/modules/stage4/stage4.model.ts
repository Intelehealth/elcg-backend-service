import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import type { Label } from '@/utils/label';
import type { FieldOption } from '@/utils/field-options';
import type { FieldSettings, FieldValidation } from '@/modules/stage4/stage4.dto';

export const STAGE4_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type Stage4Platform = (typeof STAGE4_PLATFORMS)[number];

/**
 * A Stage 4 section (`womanMonitoring`, `newbornMonitoring`). `settings` is published
 * between `isEnabled` and `fields`.
 */
export class Stage4Section extends Model<
  InferAttributes<Stage4Section>,
  InferCreationAttributes<Stage4Section>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare label: Label | null;
  declare isEnabled: boolean;
  declare settings: FieldSettings | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

Stage4Section.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    label: { type: DataTypes.JSON, allowNull: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    settings: { type: DataTypes.JSON, allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Stage4Section',
    tableName: 'mst_stage4_section',
  },
);

/**
 * One Stage 4 field (`screens.stage4.sections[].fields`). Keys repeat across sections
 * (`respiratoryRate`, `temperature`, …), so `(section, key)` is unique.
 *
 * Locks, from the configurability matrix: `isLocked` fields cannot be hidden,
 * `isMandatoryLocked` fields cannot change mandatory, and `followsParent` fields are shown
 * and required only when their parent answer asks for it, so neither (nor `isEditable`)
 * can be set on its own. `isEditable` says whether a saved answer can be changed later. `validation`, `settings` (`alert`, `multiSelect`) and `options` are published as
 * the config shows them.
 */
export class Stage4Field extends Model<
  InferAttributes<Stage4Field>,
  InferCreationAttributes<Stage4Field>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare key: string;
  declare section: string;
  declare inputType: string;
  declare isMandatory: boolean;
  declare isEditable: boolean;
  declare isEnabled: boolean;
  declare isLocked: boolean;
  declare isMandatoryLocked: boolean;
  declare followsParent: boolean;
  declare validation: FieldValidation | null;
  declare settings: FieldSettings | null;
  declare options: FieldOption[] | null;
  declare label: Label | null;
  /** The field that reveals this one, and its option value that does; null at top level. */
  declare parentKey: CreationOptional<string | null>;
  declare parentValue: CreationOptional<string | null>;
  declare platform: Stage4Platform | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

Stage4Field.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    key: { type: DataTypes.STRING(100), allowNull: false },
    section: { type: DataTypes.STRING(50), allowNull: false },
    inputType: { type: DataTypes.STRING(50), allowNull: false },
    isMandatory: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isEditable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isMandatoryLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    followsParent: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    validation: { type: DataTypes.JSON, allowNull: true },
    settings: { type: DataTypes.JSON, allowNull: true },
    options: { type: DataTypes.JSON, allowNull: true },
    label: { type: DataTypes.JSON, allowNull: true },
    parentKey: { type: DataTypes.STRING(100), allowNull: true },
    parentValue: { type: DataTypes.STRING(200), allowNull: true },
    platform: { type: DataTypes.ENUM(...STAGE4_PLATFORMS), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'Stage4Field',
    tableName: 'mst_stage4',
    paranoid: true,
    indexes: [{ unique: true, fields: ['section', 'key'], name: 'mst_stage4_section_key' }],
  },
);
