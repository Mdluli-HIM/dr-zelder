import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

function appendNotes(existingNotes: string | null, newNotes?: string) {
  if (!newNotes) return existingNotes;
  if (!existingNotes) return newNotes;

  return `${existingNotes}\n${newNotes}`;
}

function formatConsent(consent: any) {
  return {
    id: consent.id,

    patient: consent.patient
      ? {
          id: consent.patient.id,
          patientNumber: consent.patient.patientNumber,
          firstName: consent.patient.firstName,
          lastName: consent.patient.lastName,
          fullName: `${consent.patient.firstName} ${consent.patient.lastName}`,
          phone: consent.patient.phone,
          email: consent.patient.email,
        }
      : undefined,

    appointment: consent.appointment
      ? {
          id: consent.appointment.id,
          startAt: consent.appointment.startAt,
          endAt: consent.appointment.endAt,
          status: consent.appointment.status,
          reason: consent.appointment.reason,
        }
      : null,

    type: consent.type,
    status: consent.status,

    givenAt: consent.givenAt,
    revokedAt: consent.revokedAt,

    guardianName: consent.guardianName,
    notes: consent.notes,

    createdAt: consent.createdAt,
    updatedAt: consent.updatedAt,
  };
}

function consentInclude() {
  return {
    patient: true,
    appointment: true,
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

export const listConsents = asyncHandler(async (req, res) => {
  const {
    patientId,
    appointmentId,
    type,
    status,
    page = "1",
    limit = "30",
  } = req.query as {
    patientId?: string;
    appointmentId?: string;
    type?: string;
    status?: string;
    page?: string;
    limit?: string;
  };

  const pageNumber = Number(page);
  const limitNumber = Number(limit);
  const skip = (pageNumber - 1) * limitNumber;

  const where: any = {};

  if (patientId) where.patientId = patientId;
  if (appointmentId) where.appointmentId = appointmentId;
  if (type) where.type = type;
  if (status) where.status = status;

  const [consents, total] = await Promise.all([
    prisma.consent.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ createdAt: "desc" }],
      include: consentInclude(),
    }),
    prisma.consent.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Consents fetched successfully",
    data: {
      consents: consents.map((consent: any) => formatConsent(consent)),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getConsentById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const consent = await prisma.consent.findUnique({
    where: { id },
    include: consentInclude(),
  });

  if (!consent) {
    throw new HttpError(404, "Consent not found");
  }

  res.status(200).json({
    success: true,
    message: "Consent fetched successfully",
    data: {
      consent: formatConsent(consent),
    },
  });
});

export const createConsent = asyncHandler(async (req, res) => {
  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  await ensureAppointmentBelongsToPatient(body.appointmentId, body.patientId);

  const consent = await prisma.consent.create({
    data: {
      patientId: body.patientId,
      appointmentId: body.appointmentId,

      type: body.type,
      status: body.status,

      givenAt: body.givenAt ?? new Date(),
      revokedAt: body.revokedAt,

      guardianName: body.guardianName,
      notes: body.notes,
    },
    include: consentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "CONSENT_CREATED",
      entityType: "Consent",
      entityId: consent.id,
      metadata: {
        patientId: patient.id,
        patientNumber: patient.patientNumber,
        type: consent.type,
        status: consent.status,
        appointmentId: consent.appointmentId,
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Consent created successfully",
    data: {
      consent: formatConsent(consent),
    },
  });
});

export const updateConsent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.consent.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Consent not found");
  }

  await ensureAppointmentBelongsToPatient(
    body.appointmentId,
    existing.patientId,
  );

  const consent = await prisma.consent.update({
    where: { id },
    data: body,
    include: consentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "CONSENT_UPDATED",
      entityType: "Consent",
      entityId: consent.id,
      metadata: {
        updatedFields: Object.keys(body),
        type: consent.type,
        status: consent.status,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Consent updated successfully",
    data: {
      consent: formatConsent(consent),
    },
  });
});

export const revokeConsent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.consent.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Consent not found");
  }

  if (existing.status === "REVOKED") {
    throw new HttpError(400, "Consent is already revoked");
  }

  const consent = await prisma.consent.update({
    where: { id },
    data: {
      status: "REVOKED",
      revokedAt: new Date(),
      notes: appendNotes(existing.notes, notes ?? "Consent revoked."),
    },
    include: consentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "CONSENT_REVOKED",
      entityType: "Consent",
      entityId: consent.id,
      metadata: {
        patientId: consent.patientId,
        type: consent.type,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Consent revoked successfully",
    data: {
      consent: formatConsent(consent),
    },
  });
});

export const expireConsent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { notes } = req.body;

  const existing = await prisma.consent.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Consent not found");
  }

  if (existing.status === "EXPIRED") {
    throw new HttpError(400, "Consent is already expired");
  }

  const consent = await prisma.consent.update({
    where: { id },
    data: {
      status: "EXPIRED",
      notes: appendNotes(existing.notes, notes ?? "Consent expired."),
    },
    include: consentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "CONSENT_EXPIRED",
      entityType: "Consent",
      entityId: consent.id,
      metadata: {
        patientId: consent.patientId,
        type: consent.type,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Consent expired successfully",
    data: {
      consent: formatConsent(consent),
    },
  });
});
