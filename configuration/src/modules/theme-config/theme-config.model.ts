import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';

export const THEME_PLATFORMS = ['Mobile', 'Webapp', 'Both'] as const;
export type ThemePlatform = (typeof THEME_PLATFORMS)[number];

/**
 * One branding setting, ported from IH `theme_config`: a logo path, a colour, a text, or
 * JSON for the slides and the help tour. An empty `value` falls back to `defaultValue`
 * when the bundle is built. `platform` says which app reads the key. IH added that
 * column in a migration but never declared it on the model.
 */
export class ThemeConfig extends Model<
  InferAttributes<ThemeConfig>,
  InferCreationAttributes<ThemeConfig>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare value: string | null;
  declare defaultValue: string;
  declare platform: ThemePlatform | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

ThemeConfig.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    value: { type: DataTypes.TEXT, allowNull: true },
    defaultValue: { type: DataTypes.TEXT, allowNull: false },
    platform: { type: DataTypes.ENUM(...THEME_PLATFORMS), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'ThemeConfig', tableName: 'theme_config' },
);
