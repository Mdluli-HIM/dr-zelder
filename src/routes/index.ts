import { Router } from "express";
import appointmentRoutes from "../modules/appointments/appointments.routes";
import authRoutes from "../modules/auth/auth.routes";
import consentRoutes from "../modules/consents/consents.routes";
import dashboardRoutes from "../modules/dashboard/dashboard.routes";
import documentRoutes from "../modules/documents/documents.routes";
import encounterRoutes from "../modules/encounters/encounters.routes";
import followUpRoutes from "../modules/follow-ups/follow-ups.routes";
import healthRoutes from "../modules/health/health.routes";
import patientRoutes from "../modules/patients/patients.routes";
import paymentRoutes from "../modules/payments/payments.routes";
import practitionerRoutes from "../modules/practitioners/practitioners.routes";
import reportRoutes from "../modules/reports/reports.routes";
import serviceRoutes from "../modules/services/services.routes";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);
router.use("/services", serviceRoutes);
router.use("/practitioners", practitionerRoutes);
router.use("/patients", patientRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/encounters", encounterRoutes);
router.use("/payments", paymentRoutes);
router.use("/follow-ups", followUpRoutes);
router.use("/documents", documentRoutes);
router.use("/consents", consentRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/reports", reportRoutes);

export default router;
