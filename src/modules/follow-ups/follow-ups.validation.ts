import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalDate = z.preprocess(
  (value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    return value;
  },
  z.coerce.date().optional(),
);

export const followUpIdParamSchema = z.object({
  id: z.string().min(1, "Follow-up id is required"),
});

export const followUpListQuerySchema = z.object({
  patientId: z.string().trim().optional(),
  practitionerId: z.string().trim().optional(),
  encounterId: z.string().trim().optional(),
  appointmentId: z.string().trim().optional(),

  status: z.enum(["OPEN", "COMPLETED", "CANCELLED", "OVERDUE"]).optional(),

  dueDate: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),

  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const dueFollowUpsQuerySchema = z.object({
  date: z.string().trim().optional(),
  practitionerId: z.string().trim().optional(),
});

export const createFollowUpSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),

  practitionerId: optionalString,
  encounterId: optionalString,
  appointmentId: optionalString,

  dueAt: z.coerce.date(),

  reason: z.string().trim().min(2, "Follow-up reason is required"),
  notes: optionalString,

  status: z.enum(["OPEN", "COMPLETED", "CANCELLED", "OVERDUE"]).default("OPEN"),
});

export const updateFollowUpSchema = z
  .object({
    practitionerId: optionalString,
    encounterId: optionalString,
    appointmentId: optionalString,

    dueAt: optionalDate,

    reason: z.string().trim().min(2).optional(),
    notes: optionalString,

    status: z.enum(["OPEN", "COMPLETED", "CANCELLED", "OVERDUE"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const followUpActionSchema = z.object({
  notes: optionalString,
});

export const createFollowUpReminderSchema = z.object({
  channel: z.enum(["SMS", "EMAIL", "WHATSAPP", "SYSTEM"]).default("SYSTEM"),

  recipient: optionalString,
  subject: optionalString,
  body: optionalString,

  scheduledAt: optionalDate,
});
