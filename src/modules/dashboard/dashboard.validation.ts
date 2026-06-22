import { z } from "zod";

export const dashboardDateQuerySchema = z.object({
  date: z.string().trim().optional(),
});
