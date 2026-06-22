import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  getDashboardOverview,
  getTodayDashboard,
} from "./dashboard.controller";
import { dashboardDateQuerySchema } from "./dashboard.validation";

const router = Router();

const canViewDashboard = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
  "BILLING_USER",
);

router.get(
  "/overview",
  authenticate,
  canViewDashboard,
  validate({ query: dashboardDateQuerySchema }),
  getDashboardOverview,
);

router.get(
  "/today",
  authenticate,
  canViewDashboard,
  validate({ query: dashboardDateQuerySchema }),
  getTodayDashboard,
);

export default router;
