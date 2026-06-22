import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalEmail = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().email().optional(),
);

export const practitionerIdParamSchema = z.object({
  id: z.string().min(1, "Practitioner id is required"),
});

export const practitionerListQuerySchema = z.object({
  search: z.string().trim().optional(),
  profession: z.string().trim().optional(),
  isActive: z.enum(["true", "false"]).optional(),
  isVisiting: z.enum(["true", "false"]).optional(),
});

export const createPractitionerSchema = z.object({
  title: optionalString,
  firstName: z.string().trim().min(2, "First name is required"),
  lastName: z.string().trim().min(2, "Last name is required"),
  email: optionalEmail,
  phone: optionalString,
  profession: z.string().trim().min(2, "Profession is required"),
  specialization: optionalString,
  practiceNumber: optionalString,
  isVisiting: z.boolean().default(false),
  isActive: z.boolean().default(true),
  workingHours: z.record(z.unknown()).optional(),
});

export const updatePractitionerSchema = z
  .object({
    title: optionalString,
    firstName: z.string().trim().min(2).optional(),
    lastName: z.string().trim().min(2).optional(),
    email: optionalEmail,
    phone: optionalString,
    profession: z.string().trim().min(2).optional(),
    specialization: optionalString,
    practiceNumber: optionalString,
    isVisiting: z.boolean().optional(),
    isActive: z.boolean().optional(),
    workingHours: z.record(z.unknown()).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });
