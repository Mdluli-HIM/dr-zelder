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

function appendNotes(existingNotes: string | null, newNotes?: string) {
  if (!newNotes) return existingNotes;
  if (!existingNotes) return newNotes;

  return `${existingNotes}\n${newNotes}`;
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

function formatFollowUp(followUp: any) {
  return {
    id: followUp.id,

    patient: followUp.patient
      ? {
          id: followUp.patient.id,
          patientNumber: followUp.patient.patientNumber,
          status: followUp.patient.status,
          firstName: followUp.patient.firstName,
          lastName: followUp.patient.lastName,
          fullName: `${followUp.patient.firstName} ${followUp.patient.lastName}`,
          phone: followUp.patient.phone,
          email: followUp.patient.email,
        }
      : undefined,

    practitioner: formatPractitioner(followUp.practitioner),

    appointment: followUp.appointment
      ? {
          id: followUp.appointment.id,
          startAt: followUp.appointment.startAt,
          endAt: followUp.appointment.endAt,
          status: followUp.appointment.status,
          reason: followUp.appointment.reason,
          service: followUp.appointment.service
            ? {
                id: followUp.appointment.service.id,
                name: followUp.appointment.service.name,
                slug: followUp.appointment.service.slug,
              }
            : null,
        }
      : null,

    encounter: followUp.encounter
      ? {
          id: followUp.encounter.id,
          status: followUp.encounter.status,
          chiefComplaint: followUp.encounter.chiefComplaint,
          followUpDate: followUp.encounter.followUpDate,
        }
      : null,

    dueAt: followUp.dueAt,
    reason: followUp.reason,
    notes: followUp.notes,
    status: followUp.status,
    completedAt: followUp.completedAt,

    createdAt: followUp.createdAt,
    updatedAt: followUp.updatedAt,
  };
}

function formatNotification(notification: any) {
  return {
    id: notification.id,
    patientId: notification.patientId,
    appointmentId: notification.appointmentId,
    channel: notification.channel,
    status: notification.status,
    recipient: notification.recipient,
    subject: notification.subject,
    body: notification.body,
    scheduledAt: notification.scheduledAt,
    sentAt: notification.sentAt,
    failedAt: notification.failedAt,
    failureReason: notification.failureReason,
    createdAt: notification.createdAt,
    updatedAt: notification.updatedAt,
  };
}

function followUpInclude() {
  return {
    patient: true,
    practitioner: true,
    appointment: {
      include: {
        service: true,
      },
    },
    encounter: true,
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
    throw new HttpError(400, "Cannot create follow-up for inactive patient");
  }

  return patient;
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
    throw new HttpError(400, "Cannot assign follow-up to inactive practitioner");
  }

  return practitioner;
}

async function ensureAppointmentBelongsToPatient(
  appointmentId: string | undefined,
  patientId: string,
) {
  if (!appointmentId) return null;

  const appointment = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      practitioner: true,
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

async function ensureEncounterBelongsToPatient(
  encounterId: string | undefined,
  patientId: string,
) {
  if (!encounterId) return null;

  const encounter = await prisma.encounter.findUnique({
    where: { id: encounterId },
    include: {
      practitioner: true,
    },
  });

  if (!encounter) {
    throw new HttpError(404, "Encounter not found");
  }

  if (encounter.patientId !== patientId) {
    throw new HttpError(
      400,
      "Encounter does not belong to the selected patient",
    );
  }

  return encounter;
}

export const listFollowUps = asyncHandler(async (req, res) => {
  const {
    patientId,
    practitionerId,
    encounterId,
    appointmentId,
    status,
    dueDate,
    from,
    to,
    page = "1",
    limit = "30",
  } = req.query as {
    patientId?: string;
    practitionerId?: string;
    encounterId?: string;
    appointmentId?: string;
    status?: string;
    dueDate?: string;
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
  if (practitionerId) where.practitionerId = practitionerId;
  if (encounterId) where.encounterId = encounterId;
  if (appointmentId) where.appointmentId = appointmentId;
  if (status) where.status = status;

  if (dueDate) {
    where.dueAt = {
      gte: startOfDay(dueDate),
      lte: endOfDay(dueDate),
    };
  } else if (from || to) {
    where.dueAt = {};
    if (from) where.dueAt.gte = new Date(from);
    if (to) where.dueAt.lte = new Date(to);
  }

  const [followUps, total] = await Promise.all([
    prisma.followUp.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ dueAt: "asc" }],
      include: followUpInclude(),
    }),
    prisma.followUp.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Follow-ups fetched successfully",
    data: {
      followUps: followUps.map((followUp: any) => formatFollowUp(followUp)),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getDueFollowUps = asyncHandler(async (req, res) => {
  const { date = todayString(), practitionerId } = req.query as {
    date?: string;
    practitionerId?: string;
  };

  const where: any = {
    dueAt: {
      lte: endOfDay(date),
    },
    status: {
      in: ["OPEN", "OVERDUE"] as any,
    },
  };

  if (practitionerId) {
    where.practitionerId = practitionerId;
  }

  const followUps = await prisma.followUp.findMany({
    where,
    orderBy: [{ dueAt: "asc" }],
    include: followUpInclude(),
  });

  const summary = {
    total: followUps.length,
    open: followUps.filter((item) => item.status === "OPEN").length,
    overdue: followUps.filter((item) => item.status === "OVERDUE").length,
  };

  res.status(200).json({
    success: true,
    message: "Due follow-ups fetched successfully",
    data: {
      date,
      summary,
      followUps: followUps.map((followUp: any) => formatFollowUp(followUp)),
    },
  });
});

export const getFollowUpById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const followUp = await prisma.followUp.findUnique({
    where: { id },
    include: followUpInclude(),
  });

  if (!followUp) {
    throw new HttpError(404, "Follow-up not found");
  }

  res.status(200).json({
    success: true,
    message: "Follow-up fetched successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const createFollowUp = asyncHandler(async (req, res) => {
  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  const appointment = await ensureAppointmentBelongsToPatient(
    body.appointmentId,
    body.patientId,
  );
  const encounter = await ensureEncounterBelongsToPatient(
    body.encounterId,
    body.patientId,
  );

  let practitionerId = body.practitionerId;

  if (!practitionerId && encounter?.practitionerId) {
    practitionerId = encounter.practitionerId;
  }

  if (!practitionerId && appointment?.practitionerId) {
    practitionerId = appointment.practitionerId;
  }

  await ensurePractitionerExists(practitionerId);

  const followUp = await prisma.followUp.create({
    data: {
      patientId: body.patientId,
      practitionerId,
      encounterId: body.encounterId,
      appointmentId: body.appointmentId,
      dueAt: body.dueAt,
      reason: body.reason,
      notes: body.notes,
      status: body.status,
    },
    include: followUpInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_CREATED",
      entityType: "FollowUp",
      entityId: followUp.id,
      metadata: {
        patientId: patient.id,
        patientNumber: patient.patientNumber,
        practitionerId,
        appointmentId: body.appointmentId,
        encounterId: body.encounterId,
        dueAt: new Date(body.dueAt).toISOString(),
        reason: body.reason,
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Follow-up created successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const updateFollowUp = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.followUp.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Follow-up not found");
  }

  if (existing.status === "COMPLETED") {
    throw new HttpError(400, "Completed follow-ups cannot be edited");
  }

  if (existing.status === "CANCELLED") {
    throw new HttpError(400, "Cancelled follow-ups cannot be edited");
  }

  const patientId = existing.patientId;

  await ensureAppointmentBelongsToPatient(body.appointmentId, patientId);
  await ensureEncounterBelongsToPatient(body.encounterId, patientId);
  await ensurePractitionerExists(body.practitionerId);

  const data: any = {};

  if (body.practitionerId !== undefined) data.practitionerId = body.practitionerId;
  if (body.encounterId !== undefined) data.encounterId = body.encounterId;
  if (body.appointmentId !== undefined) data.appointmentId = body.appointmentId;
  if (body.dueAt !== undefined) data.dueAt = body.dueAt;
  if (body.reason !== undefined) data.reason = body.reason;
  if (body.notes !== undefined) data.notes = body.notes;
  if (body.status !== undefined) data.status = body.status;

  const followUp = await prisma.followUp.update({
    where: { id },
    data,
    include: followUpInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_UPDATED",
      entityType: "FollowUp",
      entityId: followUp.id,
      metadata: {
        updatedFields: Object.keys(body),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Follow-up updated successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const completeFollowUp = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.followUp.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Follow-up not found");
  }

  if (existing.status === "COMPLETED") {
    throw new HttpError(400, "Follow-up is already completed");
  }

  if (existing.status === "CANCELLED") {
    throw new HttpError(400, "Cancelled follow-ups cannot be completed");
  }

  const followUp = await prisma.followUp.update({
    where: { id },
    data: {
      status: "COMPLETED",
      completedAt: new Date(),
      notes: appendNotes(existing.notes, notes),
    },
    include: followUpInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_COMPLETED",
      entityType: "FollowUp",
      entityId: followUp.id,
      metadata: {
        patientId: followUp.patientId,
        completedAt: new Date().toISOString(),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Follow-up completed successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const cancelFollowUp = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.followUp.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Follow-up not found");
  }

  if (existing.status === "COMPLETED") {
    throw new HttpError(400, "Completed follow-ups cannot be cancelled");
  }

  if (existing.status === "CANCELLED") {
    throw new HttpError(400, "Follow-up is already cancelled");
  }

  const followUp = await prisma.followUp.update({
    where: { id },
    data: {
      status: "CANCELLED",
      notes: appendNotes(existing.notes, notes ?? "Follow-up cancelled."),
    },
    include: followUpInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_CANCELLED",
      entityType: "FollowUp",
      entityId: followUp.id,
      metadata: {
        patientId: followUp.patientId,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Follow-up cancelled successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const markFollowUpOverdue = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.followUp.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Follow-up not found");
  }

  if (existing.status === "COMPLETED") {
    throw new HttpError(400, "Completed follow-ups cannot be marked overdue");
  }

  if (existing.status === "CANCELLED") {
    throw new HttpError(400, "Cancelled follow-ups cannot be marked overdue");
  }

  const followUp = await prisma.followUp.update({
    where: { id },
    data: {
      status: "OVERDUE",
      notes: appendNotes(existing.notes, notes ?? "Follow-up marked overdue."),
    },
    include: followUpInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_MARKED_OVERDUE",
      entityType: "FollowUp",
      entityId: followUp.id,
      metadata: {
        patientId: followUp.patientId,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Follow-up marked overdue successfully",
    data: {
      followUp: formatFollowUp(followUp),
    },
  });
});

export const createFollowUpReminder = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { channel, recipient, subject, body, scheduledAt } = req.body;

  const followUp = await prisma.followUp.findUnique({
    where: { id },
    include: followUpInclude(),
  });

  if (!followUp) {
    throw new HttpError(404, "Follow-up not found");
  }

  if (followUp.status === "COMPLETED") {
    throw new HttpError(400, "Cannot create reminder for completed follow-up");
  }

  if (followUp.status === "CANCELLED") {
    throw new HttpError(400, "Cannot create reminder for cancelled follow-up");
  }

  let finalRecipient = recipient;

  if (!finalRecipient && channel === "EMAIL") {
    finalRecipient = followUp.patient.email ?? undefined;
  }

  if (!finalRecipient && ["SMS", "WHATSAPP"].includes(channel)) {
    finalRecipient = followUp.patient.phone ?? undefined;
  }

  if (!finalRecipient && channel === "SYSTEM") {
    finalRecipient = "internal-system";
  }

  if (!finalRecipient) {
    throw new HttpError(
      400,
      "No recipient available for this reminder channel",
    );
  }

  const finalSubject =
    subject ?? `Follow-up reminder for ${followUp.patient.firstName} ${followUp.patient.lastName}`;

  const finalBody =
    body ??
    `Reminder: ${followUp.reason}. Follow-up is due on ${followUp.dueAt.toISOString()}.`;

  const notification = await prisma.notification.create({
    data: {
      patientId: followUp.patientId,
      appointmentId: followUp.appointmentId,
      channel: channel as any,
      status: "PENDING",
      recipient: finalRecipient,
      subject: finalSubject,
      body: finalBody,
      scheduledAt: scheduledAt ?? new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "FOLLOW_UP_REMINDER_CREATED",
      entityType: "Notification",
      entityId: notification.id,
      metadata: {
        followUpId: followUp.id,
        patientId: followUp.patientId,
        channel,
        recipient: finalRecipient,
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Follow-up reminder created successfully",
    data: {
      notification: formatNotification(notification),
    },
  });
});
