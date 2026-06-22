import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";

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

function defaultFromDate() {
  const date = new Date();
  date.setDate(date.getDate() - 30);
  date.setHours(0, 0, 0, 0);
  return date;
}

function defaultToDate() {
  const date = new Date();
  date.setHours(23, 59, 59, 999);
  return date;
}

function moneyFromCents(value: number) {
  return value / 100;
}

function resolveRange(from?: string, to?: string) {
  return {
    fromDate: from ? startOfDay(from) : defaultFromDate(),
    toDate: to ? endOfDay(to) : defaultToDate(),
  };
}

function formatDateLabel(date: Date) {
  return date.toISOString().slice(0, 10);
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

export const getAppointmentReport = asyncHandler(async (req, res) => {
  const { from, to, serviceId, practitionerId, patientId } = req.query as {
    from?: string;
    to?: string;
    serviceId?: string;
    practitionerId?: string;
    patientId?: string;
  };

  const { fromDate, toDate } = resolveRange(from, to);

  const where: any = {
    startAt: {
      gte: fromDate,
      lte: toDate,
    },
  };

  if (serviceId) where.serviceId = serviceId;
  if (practitionerId) where.practitionerId = practitionerId;
  if (patientId) where.patientId = patientId;

  const appointments = await prisma.appointment.findMany({
    where,
    include: {
      patient: true,
      service: true,
      practitioner: true,
    },
    orderBy: {
      startAt: "asc",
    },
  });

  const byStatus = {
    requested: appointments.filter((item) => item.status === "REQUESTED").length,
    confirmed: appointments.filter((item) => item.status === "CONFIRMED").length,
    checkedIn: appointments.filter((item) => item.status === "CHECKED_IN").length,
    inConsultation: appointments.filter(
      (item) => item.status === "IN_CONSULTATION",
    ).length,
    completed: appointments.filter((item) => item.status === "COMPLETED").length,
    cancelled: appointments.filter((item) => item.status === "CANCELLED").length,
    noShow: appointments.filter((item) => item.status === "NO_SHOW").length,
  };

  const byDayMap = new Map<string, number>();

  for (const appointment of appointments) {
    const label = formatDateLabel(appointment.startAt);
    byDayMap.set(label, (byDayMap.get(label) ?? 0) + 1);
  }

  const byServiceMap = new Map<
    string,
    {
      serviceId: string;
      serviceName: string;
      count: number;
    }
  >();

  for (const appointment of appointments) {
    const key = appointment.serviceId;
    const existing = byServiceMap.get(key);

    if (existing) {
      existing.count += 1;
    } else {
      byServiceMap.set(key, {
        serviceId: appointment.serviceId,
        serviceName: appointment.service.name,
        count: 1,
      });
    }
  }

  const byPractitionerMap = new Map<
    string,
    {
      practitionerId: string | null;
      practitionerName: string;
      count: number;
    }
  >();

  for (const appointment of appointments) {
    const key = appointment.practitionerId ?? "unassigned";
    const existing = byPractitionerMap.get(key);
    const practitionerName = appointment.practitioner
      ? `${appointment.practitioner.title ? `${appointment.practitioner.title} ` : ""}${appointment.practitioner.firstName} ${appointment.practitioner.lastName}`
      : "Unassigned";

    if (existing) {
      existing.count += 1;
    } else {
      byPractitionerMap.set(key, {
        practitionerId: appointment.practitionerId,
        practitionerName,
        count: 1,
      });
    }
  }

  res.status(200).json({
    success: true,
    message: "Appointment report fetched successfully",
    data: {
      range: {
        from: fromDate,
        to: toDate,
      },
      summary: {
        total: appointments.length,
        ...byStatus,
      },
      byDay: Array.from(byDayMap.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      byService: Array.from(byServiceMap.values()).sort(
        (a, b) => b.count - a.count,
      ),
      byPractitioner: Array.from(byPractitionerMap.values()).sort(
        (a, b) => b.count - a.count,
      ),
      appointments: appointments.map((appointment: any) => ({
        id: appointment.id,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        status: appointment.status,
        reason: appointment.reason,
        patient: {
          id: appointment.patient.id,
          patientNumber: appointment.patient.patientNumber,
          fullName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
        },
        service: {
          id: appointment.service.id,
          name: appointment.service.name,
        },
        practitioner: formatPractitioner(appointment.practitioner),
      })),
    },
  });
});

export const getPaymentReport = asyncHandler(async (req, res) => {
  const { from, to, patientId } = req.query as {
    from?: string;
    to?: string;
    patientId?: string;
  };

  const { fromDate, toDate } = resolveRange(from, to);

  const where: any = {
    createdAt: {
      gte: fromDate,
      lte: toDate,
    },
  };

  if (patientId) where.patientId = patientId;

  const payments = await prisma.payment.findMany({
    where,
    include: {
      patient: true,
      appointment: {
        include: {
          service: true,
          practitioner: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const summary = payments.reduce(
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

  const byDayMap = new Map<
    string,
    {
      date: string;
      billedCents: number;
      paidCents: number;
      outstandingCents: number;
      count: number;
    }
  >();

  for (const payment of payments) {
    const date = formatDateLabel(payment.createdAt);
    const existing = byDayMap.get(date);

    if (existing) {
      existing.billedCents += payment.amountCents;
      existing.paidCents += payment.amountPaidCents;
      existing.outstandingCents += payment.balanceCents;
      existing.count += 1;
    } else {
      byDayMap.set(date, {
        date,
        billedCents: payment.amountCents,
        paidCents: payment.amountPaidCents,
        outstandingCents: payment.balanceCents,
        count: 1,
      });
    }
  }

  res.status(200).json({
    success: true,
    message: "Payment report fetched successfully",
    data: {
      range: {
        from: fromDate,
        to: toDate,
      },
      summary: {
        ...summary,
        totalBilled: moneyFromCents(summary.totalBilledCents),
        totalPaid: moneyFromCents(summary.totalPaidCents),
        totalOutstanding: moneyFromCents(summary.totalOutstandingCents),
        cash: moneyFromCents(summary.cashCents),
        card: moneyFromCents(summary.cardCents),
        eft: moneyFromCents(summary.eftCents),
        medicalAid: moneyFromCents(summary.medicalAidCents),
        other: moneyFromCents(summary.otherCents),
      },
      byDay: Array.from(byDayMap.values()).map((item) => ({
        ...item,
        billed: moneyFromCents(item.billedCents),
        paid: moneyFromCents(item.paidCents),
        outstanding: moneyFromCents(item.outstandingCents),
      })),
      payments: payments.map((payment: any) => ({
        id: payment.id,
        status: payment.status,
        method: payment.method,
        amountCents: payment.amountCents,
        amountPaidCents: payment.amountPaidCents,
        balanceCents: payment.balanceCents,
        amount: moneyFromCents(payment.amountCents),
        amountPaid: moneyFromCents(payment.amountPaidCents),
        balance: moneyFromCents(payment.balanceCents),
        receiptNumber: payment.receiptNumber,
        patient: {
          id: payment.patient.id,
          patientNumber: payment.patient.patientNumber,
          fullName: `${payment.patient.firstName} ${payment.patient.lastName}`,
        },
        appointment: payment.appointment
          ? {
              id: payment.appointment.id,
              service: payment.appointment.service
                ? {
                    id: payment.appointment.service.id,
                    name: payment.appointment.service.name,
                  }
                : null,
            }
          : null,
        createdAt: payment.createdAt,
      })),
    },
  });
});

export const getServiceReport = asyncHandler(async (req, res) => {
  const { from, to } = req.query as {
    from?: string;
    to?: string;
  };

  const { fromDate, toDate } = resolveRange(from, to);

  const services = await prisma.service.findMany({
    include: {
      appointments: {
        where: {
          startAt: {
            gte: fromDate,
            lte: toDate,
          },
        },
      },
      encounters: {
        where: {
          createdAt: {
            gte: fromDate,
            lte: toDate,
          },
        },
      },
      practitioners: {
        include: {
          practitioner: true,
        },
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  const report = services.map((service: any) => {
    const appointments = service.appointments;
    const encounters = service.encounters;

    return {
      id: service.id,
      name: service.name,
      slug: service.slug,
      isActive: service.isActive,
      defaultDurationMinutes: service.defaultDurationMinutes,
      feeCents: service.feeCents,
      fee: moneyFromCents(service.feeCents),
      practitionerCount: service.practitioners.length,
      appointmentCount: appointments.length,
      completedAppointmentCount: appointments.filter(
        (item: any) => item.status === "COMPLETED",
      ).length,
      cancelledAppointmentCount: appointments.filter(
        (item: any) => item.status === "CANCELLED",
      ).length,
      noShowAppointmentCount: appointments.filter(
        (item: any) => item.status === "NO_SHOW",
      ).length,
      encounterCount: encounters.length,
      practitioners: service.practitioners.map((link: any) =>
        formatPractitioner(link.practitioner),
      ),
    };
  });

  res.status(200).json({
    success: true,
    message: "Service report fetched successfully",
    data: {
      range: {
        from: fromDate,
        to: toDate,
      },
      services: report.sort(
        (a: any, b: any) => b.appointmentCount - a.appointmentCount,
      ),
    },
  });
});

export const getPractitionerReport = asyncHandler(async (req, res) => {
  const { from, to } = req.query as {
    from?: string;
    to?: string;
  };

  const { fromDate, toDate } = resolveRange(from, to);

  const practitioners = await prisma.practitioner.findMany({
    include: {
      appointments: {
        where: {
          startAt: {
            gte: fromDate,
            lte: toDate,
          },
        },
      },
      encounters: {
        where: {
          createdAt: {
            gte: fromDate,
            lte: toDate,
          },
        },
      },
      followUps: {
        where: {
          dueAt: {
            gte: fromDate,
            lte: toDate,
          },
        },
      },
      services: {
        include: {
          service: true,
        },
      },
    },
    orderBy: [{ isActive: "desc" }, { lastName: "asc" }],
  });

  const report = practitioners.map((practitioner: any) => {
    const appointments = practitioner.appointments;
    const encounters = practitioner.encounters;
    const followUps = practitioner.followUps;

    return {
      ...formatPractitioner(practitioner),
      isActive: practitioner.isActive,
      serviceCount: practitioner.services.length,
      services: practitioner.services.map((link: any) => ({
        id: link.service.id,
        name: link.service.name,
        slug: link.service.slug,
      })),
      appointmentCount: appointments.length,
      completedAppointmentCount: appointments.filter(
        (item: any) => item.status === "COMPLETED",
      ).length,
      cancelledAppointmentCount: appointments.filter(
        (item: any) => item.status === "CANCELLED",
      ).length,
      noShowAppointmentCount: appointments.filter(
        (item: any) => item.status === "NO_SHOW",
      ).length,
      encounterCount: encounters.length,
      completedEncounterCount: encounters.filter(
        (item: any) => item.status === "COMPLETED" || item.status === "LOCKED",
      ).length,
      followUpCount: followUps.length,
      openFollowUpCount: followUps.filter((item: any) => item.status === "OPEN")
        .length,
      overdueFollowUpCount: followUps.filter(
        (item: any) => item.status === "OVERDUE",
      ).length,
    };
  });

  res.status(200).json({
    success: true,
    message: "Practitioner report fetched successfully",
    data: {
      range: {
        from: fromDate,
        to: toDate,
      },
      practitioners: report.sort(
        (a: any, b: any) => b.appointmentCount - a.appointmentCount,
      ),
    },
  });
});

export const getFollowUpReport = asyncHandler(async (req, res) => {
  const { from, to, practitionerId, patientId } = req.query as {
    from?: string;
    to?: string;
    practitionerId?: string;
    patientId?: string;
  };

  const { fromDate, toDate } = resolveRange(from, to);

  const where: any = {
    dueAt: {
      gte: fromDate,
      lte: toDate,
    },
  };

  if (practitionerId) where.practitionerId = practitionerId;
  if (patientId) where.patientId = patientId;

  const followUps = await prisma.followUp.findMany({
    where,
    include: {
      patient: true,
      practitioner: true,
    },
    orderBy: {
      dueAt: "asc",
    },
  });

  const summary = {
    total: followUps.length,
    open: followUps.filter((item) => item.status === "OPEN").length,
    completed: followUps.filter((item) => item.status === "COMPLETED").length,
    cancelled: followUps.filter((item) => item.status === "CANCELLED").length,
    overdue: followUps.filter((item) => item.status === "OVERDUE").length,
  };

  const byDayMap = new Map<string, number>();

  for (const followUp of followUps) {
    const date = formatDateLabel(followUp.dueAt);
    byDayMap.set(date, (byDayMap.get(date) ?? 0) + 1);
  }

  res.status(200).json({
    success: true,
    message: "Follow-up report fetched successfully",
    data: {
      range: {
        from: fromDate,
        to: toDate,
      },
      summary,
      byDay: Array.from(byDayMap.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      followUps: followUps.map((followUp: any) => ({
        id: followUp.id,
        dueAt: followUp.dueAt,
        reason: followUp.reason,
        status: followUp.status,
        completedAt: followUp.completedAt,
        patient: {
          id: followUp.patient.id,
          patientNumber: followUp.patient.patientNumber,
          fullName: `${followUp.patient.firstName} ${followUp.patient.lastName}`,
          phone: followUp.patient.phone,
        },
        practitioner: formatPractitioner(followUp.practitioner),
      })),
    },
  });
});
