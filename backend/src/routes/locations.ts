import { Router } from 'express';

import * as locationController from '../controllers/locationController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole, requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  createLocationSchema,
  listLocationsSchema,
  locationIdSchema,
  setLocationActiveSchema,
  updateLocationSchema,
} from '../schemas/location.js';

export const locationRouter = Router();

locationRouter.use(requireAuth);
locationRouter.use(requireOfficeRole);

const canWrite = requireRole('company_admin', 'dispatcher');

locationRouter.get('/', validate(listLocationsSchema), locationController.listLocations);
locationRouter.get('/:locationId', validate(locationIdSchema), locationController.getLocation);

locationRouter.post(
  '/',
  canWrite,
  validate(createLocationSchema),
  locationController.createLocation,
);
locationRouter.patch(
  '/:locationId',
  canWrite,
  validate(updateLocationSchema),
  locationController.updateLocation,
);
locationRouter.patch(
  '/:locationId/active',
  canWrite,
  validate(setLocationActiveSchema),
  locationController.setLocationActive,
);
