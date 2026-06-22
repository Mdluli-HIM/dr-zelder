import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";

function formatDocument(document: any) {
  return {
    id: document.id,
    status: document.status,
    archivedAt: document.archivedAt,

    patient: document.patient
      ? {
          id: document.patient.id,
          patientNumber: document.patient.patientNumber,
          firstName: document.patient.firstName,
          lastName: document.patient.lastName,
          fullName: `${document.patient.firstName} ${document.patient.lastName}`,
          phone: document.patient.phone,
          email: document.patient.email,
        }
      : undefined,

    encounter: document.encounter
      ? {
          id: document.encounter.id,
          status: document.encounter.status,
          chiefComplaint: document.encounter.chiefComplaint,
        }
      : null,

    uploadedBy: document.uploadedBy
      ? {
          id: document.uploadedBy.id,
          name: document.uploadedBy.name,
          email: document.uploadedBy.email,
        }
      : null,

    fileName: document.fileName,
    fileUrl: document.fileUrl,
    mimeType: document.mimeType,
    sizeBytes: document.sizeBytes,
    documentType: document.documentType,
    visibility: document.visibility,

    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function documentInclude() {
  return {
    patient: true,
    encounter: true,
    uploadedBy: {
      select: {
        id: true,
        name: true,
        email: true,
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

  return patient;
}

async function ensureEncounterBelongsToPatient(
  encounterId: string | undefined,
  patientId: string,
) {
  if (!encounterId) return null;

  const encounter = await prisma.encounter.findUnique({
    where: { id: encounterId },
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

export const listDocuments = asyncHandler(async (req, res) => {
  const {
    patientId,
    encounterId,
    documentType,
    status = "ACTIVE",
    visibility,
    page = "1",
    limit = "30",
  } = req.query as {
    patientId?: string;
    encounterId?: string;
    documentType?: string;
    status?: string;
    visibility?: string;
    page?: string;
    limit?: string;
  };

  const pageNumber = Number(page);
  const limitNumber = Number(limit);
  const skip = (pageNumber - 1) * limitNumber;

  const where: any = {};

  if (patientId) where.patientId = patientId;
  if (encounterId) where.encounterId = encounterId;
  if (documentType) {
    where.documentType = {
      contains: documentType,
      mode: "insensitive",
    };
  }
  if (status) where.status = status;
  if (visibility) where.visibility = visibility;

  const [documents, total] = await Promise.all([
    prisma.document.findMany({
      where,
      skip,
      take: limitNumber,
      orderBy: [{ createdAt: "desc" }],
      include: documentInclude(),
    }),
    prisma.document.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    message: "Documents fetched successfully",
    data: {
      documents: documents.map((document: any) => formatDocument(document)),
      pagination: {
        page: pageNumber,
        limit: limitNumber,
        total,
        totalPages: Math.ceil(total / limitNumber),
      },
    },
  });
});

export const getDocumentById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const document = await prisma.document.findUnique({
    where: { id },
    include: documentInclude(),
  });

  if (!document) {
    throw new HttpError(404, "Document not found");
  }

  res.status(200).json({
    success: true,
    message: "Document fetched successfully",
    data: {
      document: formatDocument(document),
    },
  });
});

export const createDocument = asyncHandler(async (req, res) => {
  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  await ensureEncounterBelongsToPatient(body.encounterId, body.patientId);

  const document = await prisma.document.create({
    data: {
      patientId: body.patientId,
      encounterId: body.encounterId,
      uploadedById: req.user?.id,

      fileName: body.fileName,
      fileUrl: body.fileUrl,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      documentType: body.documentType,
      visibility: body.visibility,
    },
    include: documentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "DOCUMENT_CREATED",
      entityType: "Document",
      entityId: document.id,
      metadata: {
        patientId: patient.id,
        patientNumber: patient.patientNumber,
        documentType: document.documentType,
        visibility: document.visibility,
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Document created successfully",
    data: {
      document: formatDocument(document),
    },
  });
});

export const uploadDocument = asyncHandler(async (req, res) => {
  const file = req.file;

  if (!file) {
    throw new HttpError(400, "File is required");
  }

  const body = req.body;

  const patient = await ensurePatientExists(body.patientId);
  await ensureEncounterBelongsToPatient(body.encounterId, body.patientId);

  const fileUrl = `/uploads/documents/${file.filename}`;

  const document = await prisma.document.create({
    data: {
      patientId: body.patientId,
      encounterId: body.encounterId,
      uploadedById: req.user?.id,

      fileName: file.originalname,
      fileUrl,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      documentType: body.documentType,
      visibility: body.visibility ?? "SERVICE_TEAM",
    },
    include: documentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "DOCUMENT_UPLOADED",
      entityType: "Document",
      entityId: document.id,
      metadata: {
        patientId: patient.id,
        patientNumber: patient.patientNumber,
        documentType: document.documentType,
        fileName: document.fileName,
        fileUrl: document.fileUrl,
      },
    },
  });

  res.status(201).json({
    success: true,
    message: "Document uploaded successfully",
    data: {
      document: formatDocument(document),
    },
  });
});

export const updateDocument = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const body = req.body;

  const existing = await prisma.document.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Document not found");
  }

  if (existing.status === "ARCHIVED") {
    throw new HttpError(400, "Archived documents cannot be edited");
  }

  const document = await prisma.document.update({
    where: { id },
    data: body,
    include: documentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "DOCUMENT_UPDATED",
      entityType: "Document",
      entityId: document.id,
      metadata: {
        updatedFields: Object.keys(body),
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Document updated successfully",
    data: {
      document: formatDocument(document),
    },
  });
});

export const archiveDocument = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const existing = await prisma.document.findUnique({
    where: { id },
  });

  if (!existing) {
    throw new HttpError(404, "Document not found");
  }

  if (existing.status === "ARCHIVED") {
    throw new HttpError(400, "Document is already archived");
  }

  const document = await prisma.document.update({
    where: { id },
    data: {
      status: "ARCHIVED",
      archivedAt: new Date(),
    },
    include: documentInclude(),
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user?.id,
      action: "DOCUMENT_ARCHIVED",
      entityType: "Document",
      entityId: document.id,
      metadata: {
        patientId: document.patientId,
        documentType: document.documentType,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Document archived successfully",
    data: {
      document: formatDocument(document),
    },
  });
});
