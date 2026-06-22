import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  createConsent,
  expireConsent,
  getConsentById,
  listConsents,
  revokeConsent,
  updateConsent,
} from "./consents.controller";
import {
  consentActionSchema,
  consentIdParamSchema,
  consentListQuerySchema,
  createConsentSchema,
  updateConsentSchema,
} from "./consents.validation";

const router = Router();

const canViewConsents = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

const canManageConsents = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

router.get(
  "/",
  authenticate,
  canViewConsents,
  validate({ query: consentListQuerySchema }),
  listConsents,
);

router.get(
  "/:id",
  authenticate,
  canViewConsents,
  validate({ params: consentIdParamSchema }),
  getConsentById,
);

router.post(
  "/",
  authenticate,
  canManageConsents,
  validate({ body: createConsentSchema }),
  createConsent,
);

router.patch(
  "/:id",
  authenticate,
  canManageConsents,
  validate({ params: consentIdParamSchema, body: updateConsentSchema }),
  updateConsent,
);

router.patch(
  "/:id/revoke",
  authenticate,
  canManageConsents,
  validate({ params: consentIdParamSchema, body: consentActionSchema }),
  revokeConsent,
);

router.patch(
  "/:id/expire",
  authenticate,
  canManageConsents,
  validate({ params: consentIdParamSchema, body: consentActionSchema }),
  expireConsent,
);

export default router;
