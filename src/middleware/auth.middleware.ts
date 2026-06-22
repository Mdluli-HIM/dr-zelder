import type { RequestHandler } from "express";
import { prisma } from "../db/prisma";
import { asyncHandler } from "../utils/async-handler";
import { HttpError } from "../utils/http-error";
import { verifyAccessToken } from "../utils/jwt";
import type { AppUserRole } from "../types/roles";

export const authenticate: RequestHandler = asyncHandler(
  async (req, _res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new HttpError(401, "Missing authorization token");
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      throw new HttpError(401, "Missing authorization token");
    }

    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: {
        id: payload.sub,
      },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (!user || user.status !== "ACTIVE") {
      throw new HttpError(401, "Invalid or inactive user");
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role as AppUserRole,
    };

    next();
  },
);

export function authorize(...allowedRoles: AppUserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw new HttpError(401, "Authentication required");
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new HttpError(403, "You do not have permission to access this");
    }

    next();
  };
}
