import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const services = [
  {
    name: "General Practitioner",
    slug: "general-practitioner",
    description: "General primary healthcare consultations.",
    defaultDurationMinutes: 30,
    feeCents: 0,
    allowsWalkIns: true,
    requiresConsent: false,
  },
  {
    name: "Dentist",
    slug: "dentist",
    description: "Dental consultation and treatment services.",
    defaultDurationMinutes: 45,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: false,
  },
  {
    name: "Optometrist",
    slug: "optometrist",
    description: "Eye care and vision consultation services.",
    defaultDurationMinutes: 45,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: false,
  },
  {
    name: "Clinical Psychologist",
    slug: "clinical-psychologist",
    description: "Mental health and therapy consultation services.",
    defaultDurationMinutes: 60,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: true,
  },
  {
    name: "Physiotherapist",
    slug: "physiotherapist",
    description: "Physiotherapy assessment and treatment services.",
    defaultDurationMinutes: 45,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: false,
  },
  {
    name: "Dietician",
    slug: "dietician",
    description: "Nutrition and diet consultation services.",
    defaultDurationMinutes: 45,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: false,
  },
  {
    name: "Dermatologist",
    slug: "dermatologist",
    description: "Skin health consultation services.",
    defaultDurationMinutes: 30,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: false,
  },
  {
    name: "Obstetrician & Gynaecologist",
    slug: "obstetrician-gynaecologist",
    description: "Visiting specialist obstetrics and gynaecology services.",
    defaultDurationMinutes: 45,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: true,
  },
  {
    name: "Medical Male Circumcision",
    slug: "medical-male-circumcision",
    description: "Medical male circumcision booking and follow-up service.",
    defaultDurationMinutes: 60,
    feeCents: 0,
    allowsWalkIns: false,
    requiresConsent: true,
  },
];

async function main() {
  const passwordHash = await bcrypt.hash("Admin@12345", 12);

  const admin = await prisma.user.upsert({
    where: {
      email: "admin@drzelda.local",
    },
    update: {},
    create: {
      name: "Practice Admin",
      email: "admin@drzelda.local",
      passwordHash,
      role: "SUPER_ADMIN",
      status: "ACTIVE",
    },
  });

  for (const service of services) {
    await prisma.service.upsert({
      where: {
        slug: service.slug,
      },
      update: service,
      create: service,
    });
  }

  const gp = await prisma.practitioner.upsert({
    where: {
      practiceNumber: "0422509",
    },
    update: {},
    create: {
      title: "Dr",
      firstName: "Zelda P.",
      lastName: "Mkhonto",
      profession: "General Practitioner",
      specialization: "General Practice",
      practiceNumber: "0422509",
      isVisiting: false,
      isActive: true,
    },
  });

  const generalPractice = await prisma.service.findUnique({
    where: {
      slug: "general-practitioner",
    },
  });

  const circumcision = await prisma.service.findUnique({
    where: {
      slug: "medical-male-circumcision",
    },
  });

  if (generalPractice) {
    await prisma.servicePractitioner.upsert({
      where: {
        serviceId_practitionerId: {
          serviceId: generalPractice.id,
          practitionerId: gp.id,
        },
      },
      update: {},
      create: {
        serviceId: generalPractice.id,
        practitionerId: gp.id,
      },
    });
  }

  if (circumcision) {
    await prisma.servicePractitioner.upsert({
      where: {
        serviceId_practitionerId: {
          serviceId: circumcision.id,
          practitionerId: gp.id,
        },
      },
      update: {},
      create: {
        serviceId: circumcision.id,
        practitionerId: gp.id,
      },
    });
  }

  await prisma.auditLog.create({
    data: {
      userId: admin.id,
      action: "SYSTEM_SEED",
      entityType: "System",
      metadata: {
        message: "Initial seed completed",
        servicesSeeded: services.length,
      },
    },
  });

  console.log("Seed completed successfully");
  console.log("-------------------------------------");
  console.log("Admin login:");
  console.log("Email: admin@drzelda.local");
  console.log("Password: Admin@12345");
  console.log("-------------------------------------");
}

main()
  .catch((error) => {
    console.error("Seed failed", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
