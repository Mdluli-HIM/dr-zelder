import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  completeEncounter,
  createEncounter,
  getEncounterByAppointmentId,
  getEncounterById,
  listEncounters,
  lockEncounter,
  updateEncounter,
} from "./encounters.controller";
import {
  appointmentEncounterParamSchema,
  completeEncounterSchema,
  createEncounterSchema,
  encounterIdParamSchema,
  encounterListQuerySchema,
  updateEncounterSchema,
} from "./encounters.validation";

const router = Router();

const canViewClinicalRecords = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

const canManageClinicalRecords = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

const canLockClinicalRecords = authorize("SUPER_ADMIN", "PRACTICE_MANAGER");

router.get(
  "/",
  authenticate,
  canViewClinicalRecords,
  validate({ query: encounterListQuerySchema }),
  listEncounters,
);

router.get(
  "/appointment/:appointmentId",
  authenticate,
  canViewClinicalRecords,
  validate({ params: appointmentEncounterParamSchema }),
  getEncounterByAppointmentId,
);

router.get(
  "/:id",
  authenticate,
  canViewClinicalRecords,
  validate({ params: encounterIdParamSchema }),
  getEncounterById,
);

router.post(
  "/",
  authenticate,
  canManageClinicalRecords,
  validate({ body: createEncounterSchema }),
  createEncounter,
);

router.patch(
  "/:id",
  authenticate,
  canManageClinicalRecords,
  validate({ params: encounterIdParamSchema, body: updateEncounterSchema }),
  updateEncounter,
);

router.patch(
  "/:id/complete",
  authenticate,
  canManageClinicalRecords,
  validate({ params: encounterIdParamSchema, body: completeEncounterSchema }),
  completeEncounter,
);

router.patch(
  "/:id/lock",
  authenticate,
  canLockClinicalRecords,
  validate({ params: encounterIdParamSchema }),
  lockEncounter,
);

export default router;
