import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

function hasPrismaCode(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

function formatPatient(patient: any) {
  return {
    id: patient.id,
    patientNumber: patient.patientNumber,
    status: patient.status,

    firstName: patient.firstName,
    lastName: patient.lastName,
    fullName: `${patient.firstName} ${patient.lastName}`,

    idNumber: patient.idNumber,
    dateOfBirth: patient.dateOfBirth,
    gender: patient.gender,

    phone: patient.phone,
    email: patient.email,
    address: patient.address,

    emergencyContactName: patient.emergencyContactName,
    emergencyContactPhone: patient.emergencyContactPhone,

    medicalAidName: patient.medicalAidName,
    medicalAidNumber: patient.medicalAidNumber,

    guardianName: patient.guardianName,
    guardianPhone: patient.guardianPhone,

    administrativeNotes: patient.administrativeNotes,

    createdBy: patient.createdBy
      ? {
          id: patient.createdBy.id,
          name: patient.createdBy.name,
          email: patient.createdBy.email,
        }
      : null,

    updatedBy: patient.updatedBy
      ? {
          id: patient.updatedBy.id,
          name: patient.updatedBy.name,
          email: patient.updatedBy.email,
        }
      : null,

    counts: patient._count
      ? {
          appointments: patient._count.appointments,
          encounters: patient._count.encounters,
          documents: patient._count.documents,
          payments: patient._count.payments,
          followUps: patient._count.followUps,
        }
      : undefined,

    createdAt: patient.createdAt,
    updatedAt: patient.updatedAt,
  };
}

async function generatePatientNumber() {
  const year = new Date().getFullYear();

  const count = await prisma.patient.count({
    where: {
      patientNumber: {
        startsWith: `DZ-${year}-`,
      },
    },
  });

  const nextNumber = count + 1;

  return `DZ-${year}-${String(nextNumber).padStart(5, "0")}`;
}

export const listPatients = asyncHandler(async (req, res) => {
  const {
    search,
    status = "ACTIVE",
    gender,
    page = "1",
    limit = "20",
  } = req.query as {
    search?: string;
    status?: string;
    gender?: string;
    page?: string;
    limit?: string;
  };

  const pageNumber = Number(page);
  const limitNumber = Number(limit);
  const skip = (pageNumber - 1) * limitNumber;

  const where: any = {};

  if (status) {
    where.status = status;
  }

  if (gender) {
    where.gender = gender;
  }

  if (search) {
    where.OR = [
      { patientNumber: { contains: search, mode: "insensitive" } },
      { firstName: { contains: search, mode: "insensitive" } },
      { lastName: { contains: search, mode: "insensitive" } },
      { idNumber: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { medicalAidNumber: { contains: search, mode: "insensitive" } },
    ];
  }

  const [patients, total] = await Promise.all([
    prisma.patient.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ createdAt: "desc" }],
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        updatedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            appointments: true,
            encounters: true,
            documents: true,
            payments: true,
            followUps: true,
          },
        },
      },
    }),
    prisma.patient.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Patients fetched successfully",
    data: {
      patients: patients.map(formatPatient),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getPatientById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const patient = await prisma.patient.findUnique({
    where: { id },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      updatedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      _count: {
        select: {
          appointments: true,
          encounters: true,
          documents: true,
          payments: true,
          followUps: true,
        },
      },
      appointments: {
        orderBy: {
          startAt: "desc",
        },
        take: 5,
        include: {
          service: true,
          practitioner: true,
        },
      },
      encounters: {
        orderBy: {
          createdAt: "desc",
        },
        take: 5,
        include: {
          service: true,
          practitioner: true,
        },
      },
      followUps: {
        orderBy: {
          dueAt: "asc",
        },
        take: 5,
      },
    },
  });

  if (!patient) {
    throw new HttpError(404, "Patient not found");
  }

  res.status(200).json({
    success: true,
    message: "Patient fetched successfully",
    data: {
      patient: formatPatient(patient),
      recentAppointments: patient.appointments.map((appointment: any) => ({
        id: appointment.id,
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        status: appointment.status,
        reason: appointment.reason,
        service: {
          id: appointment.service.id,
          name: appointment.service.name,
          slug: appointment.service.slug,
        },
        practitioner: appointment.practitioner
          ? {
              id: appointment.practitioner.id,
              fullName: `${appointment.practitioner.title ? `${appointment.practitioner.title} ` : ""}${appointment.practitioner.firstName} ${appointment.practitioner.lastName}`,
              profession: appointment.practitioner.profession,
            }
          : null,
      })),
      recentEncounters: patient.encounters.map((encounter: any) => ({
        id: encounter.id,
        status: encounter.status,
        chiefComplaint: encounter.chiefComplaint,
        followUpDate: encounter.followUpDate,
        createdAt: encounter.createdAt,
        service: {
          id: encounter.service.id,
          name: encounter.service.name,
          slug: encounter.service.slug,
        },
        practitioner: {
          id: encounter.practitioner.id,
          fullName: `${encounter.practitioner.title ? `${encounter.practitioner.title} ` : ""}${encounter.practitioner.firstName} ${encounter.practitioner.lastName}`,
          profession: encounter.practitioner.profession,
        },
      })),
      upcomingFollowUps: patient.followUps.map((followUp: any) => ({
        id: followUp.id,
        dueAt: followUp.dueAt,
        reason: followUp.reason,
        status: followUp.status,
      })),
    },
  });
});

export const createPatient = asyncHandler(async (req, res) => {
  const body = req.body;

  let patientNumber = await generatePatientNumber();

  try {
    const patient = await prisma.patient.create({
      data: {
        patientNumber,
        firstName: body.firstName,
        lastName: body.lastName,

        idNumber: body.idNumber,
        dateOfBirth: body.dateOfBirth,
        gender: body.gender,

        phone: body.phone,
        email: body.email,
        address: body.address,

        emergencyContactName: body.emergencyContactName,
        emergencyContactPhone: body.emergencyContactPhone,

        medicalAidName: body.medicalAidName,
        medicalAidNumber: body.medicalAidNumber,

        guardianName: body.guardianName,
        guardianPhone: body.guardianPhone,

        administrativeNotes: body.administrativeNotes,

        createdById: req.user?.id,
        updatedById: req.user?.id,
      },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        updatedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        _count: {
          select: {
            appointments: true,
            encounters: true,
            documents: true,
            payments: true,
            followUps: true,
          },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "PATIENT_CREATED",
        entityType: "Patient",
        entityId: patient.id,
        metadata: {
          patientNumber: patient.patientNumber,
          patientName: `${patient.firstName} ${patient.lastName}`,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Patient created successfully",
      data: {
        patient: formatPatient(patient),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      patientNumber = await generatePatientNumber();

      const patient = await prisma.patient.create({
        data: {
          patientNumber,
          firstName: body.firstName,
          lastName: body.lastName,

          idNumber: body.idNumber,
          dateOfBirth: body.dateOfBirth,
          gender: body.gender,

          phone: body.phone,
          email: body.email,
          address: body.address,

          emergencyContactName: body.emergencyContactName,
          emergencyContactPhone: body.emergencyContactPhone,

          medicalAidName: body.medicalAidName,
          medicalAidNumber: body.medicalAidNumber,

          guardianName: body.guardianName,
          guardianPhone: body.guardianPhone,

          administrativeNotes: body.administrativeNotes,

          createdById: req.user?.id,
          updatedById: req.user?.id,
        },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          updatedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          _count: {
            select: {
              appointments: true,
              encounters: true,
              documents: true,
              payments: true,
              followUps: true,
            },
          },
        },
      });

      res.status(201).json({
        success: true,
        message: "Patient created successfully",
        data: {
          patient: formatPatient(patient),
        },
      });

      return;
    }

    throw error;
  }
});

export const updatePatient = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.patient.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Patient not found");
  }

  const patient = await prisma.patient.update({
    where: { id },
    data: {
      ...body,
      updatedById: req.user?.id,
    },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      updatedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      _count: {
        select: {
          appointments: true,
          encounters: true,
          documents: true,
          payments: true,
          followUps: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PATIENT_UPDATED",
      entityType: "Patient",
      entityId: patient.id,
      metadata: {
        patientNumber: patient.patientNumber,
        patientName: `${patient.firstName} ${patient.lastName}`,
        updatedFields: Object.keys(body),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Patient updated successfully",
    data: {
      patient: formatPatient(patient),
    },
  });
});

export const archivePatient = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.patient.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Patient not found");
  }

  const patient = await prisma.patient.update({
    where: { id },
    data: {
      status: "ARCHIVED",
      updatedById: req.user?.id,
    },
    include: {
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      updatedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      _count: {
        select: {
          appointments: true,
          encounters: true,
          documents: true,
          payments: true,
          followUps: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PATIENT_ARCHIVED",
      entityType: "Patient",
      entityId: patient.id,
      metadata: {
        patientNumber: patient.patientNumber,
        patientName: `${patient.firstName} ${patient.lastName}`,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Patient archived successfully",
    data: {
      patient: formatPatient(patient),
    },
  });
});
