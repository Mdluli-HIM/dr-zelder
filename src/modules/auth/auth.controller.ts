import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";
import { HttpError } from "../../utils/http-error";
import { comparePassword } from "../../utils/password";
import { signAccessToken } from "../../utils/jwt";
import type { AppUserRole } from "../../types/roles";

function sanitizeUser(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  practitionerId: string | null;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    practitionerId: user.practitionerId,
  };
}

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!user) {
    throw new HttpError(401, "Invalid email or password");
  }

  if (user.status !== "ACTIVE") {
    throw new HttpError(403, "This user account is inactive");
  }

  const passwordMatches = await comparePassword(password, user.passwordHash);

  if (!passwordMatches) {
    throw new HttpError(401, "Invalid email or password");
  }

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role as AppUserRole,
  });

  await prisma.auditLog.create({
    data: {
      userId: user.id,
      action: "AUTH_LOGIN",
      entityType: "User",
      entityId: user.id,
      metadata: {
        email: user.email,
        role: user.role,
      },
    },
  });

  res.status(200).json({
    success: true,
    message: "Login successful",
    data: {
      accessToken,
      user: sanitizeUser(user),
    },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  if (!req.user) {
    throw new HttpError(401, "Authentication required");
  }

  const user = await prisma.user.findUnique({
    where: {
      id: req.user.id,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      practitionerId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    throw new HttpError(404, "User not found");
  }

  res.status(200).json({
    success: true,
    message: "Current user fetched successfully",
    data: {
      user,
    },
  });
});
