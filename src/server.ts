import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./db/prisma";

async function bootstrap() {
  try {
    await prisma.$connect();

    console.log("Database connected successfully");

    const server = app.listen(env.PORT, () => {
      console.log(`Dr Zelda Medical Suite API running on port ${env.PORT}`);
      console.log(`Health check: http://localhost:${env.PORT}/api/v1/health`);
    });

    const shutdown = async () => {
      console.log("Shutting down server...");

      server.close(async () => {
        await prisma.$disconnect();
        console.log("Server closed");
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Failed to start API", error);
    await prisma.$disconnect();
    process.exit(1);
  }
}

bootstrap();
