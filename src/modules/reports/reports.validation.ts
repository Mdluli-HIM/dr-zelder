import { z } from "zod";

export const reportRangeQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  serviceId: z.string().trim().optional(),
  practitionerId: z.string().trim().optional(),
  patientId: z.string().trim().optional(),
});
