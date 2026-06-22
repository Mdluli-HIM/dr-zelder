import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  cancelAppointment,
  checkInAppointment,
  completeAppointment,
  createAppointment,
  getAppointmentById,
  getReceptionQueue,
  getTodayAppointments,
  listAppointments,
  markNoShow,
  startConsultation,
  updateAppointment,
} from "./appointments.controller";
import {
  appointmentIdParamSchema,
  appointmentListQuerySchema,
  appointmentStatusBodySchema,
  createAppointmentSchema,
  updateAppointmentSchema,
} from "./appointments.validation";

const router = Router();

const canViewAppointments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
  "BILLING_USER",
);

const canManageAppointments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
);

const canRunConsultationFlow = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

router.get(
  "/",
  authenticate,
  canViewAppointments,
  validate({ query: appointmentListQuerySchema }),
  listAppointments,
);

router.get(
  "/today",
  authenticate,
  canViewAppointments,
  getTodayAppointments,
);

router.get(
  "/queue",
  authenticate,
  canViewAppointments,
  getReceptionQueue,
);

router.get(
  "/:id",
  authenticate,
  canViewAppointments,
  validate({ params: appointmentIdParamSchema }),
  getAppointmentById,
);

router.post(
  "/",
  authenticate,
  canManageAppointments,
  validate({ body: createAppointmentSchema }),
  createAppointment,
);

router.patch(
  "/:id",
  authenticate,
  canManageAppointments,
  validate({ params: appointmentIdParamSchema, body: updateAppointmentSchema }),
  updateAppointment,
);

router.patch(
  "/:id/check-in",
  authenticate,
  canManageAppointments,
  validate({
    params: appointmentIdParamSchema,
    body: appointmentStatusBodySchema,
  }),
  checkInAppointment,
);

router.patch(
  "/:id/start-consultation",
  authenticate,
  canRunConsultationFlow,
  validate({
    params: appointmentIdParamSchema,
    body: appointmentStatusBodySchema,
  }),
  startConsultation,
);

router.patch(
  "/:id/complete",
  authenticate,
  canRunConsultationFlow,
  validate({
    params: appointmentIdParamSchema,
    body: appointmentStatusBodySchema,
  }),
  completeAppointment,
);

router.patch(
  "/:id/cancel",
  authenticate,
  canManageAppointments,
  validate({
    params: appointmentIdParamSchema,
    body: appointmentStatusBodySchema,
  }),
  cancelAppointment,
);

router.patch(
  "/:id/no-show",
  authenticate,
  canManageAppointments,
  validate({
    params: appointmentIdParamSchema,
    body: appointmentStatusBodySchema,
  }),
  markNoShow,
);

export default router;
