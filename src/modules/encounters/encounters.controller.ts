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

function hasPrismaCode(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

function formatPractitioner(practitioner: any) {
  return {
    id: practitioner.id,
    title: practitioner.title,
    firstName: practitioner.firstName,
    lastName: practitioner.lastName,
    fullName: `${practitioner.title ? `${practitioner.title} ` : ""}${practitioner.firstName} ${practitioner.lastName}`,
    profession: practitioner.profession,
    specialization: practitioner.specialization,
    isVisiting: practitioner.isVisiting,
  };
}

function formatEncounter(encounter: any) {
  return {
    id: encounter.id,
    status: encounter.status,

    appointment: encounter.appointment
      ? {
          id: encounter.appointment.id,
          startAt: encounter.appointment.startAt,
          endAt: encounter.appointment.endAt,
          status: encounter.appointment.status,
          reason: encounter.appointment.reason,
        }
      : null,

    patient: encounter.patient
      ? {
          id: encounter.patient.id,
          patientNumber: encounter.patient.patientNumber,
          status: encounter.patient.status,
          firstName: encounter.patient.firstName,
          lastName: encounter.patient.lastName,
          fullName: `${encounter.patient.firstName} ${encounter.patient.lastName}`,
          phone: encounter.patient.phone,
          email: encounter.patient.email,
          gender: encounter.patient.gender,
        }
      : undefined,

    service: encounter.service
      ? {
          id: encounter.service.id,
          name: encounter.service.name,
          slug: encounter.service.slug,
        }
      : undefined,

    practitioner: encounter.practitioner
      ? formatPractitioner(encounter.practitioner)
      : undefined,

    chiefComplaint: encounter.chiefComplaint,
    clinicalNotes: encounter.clinicalNotes,
    assessment: encounter.assessment,
    treatmentPlan: encounter.treatmentPlan,
    privateNotes: encounter.privateNotes,
    followUpDate: encounter.followUpDate,

    createdBy: encounter.createdBy
      ? {
          id: encounter.createdBy.id,
          name: encounter.createdBy.name,
          email: encounter.createdBy.email,
        }
      : null,

    documentCount: encounter._count?.documents,
    followUpCount: encounter._count?.followUps,

    completedAt: encounter.completedAt,
    lockedAt: encounter.lockedAt,
    createdAt: encounter.createdAt,
    updatedAt: encounter.updatedAt,
  };
}

function encounterInclude() {
  return {
    appointment: true,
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
    _count: {
      select: {
        documents: true,
        followUps: true,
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
    throw new HttpError(400, "Cannot create encounter for inactive patient");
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
    throw new HttpError(400, "Cannot create encounter for inactive service");
  }

  return service;
}

async function ensurePractitionerExists(practitionerId: string) {
  const practitioner = await prisma.practitioner.findUnique({
    where: { id: practitionerId },
  });

  if (!practitioner) {
    throw new HttpError(404, "Practitioner not found");
  }

  if (!practitioner.isActive) {
    throw new HttpError(400, "Cannot create encounter for inactive practitioner");
  }

  return practitioner;
}

async function ensurePractitionerCanProvideService(
  serviceId: string,
  practitionerId: string,
) {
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

export const listEncounters = asyncHandler(async (req, res) => {
  const {
    patientId,
    serviceId,
    practitionerId,
    appointmentId,
    status,
    date,
    from,
    to,
    page = "1",
    limit = "30",
  } = req.query as {
    patientId?: string;
    serviceId?: string;
    practitionerId?: string;
    appointmentId?: string;
    status?: string;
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
  if (serviceId) where.serviceId = serviceId;
  if (practitionerId) where.practitionerId = practitionerId;
  if (appointmentId) where.appointmentId = appointmentId;
  if (status) where.status = status;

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

  const [encounters, total] = await Promise.all([
    prisma.encounter.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ createdAt: "desc" }],
      include: encounterInclude(),
    }),
    prisma.encounter.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Encounters fetched successfully",
    data: {
      encounters: encounters.map((encounter: any) => formatEncounter(encounter)),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getEncounterById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const encounter = await prisma.encounter.findUnique({
    where: { id },
    include: encounterInclude(),
  });

  if (!encounter) {
    throw new HttpError(404, "Encounter not found");
  }

  res.status(200).json({
    success: true,
    message: "Encounter fetched successfully",
    data: {
      encounter: formatEncounter(encounter),
    },
  });
});

export const getEncounterByAppointmentId = asyncHandler(async (req, res) => {
  const { appointmentId } = req.params;

  const encounter = await prisma.encounter.findUnique({
    where: { appointmentId },
    include: encounterInclude(),
  });

  if (!encounter) {
    throw new HttpError(404, "Encounter not found for this appointment");
  }

  res.status(200).json({
    success: true,
    message: "Appointment encounter fetched successfully",
    data: {
      encounter: formatEncounter(encounter),
    },
  });
});

export const createEncounter = asyncHandler(async (req, res) => {
  const body = req.body;

  let appointmentId: string | undefined = body.appointmentId;
  let patientId: string;
  let serviceId: string;
  let practitionerId: string;

  if (appointmentId) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        patient: true,
        service: true,
        practitioner: true,
        encounter: true,
      },
    });

    if (!appointment) {
      throw new HttpError(404, "Appointment not found");
    }

    if (appointment.encounter) {
      throw new HttpError(409, "This appointment already has an encounter");
    }

    if (!appointment.practitionerId) {
      throw new HttpError(
        400,
        "Appointment must have a practitioner before creating an encounter",
      );
    }

    if (
      !["CHECKED_IN", "IN_CONSULTATION", "COMPLETED"].includes(
        appointment.status,
      )
    ) {
      throw new HttpError(
        400,
        "Encounter can only be created after patient check-in or consultation start",
      );
    }

    if (appointment.patient.status !== "ACTIVE") {
      throw new HttpError(400, "Patient is not active");
    }

    if (!appointment.service.isActive) {
      throw new HttpError(400, "Service is not active");
    }

    if (!appointment.practitioner || !appointment.practitioner.isActive) {
      throw new HttpError(400, "Practitioner is not active");
    }

    patientId = appointment.patientId;
    serviceId = appointment.serviceId;
    practitionerId = appointment.practitionerId;
  } else {
    if (!body.patientId || !body.serviceId || !body.practitionerId) {
      throw new HttpError(
        400,
        "patientId, serviceId, and practitionerId are required for direct encounter",
      );
    }

    patientId = body.patientId;
    serviceId = body.serviceId;
    practitionerId = body.practitionerId;

    await ensurePatientExists(patientId);
    await ensureServiceExists(serviceId);
    await ensurePractitionerExists(practitionerId);
    await ensurePractitionerCanProvideService(serviceId, practitionerId);
  }

  try {
    const encounter = await prisma.encounter.create({
      data: {
        appointmentId,
        patientId,
        serviceId,
        practitionerId,
        createdById: req.user?.id,

        status: "DRAFT",
        chiefComplaint: body.chiefComplaint,
        clinicalNotes: body.clinicalNotes,
        assessment: body.assessment,
        treatmentPlan: body.treatmentPlan,
        privateNotes: body.privateNotes,
        followUpDate: body.followUpDate,
      },
      include: encounterInclude(),
    });

    if (appointmentId) {
      await prisma.appointment.update({
        where: { id: appointmentId },
        data: {
          status: "IN_CONSULTATION",
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "ENCOUNTER_CREATED",
        entityType: "Encounter",
        entityId: encounter.id,
        metadata: {
          appointmentId,
          patientId,
          serviceId,
          practitionerId,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Encounter created successfully",
      data: {
        encounter: formatEncounter(encounter),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new HttpError(409, "This appointment already has an encounter");
    }

    if (hasPrismaCode(error, "P2003")) {
      throw new HttpError(400, "Invalid patient, service, practitioner, or appointment");
    }

    throw error;
  }
});

export const updateEncounter = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.encounter.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Encounter not found");
  }

  if (existing.status === "LOCKED") {
    throw new HttpError(400, "Locked encounters cannot be edited");
  }

  const encounter = await prisma.encounter.update({
    where: { id },
    data: {
      chiefComplaint: body.chiefComplaint,
      clinicalNotes: body.clinicalNotes,
      assessment: body.assessment,
      treatmentPlan: body.treatmentPlan,
      privateNotes: body.privateNotes,
      followUpDate: body.followUpDate,
    },
    include: encounterInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "ENCOUNTER_UPDATED",
      entityType: "Encounter",
      entityId: encounter.id,
      metadata: {
        updatedFields: Object.keys(body),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Encounter updated successfully",
    data: {
      encounter: formatEncounter(encounter),
    },
  });
});

export const completeEncounter = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.encounter.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Encounter not found");
  }

  if (existing.status === "LOCKED") {
    throw new HttpError(400, "Locked encounters cannot be completed again");
  }

  const encounter = await prisma.encounter.update({
    where: { id },
    data: {
      status: "COMPLETED",
      completedAt: new Date(),

      chiefComplaint: body.chiefComplaint ?? existing.chiefComplaint,
      clinicalNotes: body.clinicalNotes ?? existing.clinicalNotes,
      assessment: body.assessment ?? existing.assessment,
      treatmentPlan: body.treatmentPlan ?? existing.treatmentPlan,
      privateNotes: body.privateNotes ?? existing.privateNotes,
      followUpDate: body.followUpDate ?? existing.followUpDate,
    },
    include: encounterInclude(),
  });

  if (encounter.appointmentId) {
    const appointment = await prisma.appointment.findUnique({
      where: { id: encounter.appointmentId },
    });

    if (
      appointment &&
      !["CANCELLED", "NO_SHOW", "COMPLETED"].includes(appointment.status)
    ) {
      await prisma.appointment.update({
        where: { id: encounter.appointmentId },
        data: {
          status: "COMPLETED",
        },
      });
    }
  }

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "ENCOUNTER_COMPLETED",
      entityType: "Encounter",
      entityId: encounter.id,
      metadata: {
        patientId: encounter.patientId,
        appointmentId: encounter.appointmentId,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Encounter completed successfully",
    data: {
      encounter: formatEncounter(encounter),
    },
  });
});

export const lockEncounter = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.encounter.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Encounter not found");
  }

  if (existing.status === "LOCKED") {
    throw new HttpError(400, "Encounter is already locked");
  }

  if (existing.status !== "COMPLETED") {
    throw new HttpError(400, "Only completed encounters can be locked");
  }

  const encounter = await prisma.encounter.update({
    where: { id },
    data: {
      status: "LOCKED",
      lockedAt: new Date(),
    },
    include: encounterInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "ENCOUNTER_LOCKED",
      entityType: "Encounter",
      entityId: encounter.id,
      metadata: {
        patientId: encounter.patientId,
        appointmentId: encounter.appointmentId,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Encounter locked successfully",
    data: {
      encounter: formatEncounter(encounter),
    },
  });
});
