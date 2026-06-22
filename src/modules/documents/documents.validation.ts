import { z } from "zod";

const optionalString = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  z.string().trim().min(1).optional(),
);

export const documentIdParamSchema = z.object({
  id: z.string().min(1, "Document id is required"),
});

export const documentListQuerySchema = z.object({
  patientId: z.string().trim().optional(),
  encounterId: z.string().trim().optional(),
  documentType: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  visibility: z
    .enum(["ADMIN_ONLY", "PRACTITIONER_ONLY", "SERVICE_TEAM", "ALL_CLINICAL"])
    .optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const createDocumentSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  encounterId: optionalString,

  fileName: z.string().trim().min(1, "File name is required"),
  fileUrl: z.string().trim().min(1, "File URL is required"),
  mimeType: optionalString,
  sizeBytes: z.coerce.number().int().min(0).optional(),
  documentType: optionalString,

  visibility: z
    .enum(["ADMIN_ONLY", "PRACTITIONER_ONLY", "SERVICE_TEAM", "ALL_CLINICAL"])
    .default("SERVICE_TEAM"),
});

export const uploadDocumentSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  encounterId: optionalString,
  documentType: optionalString,
  visibility: z
    .enum(["ADMIN_ONLY", "PRACTITIONER_ONLY", "SERVICE_TEAM", "ALL_CLINICAL"])
    .default("SERVICE_TEAM"),
});

export const updateDocumentSchema = z
  .object({
    fileName: z.string().trim().min(1).optional(),
    fileUrl: z.string().trim().min(1).optional(),
    mimeType: optionalString,
    sizeBytes: z.coerce.number().int().min(0).optional(),
    documentType: optionalString,
    visibility: z
      .enum(["ADMIN_ONLY", "PRACTITIONER_ONLY", "SERVICE_TEAM", "ALL_CLINICAL"])
      .optional(),
    status: z.enum(["ACTIVE", "ARCHIVED"]).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });
