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
 * file; `path` is relative to `PUBLIC_DIR` (`configs/config-<ms>.json`). `id` is the bundle
 * version; the highest is the current one. `publishedBy` is the publisher's display name
 * (null for publishes older than the column whose audit entry was not found).
 */
export class DicPublish extends Model<
  InferAttributes<DicPublish>,
  InferCreationAttributes<DicPublish>
> {
  declare id: CreationOptional<number>;
  declare name: string;
  declare path: string;
  declare publishedBy: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

DicPublish.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(255), allowNull: false },
    path: { type: DataTypes.STRING(255), allowNull: false },
    publishedBy: { type: DataTypes.STRING(255), allowNull: true },
    createdAt: DataTypes.DATE,
    updatedAt: DataTypes.DATE,
  },
  { sequelize, modelName: 'DicPublish', tableName: 'dic_publish' },
);
