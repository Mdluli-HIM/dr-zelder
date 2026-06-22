import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  archivePatient,
  createPatient,
  getPatientById,
  listPatients,
  updatePatient,
} from "./patients.controller";
import {
  createPatientSchema,
  patientIdParamSchema,
  patientListQuerySchema,
  updatePatientSchema,
} from "./patients.validation";

const router = Router();

router.get(
  "/",
  authenticate,
  authorize(
    "SUPER_ADMIN",
    "PRACTICE_MANAGER",
    "RECEPTIONIST",
    "PRACTITIONER",
    "VISITING_SPECIALIST",
    "BILLING_USER",
  ),
  validate({ query: patientListQuerySchema }),
  listPatients,
);

router.get(
  "/:id",
  authenticate,
  authorize(
    "SUPER_ADMIN",
    "PRACTICE_MANAGER",
    "RECEPTIONIST",
    "PRACTITIONER",
    "VISITING_SPECIALIST",
    "BILLING_USER",
  ),
  validate({ params: patientIdParamSchema }),
  getPatientById,
);

router.post(
  "/",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER", "RECEPTIONIST"),
  validate({ body: createPatientSchema }),
  createPatient,
);

router.patch(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER", "RECEPTIONIST"),
  validate({ params: patientIdParamSchema, body: updatePatientSchema }),
  updatePatient,
);

router.delete(
  "/:id",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: patientIdParamSchema }),
  archivePatient,
);

export default router;
