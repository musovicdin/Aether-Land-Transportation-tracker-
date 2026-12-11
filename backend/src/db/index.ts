import { Sequelize } from 'sequelize';

import { env, isProduction, isTest } from '../env.js';
import { Company, initCompanyModel } from '../models/company.js';
import { BlockchainAnchor, initBlockchainAnchorModel } from '../models/blockchainAnchor.js';
import { CompanyMembership, initCompanyMembershipModel } from '../models/companyMembership.js';
import { Driver, initDriverModel } from '../models/driver.js';
import { LoadingRecord, initLoadingRecordModel } from '../models/loadingRecord.js';
import { Location, initLocationModel } from '../models/location.js';
import { Transport, initTransportModel } from '../models/transport.js';
import { TransportEvent, initTransportEventModel } from '../models/transportEvent.js';
import { TransportStop, initTransportStopModel } from '../models/transportStop.js';
import { UnloadingRecord, initUnloadingRecordModel } from '../models/unloadingRecord.js';
import { User, initUserModel } from '../models/user.js';
import { Vehicle, initVehicleModel } from '../models/vehicle.js';
import { UserInvitation, initUserInvitationModel } from '../models/userInvitation.js';

export const sequelize = new Sequelize({
  dialect: 'postgres',
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  username: env.DB_USER,
  password: env.DB_PASSWORD,
  logging: isProduction || isTest ? false : (sql) => console.log(`[sql] ${sql}`),
  define: {
    underscored: true,
    timestamps: true,
  },
});

export function initModels(): void {
  initCompanyModel(sequelize);
  initUserModel(sequelize);
  initCompanyMembershipModel(sequelize);
  initUserInvitationModel(sequelize);
  initLocationModel(sequelize);
  initVehicleModel(sequelize);
  initDriverModel(sequelize);
  initTransportModel(sequelize);
  initTransportEventModel(sequelize);
  initTransportStopModel(sequelize);
  initLoadingRecordModel(sequelize);
  initUnloadingRecordModel(sequelize);
  initBlockchainAnchorModel(sequelize);

  Company.hasMany(CompanyMembership, { foreignKey: 'companyId', as: 'memberships' });
  CompanyMembership.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

  User.hasMany(CompanyMembership, { foreignKey: 'userId', as: 'memberships' });
  CompanyMembership.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  Company.hasMany(Location, { foreignKey: 'companyId', as: 'locations' });
  Location.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

  Company.hasMany(Driver, { foreignKey: 'companyId', as: 'drivers' });
  Driver.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

  Driver.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasOne(Driver, { foreignKey: 'userId', as: 'driverProfile' });

  Company.hasMany(Vehicle, { foreignKey: 'companyId', as: 'vehicles' });
  Vehicle.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

  Company.hasMany(Transport, { foreignKey: 'companyId', as: 'transports' });
  Transport.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });

  Transport.belongsTo(Vehicle, { foreignKey: 'vehicleId', as: 'vehicle' });
  Vehicle.hasMany(Transport, { foreignKey: 'vehicleId', as: 'transports' });

  Transport.belongsTo(Driver, { foreignKey: 'driverId', as: 'driver' });
  Driver.hasMany(Transport, { foreignKey: 'driverId', as: 'transports' });

  Transport.belongsTo(User, { foreignKey: 'createdByUserId', as: 'createdBy' });

  Transport.hasMany(TransportStop, { foreignKey: 'transportId', as: 'stops' });
  TransportStop.belongsTo(Transport, { foreignKey: 'transportId', as: 'transport' });
  TransportStop.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  TransportStop.belongsTo(Location, { foreignKey: 'locationId', as: 'location' });
  Location.hasMany(TransportStop, { foreignKey: 'locationId', as: 'stops' });

  Transport.hasMany(TransportEvent, { foreignKey: 'transportId', as: 'events' });
  TransportEvent.belongsTo(Transport, { foreignKey: 'transportId', as: 'transport' });
  TransportEvent.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  TransportEvent.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  TransportEvent.belongsTo(Location, { foreignKey: 'locationId', as: 'location' });
  TransportEvent.belongsTo(TransportStop, { foreignKey: 'transportStopId', as: 'stop' });

  TransportStop.hasOne(LoadingRecord, { foreignKey: 'transportStopId', as: 'loading' });
  LoadingRecord.belongsTo(TransportStop, { foreignKey: 'transportStopId', as: 'stop' });
  LoadingRecord.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  LoadingRecord.belongsTo(Transport, { foreignKey: 'transportId', as: 'transport' });
  LoadingRecord.belongsTo(User, { foreignKey: 'responsibleUserId', as: 'responsible' });
  Transport.hasMany(LoadingRecord, { foreignKey: 'transportId', as: 'loadingRecords' });

  TransportStop.hasOne(UnloadingRecord, { foreignKey: 'transportStopId', as: 'unloading' });
  UnloadingRecord.belongsTo(TransportStop, { foreignKey: 'transportStopId', as: 'stop' });
  UnloadingRecord.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  UnloadingRecord.belongsTo(Transport, { foreignKey: 'transportId', as: 'transport' });
  UnloadingRecord.belongsTo(User, { foreignKey: 'responsibleUserId', as: 'responsible' });
  Transport.hasMany(UnloadingRecord, { foreignKey: 'transportId', as: 'unloadingRecords' });

  BlockchainAnchor.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  BlockchainAnchor.belongsTo(Transport, { foreignKey: 'transportId', as: 'transport' });
  BlockchainAnchor.belongsTo(TransportEvent, { foreignKey: 'transportEventId', as: 'event' });

  Company.hasMany(UserInvitation, { foreignKey: 'companyId', as: 'invitations' });
  UserInvitation.belongsTo(Company, { foreignKey: 'companyId', as: 'company' });
  UserInvitation.belongsTo(User, { foreignKey: 'invitedByUserId', as: 'invitedBy' });
}

export async function assertDatabaseConnection(): Promise<void> {
  await sequelize.authenticate();
}
