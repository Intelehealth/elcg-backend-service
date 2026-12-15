import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import type { Label } from '@/utils/label';
import type {
  FieldOption,
  FieldSettings,
  FieldValidation,
} from '@/modules/visit-details/visit-details.dto';

export const VISIT_DETAILS_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type VisitDetailsPlatform = (typeof VISIT_DETAILS_PLATFORMS)[number];

/**
 * One visit details field (`screens.visitDetails.fields`).
 *
 * `isLocked` fields cannot be hidden or made optional. `isEditable` (whether a saved answer
 * can be changed later) is not limited by the lock. `validation`, `settings` and
 * `options` are published as the config shows them; `settings` (`multiSelect`, `source`,
 * `defaultValue`, `derivation`) is spread after `validation`. `section` groups fields on
 * the admin screen and is not published.
 */
export class VisitDetailsField extends Model<
  InferAttributes<VisitDetailsField>,
  InferCreationAttributes<VisitDetailsField>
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
  declare validation: FieldValidation | null;
  declare settings: FieldSettings | null;
  declare options: FieldOption[] | null;
  declare label: Label | null;
  declare platform: VisitDetailsPlatform | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

VisitDetailsField.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    section: { type: DataTypes.STRING(50), allowNull: false },
    inputType: { type: DataTypes.STRING(50), allowNull: false },
    isMandatory: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isEditable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    validation: { type: DataTypes.JSON, allowNull: true },
    settings: { type: DataTypes.JSON, allowNull: true },
    options: { type: DataTypes.JSON, allowNull: true },
    label: { type: DataTypes.JSON, allowNull: true },
    platform: { type: DataTypes.ENUM(...VISIT_DETAILS_PLATFORMS), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'VisitDetailsField',
    tableName: 'mst_visit_details',
    paranoid: true,
  },
);
