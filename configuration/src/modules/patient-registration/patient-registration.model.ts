import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import type {
  FieldLabel,
  FieldOption,
  FieldSettings,
  FieldValidation,
} from '@/modules/patient-registration/patient-registration.dto';

export const PATIENT_REG_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type PatientRegPlatform = (typeof PATIENT_REG_PLATFORMS)[number];

/** A registration section (`personal`, `address`): its label and whether it is shown. */
export class PatientRegistrationSection extends Model<
  InferAttributes<PatientRegistrationSection>,
  InferCreationAttributes<PatientRegistrationSection>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare label: FieldLabel | null;
  declare isEnabled: boolean;
  declare isLocked: boolean;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

PatientRegistrationSection.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    label: { type: DataTypes.JSON, allowNull: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'PatientRegistrationSection',
    tableName: 'mst_patient_registration_section',
  },
);

/**
 * One patient registration field, ported from IH `mst_patient_registration`.
 *
 * `isLocked` fields cannot be hidden or made optional. `isHierarchyLevel` puts an address
 * field in `addressHierarchy.levels`. `isEditable` is null where the setting does not
 * apply. `validation`, `options` and `settings` are published as the config shows them;
 * `settings` is spread next to `validation` (`captureMode`, `source`, …). Fields are
 * rendered in `sortOrder`.
 */
export class PatientRegistrationField extends Model<
  InferAttributes<PatientRegistrationField>,
  InferCreationAttributes<PatientRegistrationField>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare key: string;
  declare section: string;
  declare sortOrder: CreationOptional<number>;
  declare inputType: string;
  declare isHierarchyLevel: boolean;
  declare isMandatory: boolean;
  declare isEditable: boolean | null;
  declare isEnabled: boolean;
  declare isLocked: boolean;
  declare validation: FieldValidation | null;
  declare options: FieldOption[] | null;
  declare settings: FieldSettings | null;
  declare label: FieldLabel | null;
  declare platform: PatientRegPlatform | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

PatientRegistrationField.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    section: { type: DataTypes.STRING(50), allowNull: false },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    inputType: { type: DataTypes.STRING(50), allowNull: false },
    isHierarchyLevel: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isMandatory: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isEditable: { type: DataTypes.BOOLEAN, allowNull: true },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    validation: { type: DataTypes.JSON, allowNull: true },
    options: { type: DataTypes.JSON, allowNull: true },
    settings: { type: DataTypes.JSON, allowNull: true },
    label: { type: DataTypes.JSON, allowNull: true },
    platform: { type: DataTypes.ENUM(...PATIENT_REG_PLATFORMS), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'PatientRegistrationField',
    tableName: 'mst_patient_registration',
    paranoid: true,
  },
);
