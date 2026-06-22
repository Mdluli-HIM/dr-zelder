import multer from "multer";
import type { ErrorRequestHandler } from "express";
import { env } from "../config/env";
import { HttpError } from "../utils/http-error";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let statusCode = error instanceof HttpError ? error.statusCode : 500;

  let message =
    error instanceof Error ? error.message : "Internal server error";

  if (error instanceof multer.MulterError) {
    statusCode = 400;

    if (error.code === "LIMIT_FILE_SIZE") {
      message = "File is too large. Maximum upload size is 10MB.";
    } else {
      message = error.message;
    }
  }

  if (
    error instanceof Error &&
    error.message.startsWith("Invalid file type")
  ) {
    statusCode = 400;
    message = error.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(env.NODE_ENV === "development" && {
      stack: error instanceof Error ? error.stack : undefined,
    }),
  });
};
