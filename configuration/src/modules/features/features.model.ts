import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import type { FeatureSettings } from '@/modules/features/features.dto';

export const FEATURE_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type FeaturePlatform = (typeof FEATURE_PLATFORMS)[number];

/**
 * One app feature that can be switched on or off, ported from IH `mst_features`.
 *
 * `settings` is new: a feature's fixed settings published next to `isEnabled`
 * (`viewLcg.paperSize`). IH features are on/off only.
 */
export class Feature extends Model<InferAttributes<Feature>, InferCreationAttributes<Feature>> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare name: string;
  declare isEnabled: boolean;
  declare settings: FeatureSettings | null;
  declare platform: FeaturePlatform | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

Feature.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    isEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    settings: { type: DataTypes.JSON, allowNull: true },
    platform: { type: DataTypes.ENUM(...FEATURE_PLATFORMS), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'Feature', tableName: 'mst_feature', paranoid: true },
);
