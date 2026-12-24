import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';

/** Activity types written so far. IH uses the same strings, apart from the label one. */
export const AUDIT_ACTIVITY = {
  CONFIG_PUBLISHED: 'CONFIG PUBLISHED',
  THEME_CONFIG_UPDATED: 'THEME CONFIG UPDATED',
  /** Not in IH, which cannot go back to the published branding. */
  THEME_CONFIG_DISCARDED: 'THEME CONFIG DISCARDED',
  /** Not in IH: a field section's Discard Changes (patient registration, Stage 3, …). */
  CONFIG_CHANGES_DISCARDED: 'CONFIG CHANGES DISCARDED',
  FEATURE_CONFIG_UPDATED: 'FEATURE CONFIG UPDATED',
  PATIENT_REGISTRATION_FIELD_STATUS_UPDATED: 'PATIENT REGISTRATION FIELD STATUS UPDATED',
  PATIENT_REGISTRATION_FIELD_MANDATORY_STATUS_UPDATED:
    'PATIENT REGISTRATION FIELD MANDATORY STATUS UPDATED',
  PATIENT_REGISTRATION_FIELD_EDITABLE_STATUS_UPDATED:
    'PATIENT REGISTRATION FIELD EDITABLE STATUS UPDATED',
  PATIENT_REGISTRATION_FIELD_VALIDATION_UPDATED: 'PATIENT REGISTRATION FIELD VALIDATION UPDATED',
  /** Not in IH, which has neither registration field settings nor labels per language. */
  PATIENT_REGISTRATION_FIELD_SETTINGS_UPDATED: 'PATIENT REGISTRATION FIELD SETTINGS UPDATED',
  PATIENT_REGISTRATION_FIELD_LABEL_UPDATED: 'PATIENT REGISTRATION FIELD LABEL UPDATED',
  /** Visit details: not in IH. */
  VISIT_DETAILS_FIELD_STATUS_UPDATED: 'VISIT DETAILS FIELD STATUS UPDATED',
  VISIT_DETAILS_FIELD_MANDATORY_STATUS_UPDATED: 'VISIT DETAILS FIELD MANDATORY STATUS UPDATED',
  VISIT_DETAILS_FIELD_EDITABLE_STATUS_UPDATED: 'VISIT DETAILS FIELD EDITABLE STATUS UPDATED',
  VISIT_DETAILS_FIELD_VALIDATION_UPDATED: 'VISIT DETAILS FIELD VALIDATION UPDATED',
  VISIT_DETAILS_FIELD_LABEL_UPDATED: 'VISIT DETAILS FIELD LABEL UPDATED',
  VISIT_DETAILS_OPTION_UPDATED: 'VISIT DETAILS OPTION UPDATED',
  VISIT_DETAILS_OPTION_ORDER_UPDATED: 'VISIT DETAILS OPTION ORDER UPDATED',
  /** Stage 3: not in IH. */
  STAGE3_FIELD_STATUS_UPDATED: 'STAGE 3 FIELD STATUS UPDATED',
  STAGE3_FIELD_MANDATORY_STATUS_UPDATED: 'STAGE 3 FIELD MANDATORY STATUS UPDATED',
  STAGE3_FIELD_EDITABLE_STATUS_UPDATED: 'STAGE 3 FIELD EDITABLE STATUS UPDATED',
  STAGE3_FIELD_LABEL_UPDATED: 'STAGE 3 FIELD LABEL UPDATED',
  STAGE3_OPTION_UPDATED: 'STAGE 3 OPTION UPDATED',
  STAGE3_OPTION_ORDER_UPDATED: 'STAGE 3 OPTION ORDER UPDATED',
  /** Stage 4: not in IH. */
  STAGE4_FIELD_STATUS_UPDATED: 'STAGE 4 FIELD STATUS UPDATED',
  STAGE4_FIELD_MANDATORY_STATUS_UPDATED: 'STAGE 4 FIELD MANDATORY STATUS UPDATED',
  STAGE4_FIELD_EDITABLE_STATUS_UPDATED: 'STAGE 4 FIELD EDITABLE STATUS UPDATED',
  STAGE4_FIELD_VALIDATION_UPDATED: 'STAGE 4 FIELD VALIDATION UPDATED',
  STAGE4_FIELD_LABEL_UPDATED: 'STAGE 4 FIELD LABEL UPDATED',
  STAGE4_OPTION_UPDATED: 'STAGE 4 OPTION UPDATED',
  /** Locale: not in IH. */
  LOCALE_TEMPERATURE_UNIT_UPDATED: 'LOCALE TEMPERATURE UNIT UPDATED',
  LOCALE_DEFAULT_LANGUAGE_UPDATED: 'LOCALE DEFAULT LANGUAGE UPDATED',
} as const;

export type AuditActivity = (typeof AUDIT_ACTIVITY)[keyof typeof AUDIT_ACTIVITY];

/**
 * Who changed which configuration, ported from IH `audit_trail`.
 *
 * `activityType` is a string column, not IH's ENUM: IH needed an ALTER TABLE migration
 * for every new module (six so far). `AUDIT_ACTIVITY` keeps the values typed instead.
 */
export class AuditTrail extends Model<
  InferAttributes<AuditTrail>,
  InferCreationAttributes<AuditTrail>
> {
  declare id: CreationOptional<number>;
  declare userId: string;
  declare userName: string | null;
  declare activityType: AuditActivity;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

AuditTrail.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    userId: { type: DataTypes.STRING(64), allowNull: false },
    userName: { type: DataTypes.STRING(255), allowNull: true },
    activityType: { type: DataTypes.STRING(100), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'AuditTrail', tableName: 'audit_trail' },
);
