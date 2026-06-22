import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

const ACTIVE_APPOINTMENT_STATUSES = [
  "REQUESTED",
  "CONFIRMED",
  "CHECKED_IN",
  "IN_CONSULTATION",
];

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000);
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
    isVisiting: practitioner.isVisiting,
    isActive: practitioner.isActive,
  };
}

function formatAppointment(appointment: any) {
  return {
    id: appointment.id,

    patient: appointment.patient
      ? {
          id: appointment.patient.id,
          patientNumber: appointment.patient.patientNumber,
          status: appointment.patient.status,
          firstName: appointment.patient.firstName,
          lastName: appointment.patient.lastName,
          fullName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
          phone: appointment.patient.phone,
          email: appointment.patient.email,
          gender: appointment.patient.gender,
        }
      : undefined,

    service: appointment.service
      ? {
          id: appointment.service.id,
          name: appointment.service.name,
          slug: appointment.service.slug,
          defaultDurationMinutes: appointment.service.defaultDurationMinutes,
          feeCents: appointment.service.feeCents,
        }
      : undefined,

    practitioner: formatPractitioner(appointment.practitioner),

    startAt: appointment.startAt,
    endAt: appointment.endAt,
    status: appointment.status,

    reason: appointment.reason,
    internalNotes: appointment.internalNotes,

    createdBy: appointment.createdBy
      ? {
          id: appointment.createdBy.id,
          name: appointment.createdBy.name,
          email: appointment.createdBy.email,
        }
      : null,

    encounterId: appointment.encounter?.id ?? null,

    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt,
  };
}

function appointmentInclude() {
  return {
    patient: true,
    service: true,
    practitioner: true,
    createdBy: {
      select: {
        id: true,
        name: true,
        email: true,
      },
    },
    encounter: {
      select: {
        id: true,
        status: true,
      },
    },
  };
}

async function ensurePatientExists(patientId: string) {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
  });

  if (!patient) {
    throw new HttpError(404, "Patient not found");
  }

  if (patient.status !== "ACTIVE") {
    throw new HttpError(400, "Cannot book an appointment for an inactive patient");
  }

  return patient;
}

async function ensureServiceExists(serviceId: string) {
  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });

  if (!service) {
    throw new HttpError(404, "Service not found");
  }

  if (!service.isActive) {
    throw new HttpError(400, "Cannot book an inactive service");
  }

  return service;
}

async function ensurePractitionerExists(practitionerId?: string) {
  if (!practitionerId) return null;

  const practitioner = await prisma.practitioner.findUnique({
    where: { id: practitionerId },
  });

  if (!practitioner) {
    throw new HttpError(404, "Practitioner not found");
  }

  if (!practitioner.isActive) {
    throw new HttpError(400, "Cannot book an inactive practitioner");
  }

  return practitioner;
}

async function ensurePractitionerCanProvideService(
  serviceId: string,
  practitionerId?: string,
) {
  if (!practitionerId) return;

  const link = await prisma.servicePractitioner.findUnique({
    where: {
      serviceId_practitionerId: {
        serviceId,
        practitionerId,
      },
    },
  });

  if (!link) {
    throw new HttpError(
      400,
      "This practitioner is not assigned to this service",
    );
  }
}

async function ensureNoPractitionerConflict(
  practitionerId: string | undefined,
  startAt: Date,
  endAt: Date,
  appointmentIdToIgnore?: string,
) {
  if (!practitionerId) return;

  const conflict = await prisma.appointment.findFirst({
    where: {
      practitionerId,
      id: appointmentIdToIgnore ? { not: appointmentIdToIgnore } : undefined,
      status: {
        in: ACTIVE_APPOINTMENT_STATUSES as any,
      },
      startAt: {
        lt: endAt,
      },
      endAt: {
        gt: startAt,
      },
    },
  });

  if (conflict) {
    throw new HttpError(
      409,
      "Practitioner already has another appointment during this time",
    );
  }
}

export const listAppointments = asyncHandler(async (req, res) => {
  const {
    date,
    from,
    to,
    status,
    patientId,
    serviceId,
    practitionerId,
    page = "1",
    limit = "30",
  } = req.query as {
    date?: string;
    from?: string;
    to?: string;
    status?: string;
    patientId?: string;
    serviceId?: string;
    practitionerId?: string;
    page?: string;
    limit?: string;
  };

  const pageNumber = Number(page);
  const limitNumber = Number(limit);
  const skip = (pageNumber - 1) * limitNumber;

  const where: any = {};

  if (status) where.status = status;
  if (patientId) where.patientId = patientId;
  if (serviceId) where.serviceId = serviceId;
  if (practitionerId) where.practitionerId = practitionerId;

  if (date) {
    where.startAt = {
      gte: startOfDay(date),
      lte: endOfDay(date),
    };
  } else if (from || to) {
    where.startAt = {};
    if (from) where.startAt.gte = new Date(from);
    if (to) where.startAt.lte = new Date(to);
  }

  const [appointments, total] = await Promise.all([
    prisma.appointment.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ startAt: "asc" }],
      include: appointmentInclude(),
    }),
    prisma.appointment.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Appointments fetched successfully",
    data: {
      appointments: appointments.map((appointment: any) =>
        formatAppointment(appointment),
      ),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getTodayAppointments = asyncHandler(async (_req, res) => {
  const today = todayString();

  const appointments = await prisma.appointment.findMany({
    where: {
      startAt: {
        gte: startOfDay(today),
        lte: endOfDay(today),
      },
    },
    orderBy: [{ startAt: "asc" }],
    include: appointmentInclude(),
  });

  const summary = {
    total: appointments.length,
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

  res.status(200).json({
    success: true,
    message: "Today's appointments fetched successfully",
    data: {
      date: today,
      summary,
      appointments: appointments.map((appointment: any) =>
        formatAppointment(appointment),
      ),
    },
  });
});

export const getReceptionQueue = asyncHandler(async (_req, res) => {
  const today = todayString();

  const appointments = await prisma.appointment.findMany({
    where: {
      startAt: {
        gte: startOfDay(today),
        lte: endOfDay(today),
      },
      status: {
        in: ["CHECKED_IN", "IN_CONSULTATION"] as any,
      },
    },
    orderBy: [{ status: "asc" }, { startAt: "asc" }],
    include: appointmentInclude(),
  });

  res.status(200).json({
    success: true,
    message: "Reception queue fetched successfully",
    data: {
      date: today,
      queue: appointments.map((appointment: any) =>
        formatAppointment(appointment),
      ),
      count: appointments.length,
    },
  });
});

export const getAppointmentById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: appointmentInclude(),
  });

  if (!appointment) {
    throw new HttpError(404, "Appointment not found");
  }

  res.status(200).json({
    success: true,
    message: "Appointment fetched successfully",
    data: {
      appointment: formatAppointment(appointment),
    },
  });
});

export const createAppointment = asyncHandler(async (req, res) => {
  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  const service = await ensureServiceExists(body.serviceId);
  await ensurePractitionerExists(body.practitionerId);
  await ensurePractitionerCanProvideService(body.serviceId, body.practitionerId);

  const startAt = new Date(body.startAt);
  const durationMinutes =
    body.durationMinutes ?? service.defaultDurationMinutes ?? 30;
  const endAt = body.endAt ? new Date(body.endAt) : addMinutes(startAt, durationMinutes);

  if (endAt <= startAt) {
    throw new HttpError(400, "Appointment end time must be after start time");
  }

  await ensureNoPractitionerConflict(body.practitionerId, startAt, endAt);

  try {
    const appointment = await prisma.appointment.create({
      data: {
        patientId: body.patientId,
        serviceId: body.serviceId,
        practitionerId: body.practitionerId,

        startAt,
        endAt,
        status: body.status,

        reason: body.reason,
        internalNotes: body.internalNotes,

        createdById: req.user?.id,
      },
      include: appointmentInclude(),
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "APPOINTMENT_CREATED",
        entityType: "Appointment",
        entityId: appointment.id,
        metadata: {
          patientId: patient.id,
          patientNumber: patient.patientNumber,
          serviceId: service.id,
          serviceName: service.name,
          startAt,
          endAt,
          status: appointment.status,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Appointment created successfully",
      data: {
        appointment: formatAppointment(appointment),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2003")) {
      throw new HttpError(400, "Invalid patient, service, or practitioner");
    }

    throw error;
  }
});

export const updateAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.appointment.findUnique({
    where: { id },
    include: {
      service: true,
    },
  });

  if (!existing) {
    throw new HttpError(404, "Appointment not found");
  }

  if (existing.status === "COMPLETED") {
    throw new HttpError(400, "Completed appointments cannot be edited");
  }

  if (existing.status === "CANCELLED" || existing.status === "NO_SHOW") {
    throw new HttpError(400, "Cancelled or no-show appointments cannot be edited");
  }

  const patientId = body.patientId ?? existing.patientId;
  const serviceId = body.serviceId ?? existing.serviceId;
  const practitionerId =
    body.practitionerId === undefined
      ? existing.practitionerId ?? undefined
      : body.practitionerId;

  await ensurePatientExists(patientId);
  const service = await ensureServiceExists(serviceId);
  await ensurePractitionerExists(practitionerId);
  await ensurePractitionerCanProvideService(serviceId, practitionerId);

  const startAt = body.startAt ? new Date(body.startAt) : existing.startAt;
  const durationMinutes =
    body.durationMinutes ?? service.defaultDurationMinutes ?? 30;
  const endAt = body.endAt
    ? new Date(body.endAt)
    : body.startAt || body.durationMinutes || body.serviceId
      ? addMinutes(startAt, durationMinutes)
      : existing.endAt;

  if (endAt <= startAt) {
    throw new HttpError(400, "Appointment end time must be after start time");
  }

  await ensureNoPractitionerConflict(practitionerId, startAt, endAt, id);

  const appointment = await prisma.appointment.update({
    where: { id },
    data: {
      patientId,
      serviceId,
      practitionerId: practitionerId ?? null,
      startAt,
      endAt,
      status: body.status ?? existing.status,
      reason: body.reason,
      internalNotes: body.internalNotes,
    },
    include: appointmentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "APPOINTMENT_UPDATED",
      entityType: "Appointment",
      entityId: appointment.id,
      metadata: {
        updatedFields: Object.keys(body),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Appointment updated successfully",
    data: {
      appointment: formatAppointment(appointment),
    },
  });
});

async function changeAppointmentStatus(options: {
  appointmentId: string;
  userId?: string;
  status: string;
  action: string;
  successMessage: string;
  internalNotes?: string;
  allowedFrom?: string[];
}) {
  const existing = await prisma.appointment.findUnique({
    where: { id: options.appointmentId },
  });

  if (!existing) {
    throw new HttpError(404, "Appointment not found");
  }

  if (
    options.allowedFrom &&
    !options.allowedFrom.includes(existing.status)
  ) {
    throw new HttpError(
      400,
      `Cannot change appointment from ${existing.status} to ${options.status}`,
    );
  }

  const internalNotes = options.internalNotes
    ? existing.internalNotes
      ? `${existing.internalNotes}\n${options.internalNotes}`
      : options.internalNotes
    : existing.internalNotes;

  const appointment = await prisma.appointment.update({
    where: { id: options.appointmentId },
    data: {
      status: options.status as any,
      internalNotes,
    },
    include: appointmentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: options.userId,
      action: options.action,
      entityType: "Appointment",
      entityId: appointment.id,
      metadata: {
        previousStatus: existing.status,
        newStatus: options.status,
      },
    },
  });

  return {
    message: options.successMessage,
    appointment,
  };
}

export const checkInAppointment = asyncHandler(async (req, res) => {
  const result = await changeAppointmentStatus({
    appointmentId: req.params.id,
    userId: req.user?.id,
    status: "CHECKED_IN",
    action: "APPOINTMENT_CHECKED_IN",
    successMessage: "Patient checked in successfully",
    internalNotes: req.body.internalNotes,
    allowedFrom: ["REQUESTED", "CONFIRMED"],
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      appointment: formatAppointment(result.appointment),
    },
  });
});

export const startConsultation = asyncHandler(async (req, res) => {
  const result = await changeAppointmentStatus({
    appointmentId: req.params.id,
    userId: req.user?.id,
    status: "IN_CONSULTATION",
    action: "APPOINTMENT_STARTED_CONSULTATION",
    successMessage: "Consultation started successfully",
    internalNotes: req.body.internalNotes,
    allowedFrom: ["CHECKED_IN", "CONFIRMED"],
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      appointment: formatAppointment(result.appointment),
    },
  });
});

export const completeAppointment = asyncHandler(async (req, res) => {
  const result = await changeAppointmentStatus({
    appointmentId: req.params.id,
    userId: req.user?.id,
    status: "COMPLETED",
    action: "APPOINTMENT_COMPLETED",
    successMessage: "Appointment completed successfully",
    internalNotes: req.body.internalNotes,
    allowedFrom: ["CHECKED_IN", "IN_CONSULTATION"],
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      appointment: formatAppointment(result.appointment),
    },
  });
});

export const cancelAppointment = asyncHandler(async (req, res) => {
  const result = await changeAppointmentStatus({
    appointmentId: req.params.id,
    userId: req.user?.id,
    status: "CANCELLED",
    action: "APPOINTMENT_CANCELLED",
    successMessage: "Appointment cancelled successfully",
    internalNotes: req.body.internalNotes,
    allowedFrom: ["REQUESTED", "CONFIRMED", "CHECKED_IN"],
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      appointment: formatAppointment(result.appointment),
    },
  });
});

export const markNoShow = asyncHandler(async (req, res) => {
  const result = await changeAppointmentStatus({
    appointmentId: req.params.id,
    userId: req.user?.id,
    status: "NO_SHOW",
    action: "APPOINTMENT_MARKED_NO_SHOW",
    successMessage: "Appointment marked as no-show successfully",
    internalNotes: req.body.internalNotes,
    allowedFrom: ["REQUESTED", "CONFIRMED"],
  });

  res.status(200).json({
    success: true,
    message: result.message,
    data: {
      appointment: formatAppointment(result.appointment),
    },
  });
});
