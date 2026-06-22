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

export const paymentIdParamSchema = z.object({
  id: z.string().min(1, "Payment id is required"),
});

export const paymentListQuerySchema = z.object({
  patientId: z.string().trim().optional(),
  appointmentId: z.string().trim().optional(),
  status: z
    .enum(["UNPAID", "PARTIALLY_PAID", "PAID", "REFUNDED", "WRITTEN_OFF"])
    .optional(),
  method: z.enum(["CASH", "CARD", "EFT", "MEDICAL_AID", "OTHER"]).optional(),
  date: z.string().trim().optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30).optional(),
});

export const dailyPaymentReportQuerySchema = z.object({
  date: z.string().trim().optional(),
});

export const createPaymentSchema = z.object({
  patientId: z.string().min(1, "Patient is required"),
  appointmentId: optionalString,

  amountCents: z.coerce.number().int().min(0, "Amount cannot be negative"),
  amountPaidCents: z.coerce.number().int().min(0).default(0),

  status: z
    .enum(["UNPAID", "PARTIALLY_PAID", "PAID", "REFUNDED", "WRITTEN_OFF"])
    .optional(),

  method: z.enum(["CASH", "CARD", "EFT", "MEDICAL_AID", "OTHER"]).optional(),

  receiptNumber: optionalString,
  paidAt: optionalDate,
  notes: optionalString,
});

export const updatePaymentSchema = z
  .object({
    amountCents: z.coerce.number().int().min(0).optional(),
    amountPaidCents: z.coerce.number().int().min(0).optional(),

    status: z
      .enum(["UNPAID", "PARTIALLY_PAID", "PAID", "REFUNDED", "WRITTEN_OFF"])
      .optional(),

    method: z.enum(["CASH", "CARD", "EFT", "MEDICAL_AID", "OTHER"]).optional(),

    receiptNumber: optionalString,
    paidAt: optionalDate,
    notes: optionalString,
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

export const recordPaymentSchema = z.object({
  amountReceivedCents: z.coerce
    .number()
    .int()
    .min(1, "Amount received must be greater than zero"),

  method: z.enum(["CASH", "CARD", "EFT", "MEDICAL_AID", "OTHER"]),

  receiptNumber: optionalString,
  notes: optionalString,
});

export const paymentActionNotesSchema = z.object({
  notes: optionalString,
});
