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

export const consentIdParamSchema = z.object({
  id: z.string().min(1, "Consent id is required"),
});

export const consentListQuerySchema = z.object({
  patientId: z.string().trim().optional(),
  appointmentId: z.string().trim().optional(),
  type: z
    .enum([
      "TREATMENT",
      "DATA_PROCESSING",
      "DOCUMENT_SHARING",
      "CIRCUMCISION",
      "GUARDIAN",
    ])
    .optional(),
  status: z.enum(["GIVEN", "REVOKED", "EXPIRED"]).optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const createConsentSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  appointmentId: optionalString,

  type: z.enum([
    "TREATMENT",
    "DATA_PROCESSING",
    "DOCUMENT_SHARING",
    "CIRCUMCISION",
    "GUARDIAN",
  ]),

  status: z.enum(["GIVEN", "REVOKED", "EXPIRED"]).default("GIVEN"),

  givenAt: optionalDate,
  revokedAt: optionalDate,

  guardianName: optionalString,
  notes: optionalString,
});

export const updateConsentSchema = z
  .object({
    appointmentId: optionalString,

    type: z
      .enum([
        "TREATMENT",
        "DATA_PROCESSING",
        "DOCUMENT_SHARING",
        "CIRCUMCISION",
        "GUARDIAN",
      ])
      .optional(),

    status: z.enum(["GIVEN", "REVOKED", "EXPIRED"]).optional(),

    givenAt: optionalDate,
    revokedAt: optionalDate,

    guardianName: optionalString,
    notes: optionalString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const consentActionSchema = z.object({
  notes: optionalString,
});
