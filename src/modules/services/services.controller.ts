import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function hasPrismaCode(error: unknown, code: string) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === code
  );
}

function formatService(service: any) {
  return {
    id: service.id,
    name: service.name,
    slug: service.slug,
    description: service.description,
    defaultDurationMinutes: service.defaultDurationMinutes,
    feeCents: service.feeCents,
    isActive: service.isActive,
    allowsWalkIns: service.allowsWalkIns,
    requiresConsent: service.requiresConsent,
    practitioners:
      service.practitioners?.map((link: any) => ({
        id: link.practitioner.id,
        title: link.practitioner.title,
        firstName: link.practitioner.firstName,
        lastName: link.practitioner.lastName,
        fullName: `${link.practitioner.title ? `${link.practitioner.title} ` : ""}${link.practitioner.firstName} ${link.practitioner.lastName}`,
        profession: link.practitioner.profession,
        specialization: link.practitioner.specialization,
        isVisiting: link.practitioner.isVisiting,
        isActive: link.practitioner.isActive,
      })) ?? [],
    createdAt: service.createdAt,
    updatedAt: service.updatedAt,
  };
}

export const listServices = asyncHandler(async (req, res) => {
  const { search, isActive } = req.query as {
    search?: string;
    isActive?: string;
  };

  const where: any = {};

  if (isActive) {
    where.isActive = isActive === "true";
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ];
  }

  const services = await prisma.service.findMany({
    where,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    include: {
      practitioners: {
        include: {
          practitioner: true,
        },
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Services fetched successfully",
    data: {
      services: services.map(formatService),
      count: services.length,
    },
  });
});

export const getServiceById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const service = await prisma.service.findUnique({
    where: { id },
    include: {
      practitioners: {
        include: {
          practitioner: true,
        },
      },
    },
  });

  if (!service) {
    throw new HttpError(404, "Service not found");
  }

  res.status(200).json({
    success: true,
    message: "Service fetched successfully",
    data: {
      service: formatService(service),
    },
  });
});

export const createService = asyncHandler(async (req, res) => {
  const body = req.body;

  const slug = body.slug ?? slugify(body.name);

  try {
    const service = await prisma.service.create({
      data: {
        name: body.name,
        slug,
        description: body.description,
        defaultDurationMinutes: body.defaultDurationMinutes,
        feeCents: body.feeCents,
        isActive: body.isActive,
        allowsWalkIns: body.allowsWalkIns,
        requiresConsent: body.requiresConsent,
      },
      include: {
        practitioners: {
          include: {
            practitioner: true,
          },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "SERVICE_CREATED",
        entityType: "Service",
        entityId: service.id,
        metadata: {
          name: service.name,
          slug: service.slug,
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Service created successfully",
      data: {
        service: formatService(service),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new HttpError(409, "A service with this slug already exists");
    }

    throw error;
  }
});

export const updateService = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.service.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Service not found");
  }

  const data: any = { ...body };

  if (body.name && !body.slug) {
    data.slug = slugify(body.name);
  }

  try {
    const service = await prisma.service.update({
      where: { id },
      data,
      include: {
        practitioners: {
          include: {
            practitioner: true,
          },
        },
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.id,
        action: "SERVICE_UPDATED",
        entityType: "Service",
        entityId: service.id,
        metadata: {
          name: service.name,
          slug: service.slug,
        },
      },
    });

    res.status(200).json({
      success: true,
      message: "Service updated successfully",
      data: {
        service: formatService(service),
      },
    });
  } catch (error) {
    if (hasPrismaCode(error, "P2002")) {
      throw new HttpError(409, "A service with this slug already exists");
    }

    throw error;
  }
});

export const deactivateService = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.service.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Service not found");
  }

  const service = await prisma.service.update({
    where: { id },
    data: {
      isActive: false,
    },
    include: {
      practitioners: {
        include: {
          practitioner: true,
        },
      },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "SERVICE_DEACTIVATED",
      entityType: "Service",
      entityId: service.id,
      metadata: {
        name: service.name,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Service deactivated successfully",
    data: {
      service: formatService(service),
    },
  });
});

export const assignPractitionerToService = asyncHandler(async (req, res) => {
  const { serviceId, practitionerId } = req.params;

  const service = await prisma.service.findUnique({
    where: { id: serviceId },
  });

  if (!service) {
    throw new HttpError(404, "Service not found");
  }

  const practitioner = await prisma.practitioner.findUnique({
    where: { id: practitionerId },
  });

  if (!practitioner) {
    throw new HttpError(404, "Practitioner not found");
  }

  await prisma.servicePractitioner.upsert({
    where: {
      serviceId_practitionerId: {
        serviceId,
        practitionerId,
      },
    },
    update: {},
    create: {
      serviceId,
      practitionerId,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PRACTITIONER_ASSIGNED_TO_SERVICE",
      entityType: "ServicePractitioner",
      entityId: `${serviceId}:${practitionerId}`,
      metadata: {
        serviceName: service.name,
        practitionerName: `${practitioner.firstName} ${practitioner.lastName}`,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Practitioner assigned to service successfully",
    data: {
      serviceId,
      practitionerId,
    },
  });
});

export const removePractitionerFromService = asyncHandler(async (req, res) => {
  const { serviceId, practitionerId } = req.params;

  const result = await prisma.servicePractitioner.deleteMany({
    where: {
      serviceId,
      practitionerId,
    },
  });

  if (result.count === 0) {
    throw new HttpError(404, "Practitioner is not assigned to this service");
  }

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "PRACTITIONER_REMOVED_FROM_SERVICE",
      entityType: "ServicePractitioner",
      entityId: `${serviceId}:${practitionerId}`,
    },
  });

  res.status(200).json({
    success: true,
    message: "Practitioner removed from service successfully",
    data: {
      serviceId,
      practitionerId,
    },
  });
});
