import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { documentUpload } from "../../utils/file-upload";
import {
  archiveDocument,
  createDocument,
  getDocumentById,
  listDocuments,
  updateDocument,
  uploadDocument,
} from "./documents.controller";
import {
  createDocumentSchema,
  documentIdParamSchema,
  documentListQuerySchema,
  updateDocumentSchema,
  uploadDocumentSchema,
} from "./documents.validation";

const router = Router();

const canViewDocuments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
  "BILLING_USER",
);

const canManageDocuments = authorize(
  "SUPER_ADMIN",
  "PRACTICE_MANAGER",
  "RECEPTIONIST",
  "PRACTITIONER",
  "VISITING_SPECIALIST",
);

router.get(
  "/",
  authenticate,
  canViewDocuments,
  validate({ query: documentListQuerySchema }),
  listDocuments,
);

router.get(
  "/:id",
  authenticate,
  canViewDocuments,
  validate({ params: documentIdParamSchema }),
  getDocumentById,
);

router.post(
  "/",
  authenticate,
  canManageDocuments,
  validate({ body: createDocumentSchema }),
  createDocument,
);

router.post(
  "/upload",
  authenticate,
  canManageDocuments,
  documentUpload.single("file"),
  validate({ body: uploadDocumentSchema }),
  uploadDocument,
);

router.patch(
  "/:id",
  authenticate,
  canManageDocuments,
  validate({ params: documentIdParamSchema, body: updateDocumentSchema }),
  updateDocument,
);

router.patch(
  "/:id/archive",
  authenticate,
  authorize("SUPER_ADMIN", "PRACTICE_MANAGER"),
  validate({ params: documentIdParamSchema }),
  archiveDocument,
);

export default router;
