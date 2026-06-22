import { prisma } from "../../db/prisma";
import { asyncHandler } from "../../utils/async-handler";

export const healthCheck = asyncHandler(async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;

  res.status(200).json({
    success: true,
    message: "Dr Zelda Medical Suite API is healthy",
    data: {
      service: "dr-zelda-medical-suite-api",
      database: "connected",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  });
});
