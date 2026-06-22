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

export const appointmentIdParamSchema = z.object({
  id: z.string().min(1, "Appointment id is required"),
});

export const appointmentListQuerySchema = z.object({
  date: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  status: z
    .enum([
      "REQUESTED",
      "CONFIRMED",
      "CHECKED_IN",
      "IN_CONSULTATION",
      "COMPLETED",
      "CANCELLED",
      "NO_SHOW",
    ])
    .optional(),
  patientId: z.string().trim().optional(),
  serviceId: z.string().trim().optional(),
  practitionerId: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const createAppointmentSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  serviceId: z.string().min(1, "Service is required"),
  practitionerId: optionalString,

  startAt: z.coerce.date(),
  endAt: optionalDate,
  durationMinutes: z.coerce.number().int().min(5).max(240).optional(),

  status: z
    .enum([
      "REQUESTED",
      "CONFIRMED",
      "CHECKED_IN",
      "IN_CONSULTATION",
      "COMPLETED",
      "CANCELLED",
      "NO_SHOW",
    ])
    .default("CONFIRMED"),

  reason: optionalString,
  internalNotes: optionalString,
});

export const updateAppointmentSchema = z
  .object({
    patientId: z.string().min(1).optional(),
    serviceId: z.string().min(1).optional(),
    practitionerId: optionalString,

    startAt: optionalDate,
    endAt: optionalDate,
    durationMinutes: z.coerce.number().int().min(5).max(240).optional(),

    status: z
      .enum([
        "REQUESTED",
        "CONFIRMED",
        "CHECKED_IN",
        "IN_CONSULTATION",
        "COMPLETED",
        "CANCELLED",
        "NO_SHOW",
      ])
      .optional(),

    reason: optionalString,
    internalNotes: optionalString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const appointmentStatusBodySchema = z.object({
  internalNotes: optionalString,
});
