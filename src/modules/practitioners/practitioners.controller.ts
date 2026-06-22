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

function formatPractitioner(practitioner: any) {
  return {
    id: practitioner.id,
    title: practitioner.title,
    firstName: practitioner.firstName,
    lastName: practitioner.lastName,
    fullName: `${practitioner.title ? `${practitioner.title} ` : ""}${practitioner.firstName} ${practitioner.lastName}`,
    email: practitioner.email,
    phone: practitioner.phone,
    profession: practitioner.profession,
    specialization: practitioner.specialization,
    practiceNumber: practitioner.practiceNumber,
    isVisiting: practitioner.isVisiting,
    isActive: practitioner.isActive,
    workingHours: practitioner.workingHours,
    services:
      practitioner.services?.map((link: any) => ({
        id: link.service.id,
        name: link.service.name,
        slug: link.service.slug,
        defaultDurationMinutes: link.service.defaultDurationMinutes,
        isActive: link.service.isActive,
      })) ?? [],
    createdAt: practitioner.createdAt,
    updatedAt: practitioner.updatedAt,
  };
}

export const listPractitioners = asyncHandler(async (req, res) => {
  const { search, profession, isActive, isVisiting } = req.query as {
    search?: string;
    profession?: string;
    isActive?: string;
    isVisiting?: string;
  };

  const where: any = {};

  if (isActive) {
    where.isActive = isActive === "true";
  }

  if (isVisiting) {
    where.isVisiting = isVisiting === "true";
  }

  if (profession) {
    where.profession = {
      contains: profession,
      mode: "insensitive",
    };
  }

  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: "insensitive" } },
      { lastName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { profession: { contains: search, mode: "insensitive" } },
      { specialization: { contains: search, mode: "insensitive" } },
      { practiceNumber: { contains: search, mode: "insensitive" } },
    ];
  }

  const practitioners = await prisma.practitioner.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { lastName: "asc" }, { firstName: "asc" }],
    include: {
      services: {
        include: {
          service: true,
        },
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Practitioners fetched successfully",
    data: {
      practitioners: practitioners.map(formatPractitioner),
      count: practitioners.length,
    },
  });
});

export const getPractitionerById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const practitioner = await prisma.practitioner.findUnique({
    where: { id },
    include: {
      services: {
        include: {
          service: true,
        },
      },
    },
  });

  if (!practitioner) {
    throw new HttpError(404, "Practitioner not found");
  }

  res.status(200).json({
    success: true,
    message: "Practitioner fetched successfully",
    data: {
      practitioner: formatPractitioner(practitioner),
    },
  });
});

export const createPractitioner = asyncHandler(async (req, res) => {
  const body = req.body;

  try {
    const practitioner = await prisma.practitioner.create({
      data: {
        title: body.title,
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        phone: body.phone,
        profession: body.profession,
        specialization: body.specialization,
        practiceNumber: body.practiceNumber,
        isVisiting: body.isVisiting,
        isActive: body.isActive,
        workingHours: body.workingHours,
      },
      include: {
        services: {
          include: {
            service: true,
          },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "PRACTITIONER_CREATED",
        entityType: "Practitioner",
        entityId: practitioner.id,
        metadata: {
          name: `${practitioner.firstName} ${practitioner.lastName}`,
          profession: practitioner.profession,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Practitioner created successfully",
      data: {
        practitioner: formatPractitioner(practitioner),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new HttpError(
        409,
        "A practitioner with this email or practice number already exists",
      );
    }

    throw error;
  }
});

export const updatePractitioner = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.practitioner.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Practitioner not found");
  }

  try {
    const practitioner = await prisma.practitioner.update({
      where: { id },
      data: body,
      include: {
        services: {
          include: {
            service: true,
          },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "PRACTITIONER_UPDATED",
        entityType: "Practitioner",
        entityId: practitioner.id,
        metadata: {
          name: `${practitioner.firstName} ${practitioner.lastName}`,
          profession: practitioner.profession,
        },
      },
    });

    res.status(200).json({
      success: true,
      message: "Practitioner updated successfully",
      data: {
        practitioner: formatPractitioner(practitioner),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new HttpError(
        409,
        "A practitioner with this email or practice number already exists",
      );
    }

    throw error;
  }
});

export const deactivatePractitioner = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.practitioner.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Practitioner not found");
  }

  const practitioner = await prisma.practitioner.update({
    where: { id },
    data: {
      isActive: false,
    },
    include: {
      services: {
        include: {
          service: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PRACTITIONER_DEACTIVATED",
      entityType: "Practitioner",
      entityId: practitioner.id,
      metadata: {
        name: `${practitioner.firstName} ${practitioner.lastName}`,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Practitioner deactivated successfully",
    data: {
      practitioner: formatPractitioner(practitioner),
    },
  });
});
