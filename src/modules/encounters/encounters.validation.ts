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

export const encounterIdParamSchema = z.object({
  id: z.string().min(1, "Encounter id is required"),
});

export const appointmentEncounterParamSchema = z.object({
  appointmentId: z.string().min(1, "Appointment id is required"),
});

export const encounterListQuerySchema = z.object({
  patientId: z.string().trim().optional(),
  serviceId: z.string().trim().optional(),
  practitionerId: z.string().trim().optional(),
  appointmentId: z.string().trim().optional(),
  status: z.enum(["DRAFT", "COMPLETED", "LOCKED"]).optional(),
  date: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const createEncounterSchema = z
  .object({
    appointmentId: optionalString,

    patientId: optionalString,
    serviceId: optionalString,
    practitionerId: optionalString,

    chiefComplaint: optionalString,
    clinicalNotes: optionalString,
    assessment: optionalString,
    treatmentPlan: optionalString,
    privateNotes: optionalString,

    followUpDate: optionalDate,
  })
  .refine(
    (data) =>
      Boolean(data.appointmentId) ||
      Boolean(data.patientId && data.serviceId && data.practitionerId),
    {
      message:
        "Provide appointmentId or patientId, serviceId, and practitionerId",
    },
  );

export const updateEncounterSchema = z
  .object({
    chiefComplaint: optionalString,
    clinicalNotes: optionalString,
    assessment: optionalString,
    treatmentPlan: optionalString,
    privateNotes: optionalString,
    followUpDate: optionalDate,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const completeEncounterSchema = z.object({
  chiefComplaint: optionalString,
  clinicalNotes: optionalString,
  assessment: optionalString,
  treatmentPlan: optionalString,
  privateNotes: optionalString,
  followUpDate: optionalDate,
});
