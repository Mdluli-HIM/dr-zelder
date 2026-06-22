import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  createPayment,
  getDailyPaymentReport,
  getPaymentById,
  listPayments,
  recordPayment,
  refundPayment,
  updatePayment,
  writeOffPayment,
} from "./payments.controller";
import {
  createPaymentSchema,
  dailyPaymentReportQuerySchema,
  paymentActionNotesSchema,
  paymentIdParamSchema,
  paymentListQuerySchema,
  recordPaymentSchema,
  updatePaymentSchema,
} from "./payments.validation";

const router = Router();

const canViewPayments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "BILLING_USER",
);

const canManagePayments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "BILLING_USER",
);

const canRunBillingReports = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "BILLING_USER",
);

router.get(
  "/",
  authenticate,
  canViewPayments,
  validate({ query: paymentListQuerySchema }),
  listPayments,
);

router.get(
  "/reports/daily",
  authenticate,
  canRunBillingReports,
  validate({ query: dailyPaymentReportQuerySchema }),
  getDailyPaymentReport,
);

router.get(
  "/:id",
  authenticate,
  canViewPayments,
  validate({ params: paymentIdParamSchema }),
  getPaymentById,
);

router.post(
  "/",
  authenticate,
  canManagePayments,
  validate({ body: createPaymentSchema }),
  createPayment,
);

router.patch(
  "/:id",
  authenticate,
  canManagePayments,
  validate({ params: paymentIdParamSchema, body: updatePaymentSchema }),
  updatePayment,
);

router.patch(
  "/:id/record-payment",
  authenticate,
  canManagePayments,
  validate({ params: paymentIdParamSchema, body: recordPaymentSchema }),
  recordPayment,
);

router.patch(
  "/:id/refund",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER", "BILLING_USER"),
  validate({ params: paymentIdParamSchema, body: paymentActionNotesSchema }),
  refundPayment,
);

router.patch(
  "/:id/write-off",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER", "BILLING_USER"),
  validate({ params: paymentIdParamSchema, body: paymentActionNotesSchema }),
  writeOffPayment,
);

export default router;
