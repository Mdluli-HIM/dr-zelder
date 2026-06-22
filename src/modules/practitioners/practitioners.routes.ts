import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  createPractitioner,
  deactivatePractitioner,
  getPractitionerById,
  listPractitioners,
  updatePractitioner,
} from "./practitioners.controller";
import {
  createPractitionerSchema,
  practitionerIdParamSchema,
  practitionerListQuerySchema,
  updatePractitionerSchema,
} from "./practitioners.validation";

const router = Router();

router.get(
  "/",
  authenticate,
  validate({ query: practitionerListQuerySchema }),
  listPractitioners,
);

router.get(
  "/:id",
  authenticate,
  validate({ params: practitionerIdParamSchema }),
  getPractitionerById,
);

router.post(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ body: createPractitionerSchema }),
  createPractitioner,
);

router.patch(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: practitionerIdParamSchema, body: updatePractitionerSchema }),
  updatePractitioner,
);

router.delete(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: practitionerIdParamSchema }),
  deactivatePractitioner,
);

export default router;
