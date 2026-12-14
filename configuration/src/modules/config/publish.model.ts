import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
} from 'sequelize';
import { sequelize } from '@/db/sequelize';

/**
 * One row per published bundle, ported from IH `dic_publish`. The bundle itself is a JSON
 * file; `path` is relative to `PUBLIC_DIR` (`configs/config-<ms>.json`). The highest `id`
 * is the current bundle version.
 */
export class DicPublish extends Model<
  InferAttributes<DicPublish>,
  InferCreationAttributes<DicPublish>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare path: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

DicPublish.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    path: { type: DataTypes.STRING(255), allowNull: false },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'DicPublish', tableName: 'dic_publish' },
);
