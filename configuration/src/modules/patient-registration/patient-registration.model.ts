import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import type { FieldLabel, FieldValidations } from '@/modules/patient-registration/patient-registration.dto';

/** IH's section values, without `Other`: eZazi registers Personal and Address only. */
export const PATIENT_REG_SECTIONS = ['Personal', 'Address'] as const;
export type PatientRegSection = (typeof PATIENT_REG_SECTIONS)[number];

export const PATIENT_REG_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type PatientRegPlatform = (typeof PATIENT_REG_PLATFORMS)[number];

/**
 * One patient registration field, ported from IH `mst_patient_registration`.
 *
 * `isLocked` fields cannot be hidden or made optional. `validations` holds the field's
 * rules (see `FIELD_VALIDATION_SCHEMAS`). `label` is new: the field's label per language,
 * shaped like the revamp config's `label` ({ en, hi, ne }). IH has only the English
 * `name`, which is kept.
 */
export class PatientRegistrationField extends Model<
  InferAttributes<PatientRegistrationField>,
  InferCreationAttributes<PatientRegistrationField>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare key: string;
  declare section: PatientRegSection;
  declare isMandatory: boolean;
  declare isEditable: boolean;
  declare isEnabled: boolean;
  declare isLocked: boolean;
  declare validations: FieldValidations | null;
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
    section: { type: DataTypes.ENUM(...PATIENT_REG_SECTIONS), allowNull: false },
    isMandatory: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isEditable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    isLocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    validations: { type: DataTypes.JSON, allowNull: true },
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
