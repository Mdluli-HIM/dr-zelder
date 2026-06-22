import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  assignPractitionerToService,
  createService,
  deactivateService,
  getServiceById,
  listServices,
  removePractitionerFromService,
  updateService,
} from "./services.controller";
import {
  createServiceSchema,
  serviceIdParamSchema,
  serviceListQuerySchema,
  servicePractitionerParamSchema,
  updateServiceSchema,
} from "./services.validation";

const router = Router();

router.get(
  "/",
  authenticate,
  validate({ query: serviceListQuerySchema }),
  listServices,
);

router.get(
  "/:id",
  authenticate,
  validate({ params: serviceIdParamSchema }),
  getServiceById,
);

router.post(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ body: createServiceSchema }),
  createService,
);

router.patch(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: serviceIdParamSchema, body: updateServiceSchema }),
  updateService,
);

router.delete(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: serviceIdParamSchema }),
  deactivateService,
);

router.post(
  "/:serviceId/practitioners/:practitionerId",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: servicePractitionerParamSchema }),
  assignPractitionerToService,
);

router.delete(
  "/:serviceId/practitioners/:practitionerId",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: servicePractitionerParamSchema }),
  removePractitionerFromService,
);

export default router;
