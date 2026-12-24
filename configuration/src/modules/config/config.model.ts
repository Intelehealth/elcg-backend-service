import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';
import { CONFIG_VALUE_TYPES, type ConfigValueType } from '@/modules/config/config.dto';

/**
 * One entry of the config bundle, ported from IH `dic_config`. Each module that owns a
 * part of the bundle (theme config, …) rewrites its own key and sets `published` back
 * to false; `POST /api/config/publish` turns every key, or the keys it is given, into the
 * next published bundle. `publishId` is the `dic_publish` row (bundle version) that shipped
 * the key's current value, null until it is first published.
 *
 * `value` holds text; `type` says how to parse it into the bundle (see `parseValue`).
 * `baseline` is what a field section's Discard goes back to: the section's rows (see
 * `section-tables.ts`) as the seed set them, then as the key's last publish shipped them.
 * Null for keys without a Discard of their own.
 */
export class DicConfig extends Model<
  InferAttributes<DicConfig>,
  InferCreationAttributes<DicConfig>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare value: string | null;
  declare type: ConfigValueType;
  declare defaultValue: string | null;
  declare baseline: CreationOptional<string | null>;
  declare published: CreationOptional<boolean>;
  declare publishId: CreationOptional<number | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare deletedAt: CreationOptional<Date | null>;
}

DicConfig.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    value: { type: DataTypes.TEXT, allowNull: true },
    type: { type: DataTypes.ENUM(...CONFIG_VALUE_TYPES), allowNull: false },
    defaultValue: { type: DataTypes.TEXT, allowNull: true },
    baseline: { type: DataTypes.TEXT, allowNull: true },
    published: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    publishId: { type: DataTypes.INTEGER, allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
    deletedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'DicConfig', tableName: 'dic_config', paranoid: true },
);
