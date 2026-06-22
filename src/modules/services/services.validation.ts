import { z } from "zod";

const slugSchema = z
  .string()
  .trim()
  .min(2)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must use lowercase letters, numbers, and hyphens only",
  );

export const serviceIdParamSchema = z.object({
  id: z.string().min(1, "Service id is required"),
});

export const servicePractitionerParamSchema = z.object({
  serviceId: z.string().min(1, "Service id is required"),
  practitionerId: z.string().min(1, "Practitioner id is required"),
});

export const serviceListQuerySchema = z.object({
  search: z.string().trim().optional(),
  isActive: z.enum(["true", "false"]).optional(),
});

export const createServiceSchema = z.object({
  name: z.string().trim().min(2, "Service name is required"),
  slug: slugSchema.optional(),
  description: z.string().trim().optional(),
  defaultDurationMinutes: z.coerce.number().int().min(5).max(240).default(30),
  feeCents: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  allowsWalkIns: z.boolean().default(true),
  requiresConsent: z.boolean().default(false),
});

export const updateServiceSchema = z
  .object({
    name: z.string().trim().min(2).optional(),
    slug: slugSchema.optional(),
    description: z.string().trim().nullable().optional(),
    defaultDurationMinutes: z.coerce.number().int().min(5).max(240).optional(),
    feeCents: z.coerce.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    allowsWalkIns: z.boolean().optional(),
    requiresConsent: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });
