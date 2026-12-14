import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';

/**
 * One deployment-wide locale setting (`defaultLanguage`, `calendar`, `dateFormat`,
 * `timeFormat`, `temperatureUnit`), published under `locale`. A value may be null.
 */
export class LocaleSetting extends Model<
  InferAttributes<LocaleSetting>,
  InferCreationAttributes<LocaleSetting>
> {
  declare id: CreationOptional<number>;
  declare key: string;
  declare value: string | null;
  declare defaultValue: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

LocaleSetting.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    value: { type: DataTypes.STRING(100), allowNull: true },
    defaultValue: { type: DataTypes.STRING(100), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  {
    sequelize,
    modelName: 'LocaleSetting',
    tableName: 'mst_locale_setting',
  },
);
