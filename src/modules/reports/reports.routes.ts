import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  getAppointmentReport,
  getFollowUpReport,
  getPaymentReport,
  getPractitionerReport,
  getServiceReport,
} from "./reports.controller";
import { reportRangeQuerySchema } from "./reports.validation";

const router = Router();

const canViewReports = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "BILLING_USER",
);

router.get(
  "/appointments",
  authenticate,
  canViewReports,
  validate({ query: reportRangeQuerySchema }),
  getAppointmentReport,
);

router.get(
  "/payments",
  authenticate,
  canViewReports,
  validate({ query: reportRangeQuerySchema }),
  getPaymentReport,
);

router.get(
  "/services",
  authenticate,
  canViewReports,
  validate({ query: reportRangeQuerySchema }),
  getServiceReport,
);

router.get(
  "/practitioners",
  authenticate,
  canViewReports,
  validate({ query: reportRangeQuerySchema }),
  getPractitionerReport,
);

router.get(
  "/follow-ups",
  authenticate,
  canViewReports,
  validate({ query: reportRangeQuerySchema }),
  getFollowUpReport,
);

export default router;
