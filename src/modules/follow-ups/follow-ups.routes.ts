import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  createFollowUpReminder,
  getDueFollowUps,
  getFollowUpById,
  listFollowUps,
  markFollowUpOverdue,
  updateFollowUp,
} from "./follow-ups.controller";
import {
  createFollowUpReminderSchema,
  createFollowUpSchema,
  dueFollowUpsQuerySchema,
  followUpActionSchema,
  followUpIdParamSchema,
  followUpListQuerySchema,
  updateFollowUpSchema,
} from "./follow-ups.validation";

const router = Router();

const canViewFollowUps = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

const canManageFollowUps = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

router.get(
  "/",
  authenticate,
  canViewFollowUps,
  validate({ query: followUpListQuerySchema }),
  listFollowUps,
);

router.get(
  "/due",
  authenticate,
  canViewFollowUps,
  validate({ query: dueFollowUpsQuerySchema }),
  getDueFollowUps,
);

router.get(
  "/:id",
  authenticate,
  canViewFollowUps,
  validate({ params: followUpIdParamSchema }),
  getFollowUpById,
);

router.post(
  "/",
  authenticate,
  canManageFollowUps,
  validate({ body: createFollowUpSchema }),
  createFollowUp,
);

router.patch(
  "/:id",
  authenticate,
  canManageFollowUps,
  validate({ params: followUpIdParamSchema, body: updateFollowUpSchema }),
  updateFollowUp,
);

router.patch(
  "/:id/complete",
  authenticate,
  canManageFollowUps,
  validate({ params: followUpIdParamSchema, body: followUpActionSchema }),
  completeFollowUp,
);

router.patch(
  "/:id/cancel",
  authenticate,
  canManageFollowUps,
  validate({ params: followUpIdParamSchema, body: followUpActionSchema }),
  cancelFollowUp,
);

router.patch(
  "/:id/overdue",
  authenticate,
  canManageFollowUps,
  validate({ params: followUpIdParamSchema, body: followUpActionSchema }),
  markFollowUpOverdue,
);

router.post(
  "/:id/reminder",
  authenticate,
  canManageFollowUps,
  validate({
    params: followUpIdParamSchema,
    body: createFollowUpReminderSchema,
  }),
  createFollowUpReminder,
);

export default router;
