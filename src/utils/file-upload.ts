import fs from "fs";
import path from "path";
import multer from "multer";

const documentsUploadDir = path.join(process.cwd(), "uploads", "documents");

fs.mkdirSync(documentsUploadDir, { recursive: true });

const allowedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, documentsUploadDir);
  },
  filename: (_req, file, callback) => {
    const safeOriginalName = file.originalname
      .replace(/\s+/g, "-")
      .replace(/[^a-zA-Z0-9.\-_]/g, "");

    const uniqueName = `${Date.now()}-${Math.round(
      Math.random() * 1_000_000,
    )}-${safeOriginalName}`;

    callback(null, uniqueName);
  },
});

export const documentUpload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      callback(
        new Error(
          "Invalid file type. Allowed: PDF, JPG, PNG, WEBP, DOC, DOCX.",
        ),
      );
      return;
    }

    callback(null, true);
  },
});
