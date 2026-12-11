import { Router } from 'express';

import * as anchorController from '../controllers/anchorController.js';
import * as stopController from '../controllers/stopController.js';
import * as transportController from '../controllers/transportController.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireOfficeRole, requireRole } from '../middleware/requireRole.js';
import { validate } from '../middleware/validate.js';
import {
  addStopSchema,
  completeLoadingSchema,
  completeUnloadingSchema,
  listStopsSchema,
  reorderStopsSchema,
  setStopStatusSchema,
  startLoadingSchema,
  startUnloadingSchema,
  stopIdSchema,
  updateStopSchema,
} from '../schemas/stop.js';
import { listAnchorsSchema, verifyAnchorSchema } from '../schemas/anchor.js';
import {
  createTransportSchema,
  listTransportEventsSchema,
  listTransportsSchema,
  setAssignmentSchema,
  setConditionSchema,
  setTransportStatusSchema,
  transportIdSchema,
  updateTransportSchema,
} from '../schemas/transport.js';

export const transportRouter = Router();

transportRouter.use(requireAuth);
transportRouter.use(requireOfficeRole);

const canWrite = requireRole('company_admin', 'dispatcher');

transportRouter.get('/', validate(listTransportsSchema), transportController.listTransports);
transportRouter.get(
  '/:transportId',
  validate(transportIdSchema),
  transportController.getTransport,
);
transportRouter.get(
  '/:transportId/events',
  validate(listTransportEventsSchema),
  transportController.listEvents,
);

transportRouter.get(
  '/:transportId/anchors',
  validate(listAnchorsSchema),
  anchorController.listAnchors,
);
transportRouter.get(
  '/:transportId/anchors/:anchorId/verification',
  validate(verifyAnchorSchema),
  anchorController.verifyAnchor,
);

transportRouter.post('/', canWrite, validate(createTransportSchema), transportController.createTransport);
transportRouter.patch(
  '/:transportId',
  canWrite,
  validate(updateTransportSchema),
  transportController.updateTransport,
);
transportRouter.patch(
  '/:transportId/assignment',
  canWrite,
  validate(setAssignmentSchema),
  transportController.setAssignment,
);
transportRouter.patch(
  '/:transportId/status',
  canWrite,
  validate(setTransportStatusSchema),
  transportController.setStatus,
);
transportRouter.patch(
  '/:transportId/condition',
  canWrite,
  validate(setConditionSchema),
  transportController.setCondition,
);

transportRouter.get(
  '/:transportId/stops',
  validate(listStopsSchema),
  stopController.listStops,
);

transportRouter.post(
  '/:transportId/stops',
  canWrite,
  validate(addStopSchema),
  stopController.addStop,
);

transportRouter.patch(
  '/:transportId/stops/reorder',
  canWrite,
  validate(reorderStopsSchema),
  stopController.reorderStops,
);

transportRouter.patch(
  '/:transportId/stops/:stopId',
  canWrite,
  validate(updateStopSchema),
  stopController.updateStop,
);

transportRouter.patch(
  '/:transportId/stops/:stopId/status',
  canWrite,
  validate(setStopStatusSchema),
  stopController.setStopStatus,
);

transportRouter.delete(
  '/:transportId/stops/:stopId',
  canWrite,
  validate(stopIdSchema),
  stopController.removeStop,
);

transportRouter.post(
  '/:transportId/stops/:stopId/loading',
  canWrite,
  validate(startLoadingSchema),
  stopController.startLoading,
);

transportRouter.post(
  '/:transportId/stops/:stopId/loading/completion',
  canWrite,
  validate(completeLoadingSchema),
  stopController.completeLoading,
);

transportRouter.post(
  '/:transportId/stops/:stopId/unloading',
  canWrite,
  validate(startUnloadingSchema),
  stopController.startUnloading,
);

transportRouter.post(
  '/:transportId/stops/:stopId/unloading/completion',
  canWrite,
  validate(completeUnloadingSchema),
  stopController.completeUnloading,
);
