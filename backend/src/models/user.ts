import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare passwordHash: string;
  declare pinHash: CreationOptional<string | null>;
  declare pinFailedAttempts: CreationOptional<number>;
  declare pinLockedUntil: CreationOptional<Date | null>;
  declare firstName: string;
  declare lastName: string;
  declare isActive: CreationOptional<boolean>;
  declare isPlatformAdmin: CreationOptional<boolean>;
  declare lastLoginAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initUserModel(sequelize: Sequelize): void {
  User.init(
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      email: { type: DataTypes.STRING, allowNull: false, unique: true },
      passwordHash: { type: DataTypes.STRING, allowNull: false },
      pinHash: { type: DataTypes.STRING, allowNull: true },
      pinFailedAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      pinLockedUntil: { type: DataTypes.DATE, allowNull: true },
      firstName: { type: DataTypes.STRING, allowNull: false },
      lastName: { type: DataTypes.STRING, allowNull: false },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      isPlatformAdmin: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      modelName: 'User',
      tableName: 'users',
      defaultScope: { attributes: { exclude: ['passwordHash', 'pinHash'] } },
      scopes: {
        withPassword: { attributes: { include: ['passwordHash'] } },
        withPin: { attributes: { include: ['pinHash'] } },
      },
    },
  );
}
