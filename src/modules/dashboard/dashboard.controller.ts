import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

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

function moneyFromCents(value: number) {
  return value / 100;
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

function formatAppointment(appointment: any) {
  return {
    id: appointment.id,
    startAt: appointment.startAt,
    endAt: appointment.endAt,
    status: appointment.status,
    reason: appointment.reason,
    patient: {
      id: appointment.patient.id,
      patientNumber: appointment.patient.patientNumber,
      firstName: appointment.patient.firstName,
      lastName: appointment.patient.lastName,
      fullName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
      phone: appointment.patient.phone,
    },
    service: {
      id: appointment.service.id,
      name: appointment.service.name,
      slug: appointment.service.slug,
    },
    practitioner: formatPractitioner(appointment.practitioner),
  };
}

function formatFollowUp(followUp: any) {
  return {
    id: followUp.id,
    dueAt: followUp.dueAt,
    reason: followUp.reason,
    status: followUp.status,
    patient: {
      id: followUp.patient.id,
      patientNumber: followUp.patient.patientNumber,
      firstName: followUp.patient.firstName,
      lastName: followUp.patient.lastName,
      fullName: `${followUp.patient.firstName} ${followUp.patient.lastName}`,
      phone: followUp.patient.phone,
    },
    practitioner: formatPractitioner(followUp.practitioner),
  };
}

function formatPayment(payment: any) {
  return {
    id: payment.id,
    amountCents: payment.amountCents,
    amountPaidCents: payment.amountPaidCents,
    balanceCents: payment.balanceCents,
    amount: moneyFromCents(payment.amountCents),
    amountPaid: moneyFromCents(payment.amountPaidCents),
    balance: moneyFromCents(payment.balanceCents),
    status: payment.status,
    method: payment.method,
    receiptNumber: payment.receiptNumber,
    patient: {
      id: payment.patient.id,
      patientNumber: payment.patient.patientNumber,
      firstName: payment.patient.firstName,
      lastName: payment.patient.lastName,
      fullName: `${payment.patient.firstName} ${payment.patient.lastName}`,
      phone: payment.patient.phone,
    },
    createdAt: payment.createdAt,
  };
}

function formatAuditLog(log: any) {
  return {
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    metadata: log.metadata,
    user: log.user
      ? {
          id: log.user.id,
          name: log.user.name,
          email: log.user.email,
          role: log.user.role,
        }
      : null,
    createdAt: log.createdAt,
  };
}

export const getDashboardOverview = asyncHandler(async (req, res) => {
  const { date = todayString() } = req.query as {
    date?: string;
  };

  const dayStart = startOfDay(date);
  const dayEnd = endOfDay(date);

  const [
    totalActivePatients,
    totalArchivedPatients,
    totalPractitioners,
    totalActivePractitioners,
    totalServices,
    totalActiveServices,
    appointmentsToday,
    paymentsToday,
    outstandingPayments,
    dueFollowUps,
    recentActivity,
  ] = await Promise.all([
    prisma.patient.count({
      where: {
        status: "ACTIVE",
      },
    }),
    prisma.patient.count({
      where: {
        status: "ARCHIVED",
      },
    }),
    prisma.practitioner.count(),
    prisma.practitioner.count({
      where: {
        isActive: true,
      },
    }),
    prisma.service.count(),
    prisma.service.count({
      where: {
        isActive: true,
      },
    }),
    prisma.appointment.findMany({
      where: {
        startAt: {
          gte: dayStart,
          lte: dayEnd,
        },
      },
      include: {
        patient: true,
        service: true,
        practitioner: true,
      },
      orderBy: {
        startAt: "asc",
      },
    }),
    prisma.payment.findMany({
      where: {
        createdAt: {
          gte: dayStart,
          lte: dayEnd,
        },
      },
      include: {
        patient: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.payment.findMany({
      where: {
        status: {
          in: ["UNPAID", "PARTIALLY_PAID"] as any,
        },
      },
      include: {
        patient: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 10,
    }),
    prisma.followUp.findMany({
      where: {
        dueAt: {
          lte: dayEnd,
        },
        status: {
          in: ["OPEN", "OVERDUE"] as any,
        },
      },
      include: {
        patient: true,
        practitioner: true,
      },
      orderBy: {
        dueAt: "asc",
      },
      take: 10,
    }),
    prisma.auditLog.findMany({
      take: 12,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
  ]);

  const appointmentSummary = {
    total: appointmentsToday.length,
    requested: appointmentsToday.filter((item) => item.status === "REQUESTED").length,
    confirmed: appointmentsToday.filter((item) => item.status === "CONFIRMED").length,
    checkedIn: appointmentsToday.filter((item) => item.status === "CHECKED_IN").length,
    inConsultation: appointmentsToday.filter(
      (item) => item.status === "IN_CONSULTATION",
    ).length,
    completed: appointmentsToday.filter((item) => item.status === "COMPLETED").length,
    cancelled: appointmentsToday.filter((item) => item.status === "CANCELLED").length,
    noShow: appointmentsToday.filter((item) => item.status === "NO_SHOW").length,
  };

  const paymentSummary = paymentsToday.reduce(
    (acc, payment) => {
      acc.totalPayments += 1;
      acc.totalBilledCents += payment.amountCents;
      acc.totalPaidCents += payment.amountPaidCents;
      acc.totalOutstandingCents += payment.balanceCents;

      if (payment.status === "PAID") acc.paidCount += 1;
      if (payment.status === "UNPAID") acc.unpaidCount += 1;
      if (payment.status === "PARTIALLY_PAID") acc.partiallyPaidCount += 1;
      if (payment.status === "REFUNDED") acc.refundedCount += 1;
      if (payment.status === "WRITTEN_OFF") acc.writtenOffCount += 1;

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
    },
  );

  const outstandingSummary = outstandingPayments.reduce(
    (acc, payment) => {
      acc.count += 1;
      acc.balanceCents += payment.balanceCents;
      return acc;
    },
    {
      count: 0,
      balanceCents: 0,
    },
  );

  const followUpSummary = {
    dueCount: dueFollowUps.length,
    openCount: dueFollowUps.filter((item) => item.status === "OPEN").length,
    overdueCount: dueFollowUps.filter((item) => item.status === "OVERDUE").length,
  };

  res.status(200).json({
    success: true,
    message: "Dashboard overview fetched successfully",
    data: {
      date,
      patients: {
        active: totalActivePatients,
        archived: totalArchivedPatients,
      },
      practitioners: {
        total: totalPractitioners,
        active: totalActivePractitioners,
      },
      services: {
        total: totalServices,
        active: totalActiveServices,
      },
      appointments: appointmentSummary,
      payments: {
        ...paymentSummary,
        totalBilled: moneyFromCents(paymentSummary.totalBilledCents),
        totalPaid: moneyFromCents(paymentSummary.totalPaidCents),
        totalOutstanding: moneyFromCents(paymentSummary.totalOutstandingCents),
      },
      outstanding: {
        ...outstandingSummary,
        balance: moneyFromCents(outstandingSummary.balanceCents),
        payments: outstandingPayments.map((payment: any) =>
          formatPayment(payment),
        ),
      },
      followUps: {
        ...followUpSummary,
        due: dueFollowUps.map((followUp: any) => formatFollowUp(followUp)),
      },
      recentActivity: recentActivity.map((log: any) => formatAuditLog(log)),
    },
  });
});

export const getTodayDashboard = asyncHandler(async (req, res) => {
  const { date = todayString() } = req.query as {
    date?: string;
  };

  const dayStart = startOfDay(date);
  const dayEnd = endOfDay(date);

  const [appointments, queue, dueFollowUps, unpaidPayments] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        startAt: {
          gte: dayStart,
          lte: dayEnd,
        },
      },
      include: {
        patient: true,
        service: true,
        practitioner: true,
      },
      orderBy: {
        startAt: "asc",
      },
    }),
    prisma.appointment.findMany({
      where: {
        startAt: {
          gte: dayStart,
          lte: dayEnd,
        },
        status: {
          in: ["CHECKED_IN", "IN_CONSULTATION"] as any,
        },
      },
      include: {
        patient: true,
        service: true,
        practitioner: true,
      },
      orderBy: {
        startAt: "asc",
      },
    }),
    prisma.followUp.findMany({
      where: {
        dueAt: {
          lte: dayEnd,
        },
        status: {
          in: ["OPEN", "OVERDUE"] as any,
        },
      },
      include: {
        patient: true,
        practitioner: true,
      },
      orderBy: {
        dueAt: "asc",
      },
    }),
    prisma.payment.findMany({
      where: {
        status: {
          in: ["UNPAID", "PARTIALLY_PAID"] as any,
        },
      },
      include: {
        patient: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 20,
    }),
  ]);

  res.status(200).json({
    success: true,
    message: "Today's dashboard fetched successfully",
    data: {
      date,
      appointments: appointments.map((appointment: any) =>
        formatAppointment(appointment),
      ),
      queue: queue.map((appointment: any) => formatAppointment(appointment)),
      dueFollowUps: dueFollowUps.map((followUp: any) =>
        formatFollowUp(followUp),
      ),
      unpaidPayments: unpaidPayments.map((payment: any) =>
        formatPayment(payment),
      ),
    },
  });
});
