import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalEmail = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.string().trim().email().optional(),
);

const optionalDate = z.preprocess(
  (value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    return value;
  },
  z.coerce.date().optional(),
);

export const patientIdParamSchema = z.object({
  id: z.string().min(1, "Patient id is required"),
});

export const patientListQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED", "DECEASED"]).optional(),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]).optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20).optional(),
});

export const createPatientSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required"),
  lastName: z.string().trim().min(2, "Last name is required"),

  idNumber: optionalString,
  dateOfBirth: optionalDate,
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]).default("UNKNOWN"),

  phone: optionalString,
  email: optionalEmail,
  address: optionalString,

  emergencyContactName: optionalString,
  emergencyContactPhone: optionalString,

  medicalAidName: optionalString,
  medicalAidNumber: optionalString,

  guardianName: optionalString,
  guardianPhone: optionalString,

  administrativeNotes: optionalString,
});

export const updatePatientSchema = z
  .object({
    firstName: z.string().trim().min(2).optional(),
    lastName: z.string().trim().min(2).optional(),

    status: z.enum(["ACTIVE", "ARCHIVED", "DECEASED"]).optional(),

    idNumber: optionalString,
    dateOfBirth: optionalDate,
    gender: z.enum(["MALE", "FEMALE", "OTHER", "UNKNOWN"]).optional(),

    phone: optionalString,
    email: optionalEmail,
    address: optionalString,

    emergencyContactName: optionalString,
    emergencyContactPhone: optionalString,

    medicalAidName: optionalString,
    medicalAidNumber: optionalString,

    guardianName: optionalString,
    guardianPhone: optionalString,

    administrativeNotes: optionalString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });
