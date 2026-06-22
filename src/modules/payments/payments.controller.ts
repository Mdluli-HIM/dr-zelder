import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

function startOfDay(dateValue: string) {
  const date = new Date(dateValue);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(dateValue: string) {
  const date = new Date(dateValue);
  date.setHours(23, 59, 59, 999);
  return date;
}

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function hasPrismaCode(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

function calculateBalance(amountCents: number, amountPaidCents: number) {
  return Math.max(amountCents - amountPaidCents, 0);
}

function calculateStatus(
  amountCents: number,
  amountPaidCents: number,
  explicitStatus?: string,
) {
  if (explicitStatus === "REFUNDED" || explicitStatus === "WRITTEN_OFF") {
    return explicitStatus;
  }

  if (explicitStatus) {
    return explicitStatus;
  }

  if (amountPaidCents <= 0) {
    return "UNPAID";
  }

  if (amountPaidCents < amountCents) {
    return "PARTIALLY_PAID";
  }

  return "PAID";
}

function appendNotes(existingNotes: string | null, newNotes?: string) {
  if (!newNotes) return existingNotes;

  if (!existingNotes) return newNotes;

  return `${existingNotes}\n${newNotes}`;
}

async function generateReceiptNumber() {
  const year = new Date().getFullYear();

  const count = await prisma.payment.count({
    where: {
      receiptNumber: {
        startsWith: `DZ-R-${year}-`,
      },
    },
  });

  return `DZ-R-${year}-${String(count + 1).padStart(5, "0")}`;
}

function paymentInclude() {
  return {
    patient: true,
    appointment: {
      include: {
        service: true,
        practitioner: true,
      },
    },
  };
}

function formatPractitioner(practitioner: any) {
  if (!practitioner) return null;

  return {
    id: practitioner.id,
    title: practitioner.title,
    firstName: practitioner.firstName,
    lastName: practitioner.lastName,
    fullName: `${practitioner.title ? `${practitioner.title} ` : ""}${practitioner.firstName} ${practitioner.lastName}`,
    profession: practitioner.profession,
    specialization: practitioner.specialization,
  };
}

function formatPayment(payment: any) {
  return {
    id: payment.id,

    patient: payment.patient
      ? {
          id: payment.patient.id,
          patientNumber: payment.patient.patientNumber,
          status: payment.patient.status,
          firstName: payment.patient.firstName,
          lastName: payment.patient.lastName,
          fullName: `${payment.patient.firstName} ${payment.patient.lastName}`,
          phone: payment.patient.phone,
          email: payment.patient.email,
        }
      : undefined,

    appointment: payment.appointment
      ? {
          id: payment.appointment.id,
          startAt: payment.appointment.startAt,
          endAt: payment.appointment.endAt,
          status: payment.appointment.status,
          reason: payment.appointment.reason,
          service: payment.appointment.service
            ? {
                id: payment.appointment.service.id,
                name: payment.appointment.service.name,
                slug: payment.appointment.service.slug,
              }
            : null,
          practitioner: formatPractitioner(payment.appointment.practitioner),
        }
      : null,

    amountCents: payment.amountCents,
    amountPaidCents: payment.amountPaidCents,
    balanceCents: payment.balanceCents,

    amount: payment.amountCents / 100,
    amountPaid: payment.amountPaidCents / 100,
    balance: payment.balanceCents / 100,

    status: payment.status,
    method: payment.method,
    receiptNumber: payment.receiptNumber,
    paidAt: payment.paidAt,
    notes: payment.notes,

    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

async function ensurePatientExists(patientId: string) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
  });

  if (!patient) {
    throw new HttpError(404, "Patient not found");
  }

  return patient;
}

async function ensureAppointmentBelongsToPatient(
  appointmentId: string | undefined,
  patientId: string,
) {
  if (!appointmentId) return null;

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      service: true,
    },
  });

  if (!appointment) {
    throw new HttpError(404, "Appointment not found");
  }

  if (appointment.patientId !== patientId) {
    throw new HttpError(
      400,
      "Appointment does not belong to the selected patient",
    );
  }

  return appointment;
}

export const listPayments = asyncHandler(async (req, res) => {
  const {
    patientId,
    appointmentId,
    status,
    method,
    date,
    from,
    to,
    page = "1",
    limit = "30",
  } = req.query as {
    patientId?: string;
    appointmentId?: string;
    status?: string;
    method?: string;
    date?: string;
    from?: string;
    to?: string;
    page?: string;
    limit?: string;
  };

  const pageNumber = Number(page);
  const limitNumber = Number(limit);
  const skip = (pageNumber - 1) * limitNumber;

  const where: any = {};

  if (patientId) where.patientId = patientId;
  if (appointmentId) where.appointmentId = appointmentId;
  if (status) where.status = status;
  if (method) where.method = method;

  if (date) {
    where.createdAt = {
      gte: startOfDay(date),
      lte: endOfDay(date),
    };
  } else if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ createdAt: "desc" }],
      include: paymentInclude(),
    }),
    prisma.payment.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Payments fetched successfully",
    data: {
      payments: payments.map((payment: any) => formatPayment(payment)),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getPaymentById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const payment = await prisma.payment.findUnique({
    where: { id },
    include: paymentInclude(),
  });

  if (!payment) {
    throw new HttpError(404, "Payment not found");
  }

  res.status(200).json({
    success: true,
    message: "Payment fetched successfully",
    data: {
      payment: formatPayment(payment),
    },
  });
});

export const createPayment = asyncHandler(async (req, res) => {
  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  const appointment = await ensureAppointmentBelongsToPatient(
    body.appointmentId,
    body.patientId,
  );

  if (body.amountPaidCents > body.amountCents) {
    throw new HttpError(400, "Amount paid cannot be greater than amount due");
  }

  const balanceCents = calculateBalance(body.amountCents, body.amountPaidCents);
  const status = calculateStatus(
    body.amountCents,
    body.amountPaidCents,
    body.status,
  );

  const shouldHaveReceipt = body.amountPaidCents > 0;
  const receiptNumber =
    body.receiptNumber ??
    (shouldHaveReceipt ? await generateReceiptNumber() : undefined);

  const paidAt =
    body.paidAt ??
    (body.amountPaidCents > 0 ? new Date() : undefined);

  try {
    const payment = await prisma.payment.create({
      data: {
        patientId: body.patientId,
        appointmentId: body.appointmentId,

        amountCents: body.amountCents,
        amountPaidCents: body.amountPaidCents,
        balanceCents,

        status: status as any,
        method: body.method,
        receiptNumber,
        paidAt,
        notes: body.notes,
      },
      include: paymentInclude(),
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "PAYMENT_CREATED",
        entityType: "Payment",
        entityId: payment.id,
        metadata: {
          patientId: patient.id,
          patientNumber: patient.patientNumber,
          appointmentId: appointment?.id,
          amountCents: payment.amountCents,
          amountPaidCents: payment.amountPaidCents,
          balanceCents: payment.balanceCents,
          status: payment.status,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Payment created successfully",
      data: {
        payment: formatPayment(payment),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2003")) {
      throw new HttpError(400, "Invalid patient or appointment");
    }

    throw error;
  }
});

export const updatePayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.payment.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Payment not found");
  }

  if (existing.status === "REFUNDED") {
    throw new HttpError(400, "Refunded payments cannot be edited");
  }

  if (existing.status === "WRITTEN_OFF") {
    throw new HttpError(400, "Written-off payments cannot be edited");
  }

  const amountCents =
    body.amountCents !== undefined ? body.amountCents : existing.amountCents;

  const amountPaidCents =
    body.amountPaidCents !== undefined
      ? body.amountPaidCents
      : existing.amountPaidCents;

  if (amountPaidCents > amountCents) {
    throw new HttpError(400, "Amount paid cannot be greater than amount due");
  }

  const balanceCents = calculateBalance(amountCents, amountPaidCents);
  const status = calculateStatus(amountCents, amountPaidCents, body.status);

  const needsReceipt =
    amountPaidCents > 0 && !body.receiptNumber && !existing.receiptNumber;

  const payment = await prisma.payment.update({
    where: { id },
    data: {
      amountCents,
      amountPaidCents,
      balanceCents,

      status: status as any,
      method: body.method ?? existing.method,
      receiptNumber: body.receiptNumber ?? existing.receiptNumber ?? (needsReceipt ? await generateReceiptNumber() : undefined),
      paidAt: body.paidAt ?? existing.paidAt ?? (amountPaidCents > 0 ? new Date() : undefined),
      notes: body.notes ?? existing.notes,
    },
    include: paymentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PAYMENT_UPDATED",
      entityType: "Payment",
      entityId: payment.id,
      metadata: {
        updatedFields: Object.keys(body),
        amountCents: payment.amountCents,
        amountPaidCents: payment.amountPaidCents,
        balanceCents: payment.balanceCents,
        status: payment.status,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Payment updated successfully",
    data: {
      payment: formatPayment(payment),
    },
  });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { amountReceivedCents, method, receiptNumber, notes } = req.body;

  const existing = await prisma.payment.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Payment not found");
  }

  if (existing.status === "REFUNDED") {
    throw new HttpError(400, "Cannot record payment on a refunded payment");
  }

  if (existing.status === "WRITTEN_OFF") {
    throw new HttpError(400, "Cannot record payment on a written-off payment");
  }

  const newAmountPaidCents = existing.amountPaidCents + amountReceivedCents;

  if (newAmountPaidCents > existing.amountCents) {
    throw new HttpError(400, "Payment would exceed amount due");
  }

  const balanceCents = calculateBalance(
    existing.amountCents,
    newAmountPaidCents,
  );

  const status = calculateStatus(existing.amountCents, newAmountPaidCents);

  const finalReceiptNumber =
    existing.receiptNumber ?? receiptNumber ?? (await generateReceiptNumber());

  const payment = await prisma.payment.update({
    where: { id },
    data: {
      amountPaidCents: newAmountPaidCents,
      balanceCents,
      status: status as any,
      method,
      receiptNumber: finalReceiptNumber,
      paidAt: existing.paidAt ?? new Date(),
      notes: appendNotes(existing.notes, notes),
    },
    include: paymentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PAYMENT_RECORDED",
      entityType: "Payment",
      entityId: payment.id,
      metadata: {
        amountReceivedCents,
        previousAmountPaidCents: existing.amountPaidCents,
        newAmountPaidCents,
        balanceCents,
        status,
        method,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Payment recorded successfully",
    data: {
      payment: formatPayment(payment),
    },
  });
});

export const refundPayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.payment.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Payment not found");
  }

  if (existing.status === "REFUNDED") {
    throw new HttpError(400, "Payment is already refunded");
  }

  const payment = await prisma.payment.update({
    where: { id },
    data: {
      amountPaidCents: 0,
      balanceCents: existing.amountCents,
      status: "REFUNDED",
      paidAt: null,
      notes: appendNotes(existing.notes, notes ?? "Payment refunded."),
    },
    include: paymentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PAYMENT_REFUNDED",
      entityType: "Payment",
      entityId: payment.id,
      metadata: {
        previousAmountPaidCents: existing.amountPaidCents,
        amountCents: existing.amountCents,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Payment refunded successfully",
    data: {
      payment: formatPayment(payment),
    },
  });
});

export const writeOffPayment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.payment.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Payment not found");
  }

  if (existing.status === "WRITTEN_OFF") {
    throw new HttpError(400, "Payment is already written off");
  }

  const payment = await prisma.payment.update({
    where: { id },
    data: {
      balanceCents: 0,
      status: "WRITTEN_OFF",
      notes: appendNotes(existing.notes, notes ?? "Payment written off."),
    },
    include: paymentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PAYMENT_WRITTEN_OFF",
      entityType: "Payment",
      entityId: payment.id,
      metadata: {
        amountCents: existing.amountCents,
        amountPaidCents: existing.amountPaidCents,
        previousBalanceCents: existing.balanceCents,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Payment written off successfully",
    data: {
      payment: formatPayment(payment),
    },
  });
});

export const getDailyPaymentReport = asyncHandler(async (req, res) => {
  const { date = todayString() } = req.query as {
    date?: string;
  };

  const dayStart = startOfDay(date);
  const dayEnd = endOfDay(date);

  const payments = await prisma.payment.findMany({
    where: {
      createdAt: {
        gte: dayStart,
        lte: dayEnd,
      },
    },
    include: paymentInclude(),
    orderBy: [{ createdAt: "desc" }],
  });

  const summary = payments.reduce(
    (acc, payment) => {
      acc.totalPayments += 1;
      acc.totalBilledCents += payment.amountCents;
      acc.totalPaidCents += payment.amountPaidCents;
      acc.totalOutstandingCents += payment.balanceCents;

      if (payment.status === "UNPAID") acc.unpaidCount += 1;
      if (payment.status === "PARTIALLY_PAID") acc.partiallyPaidCount += 1;
      if (payment.status === "PAID") acc.paidCount += 1;
      if (payment.status === "REFUNDED") acc.refundedCount += 1;
      if (payment.status === "WRITTEN_OFF") acc.writtenOffCount += 1;

      if (payment.method === "CASH") acc.cashCents += payment.amountPaidCents;
      if (payment.method === "CARD") acc.cardCents += payment.amountPaidCents;
      if (payment.method === "EFT") acc.eftCents += payment.amountPaidCents;
      if (payment.method === "MEDICAL_AID") {
        acc.medicalAidCents += payment.amountPaidCents;
      }
      if (payment.method === "OTHER") acc.otherCents += payment.amountPaidCents;

      return acc;
    },
    {
      totalPayments: 0,
      paidCount: 0,
      unpaidCount: 0,
      partiallyPaidCount: 0,
      refundedCount: 0,
      writtenOffCount: 0,

      totalBilledCents: 0,
      totalPaidCents: 0,
      totalOutstandingCents: 0,

      cashCents: 0,
      cardCents: 0,
      eftCents: 0,
      medicalAidCents: 0,
      otherCents: 0,
    },
  );

  res.status(200).json({
    success: true,
    message: "Daily payment report fetched successfully",
    data: {
      date,
      summary: {
        ...summary,
        totalBilled: summary.totalBilledCents / 100,
        totalPaid: summary.totalPaidCents / 100,
        totalOutstanding: summary.totalOutstandingCents / 100,
        cash: summary.cashCents / 100,
        card: summary.cardCents / 100,
        eft: summary.eftCents / 100,
        medicalAid: summary.medicalAidCents / 100,
        other: summary.otherCents / 100,
      },
      payments: payments.map((payment: any) => formatPayment(payment)),
    },
  });
});
