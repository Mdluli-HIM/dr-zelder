import fs from "fs";
import path from "path";

const postmanDir = path.join(process.cwd(), "postman");

fs.mkdirSync(postmanDir, { recursive: true });

type Header = {
  key: string;
  value: string;
  type?: string;
};

type Item = {
  name: string;
  request: {
    method: string;
    header: Header[];
    auth?: {
      type: "bearer";
      bearer: {
        key: string;
        value: string;
        type: string;
      }[];
    };
    body?: {
      mode: "raw";
      raw: string;
      options: {
        raw: {
          language: "json";
        };
      };
    };
    url: {
      raw: string;
      host: string[];
      path: string[];
      query?: {
        key: string;
        value: string;
      }[];
    };
  };
  event?: {
    listen: "test";
    script: {
      exec: string[];
      type: "text/javascript";
    };
  }[];
};

function parseUrl(rawUrl: string) {
  const withoutBase = rawUrl.replace("{{baseUrl}}/", "");
  const [pathPart, queryPart] = withoutBase.split("?");

  const result: {
    raw: string;
    host: string[];
    path: string[];
    query?: { key: string; value: string }[];
  } = {
    raw: rawUrl,
    host: ["{{baseUrl}}"],
    path: pathPart.split("/").filter(Boolean),
  };

  if (queryPart) {
    result.query = queryPart.split("&").map((part) => {
      const [key, value = ""] = part.split("=");
      return {
        key,
        value,
      };
    });
  }

  return result;
}

function auth() {
  return {
    type: "bearer" as const,
    bearer: [
      {
        key: "token",
        value: "{{accessToken}}",
        type: "string",
      },
    ],
  };
}

function jsonHeaders(): Header[] {
  return [
    {
      key: "Content-Type",
      value: "application/json",
      type: "text",
    },
  ];
}

function item(options: {
  name: string;
  method: string;
  url: string;
  body?: Record<string, unknown>;
  useAuth?: boolean;
  tests?: string[];
}): Item {
  return {
    name: options.name,
    request: {
      method: options.method,
      header: options.body ? jsonHeaders() : [],
      ...(options.useAuth ? { auth: auth() } : {}),
      ...(options.body
        ? {
            body: {
              mode: "raw",
              raw: JSON.stringify(options.body, null, 2),
              options: {
                raw: {
                  language: "json",
                },
              },
            },
          }
        : {}),
      url: parseUrl(options.url),
    },
    ...(options.tests
      ? {
          event: [
            {
              listen: "test",
              script: {
                exec: options.tests,
                type: "text/javascript",
              },
            },
          ],
        }
      : {}),
  };
}

const saveTokenTest = [
  "const json = pm.response.json();",
  "if (json?.data?.accessToken) {",
  "  pm.environment.set('accessToken', json.data.accessToken);",
  "}",
];

function saveIdTest(responsePath: string, variableName: string) {
  return [
    "const json = pm.response.json();",
    `if (${responsePath}) {`,
    `  pm.environment.set('${variableName}', ${responsePath});`,
    "}",
  ];
}

const collection = {
  info: {
    name: "Dr Zelda Medical Suite API",
    description:
      "Postman collection for the Dr Zelda Medical Suite healthcare practice management API.",
    schema:
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
  },
  item: [
    {
      name: "Health",
      item: [
        item({
          name: "Health Check",
          method: "GET",
          url: "{{baseUrl}}/health",
        }),
      ],
    },
    {
      name: "Auth",
      item: [
        item({
          name: "Login Admin",
          method: "POST",
          url: "{{baseUrl}}/auth/login",
          body: {
            email: "admin@drzelda.local",
            password: "Admin@12345",
          },
          tests: saveTokenTest,
        }),
        item({
          name: "Get Me",
          method: "GET",
          url: "{{baseUrl}}/auth/me",
          useAuth: true,
        }),
      ],
    },
    {
      name: "Services",
      item: [
        item({
          name: "List Services",
          method: "GET",
          url: "{{baseUrl}}/services",
          useAuth: true,
        }),
        item({
          name: "Create Service",
          method: "POST",
          url: "{{baseUrl}}/services",
          useAuth: true,
          body: {
            name: "Wound Care",
            slug: "wound-care",
            description: "Wound dressing, cleaning, and follow-up care.",
            defaultDurationMinutes: 30,
            feeCents: 45000,
            isActive: true,
            allowsWalkIns: true,
            requiresConsent: false,
          },
          tests: saveIdTest("json?.data?.service?.id", "serviceId"),
        }),
        item({
          name: "Get Service",
          method: "GET",
          url: "{{baseUrl}}/services/{{serviceId}}",
          useAuth: true,
        }),
        item({
          name: "Update Service",
          method: "PATCH",
          url: "{{baseUrl}}/services/{{serviceId}}",
          useAuth: true,
          body: {
            defaultDurationMinutes: 45,
            feeCents: 50000,
          },
        }),
      ],
    },
    {
      name: "Practitioners",
      item: [
        item({
          name: "List Practitioners",
          method: "GET",
          url: "{{baseUrl}}/practitioners",
          useAuth: true,
        }),
        item({
          name: "Create Practitioner",
          method: "POST",
          url: "{{baseUrl}}/practitioners",
          useAuth: true,
          body: {
            title: "Dr",
            firstName: "Lerato",
            lastName: "Mokoena",
            email: "lerato.mokoena@drzelda.local",
            phone: "0712345678",
            profession: "Dentist",
            specialization: "General Dentistry",
            practiceNumber: "DENT-001",
            isVisiting: false,
            isActive: true,
            workingHours: {
              monday: {
                start: "09:00",
                end: "16:00",
              },
            },
          },
          tests: saveIdTest("json?.data?.practitioner?.id", "practitionerId"),
        }),
        item({
          name: "Assign Practitioner To Service",
          method: "POST",
          url: "{{baseUrl}}/services/{{serviceId}}/practitioners/{{practitionerId}}",
          useAuth: true,
        }),
        item({
          name: "Get Practitioner",
          method: "GET",
          url: "{{baseUrl}}/practitioners/{{practitionerId}}",
          useAuth: true,
        }),
      ],
    },
    {
      name: "Patients",
      item: [
        item({
          name: "Create Patient",
          method: "POST",
          url: "{{baseUrl}}/patients",
          useAuth: true,
          body: {
            firstName: "Thabo",
            lastName: "Mokoena",
            idNumber: "9001015800081",
            dateOfBirth: "1990-01-01",
            gender: "MALE",
            phone: "0712345678",
            email: "thabo.mokoena@example.com",
            address: "Nkowankowa, Limpopo",
            emergencyContactName: "Nomsa Mokoena",
            emergencyContactPhone: "0723456789",
            medicalAidName: "Discovery Health",
            medicalAidNumber: "DISC-123456",
            administrativeNotes: "Prefers morning appointments.",
          },
          tests: saveIdTest("json?.data?.patient?.id", "patientId"),
        }),
        item({
          name: "List Patients",
          method: "GET",
          url: "{{baseUrl}}/patients",
          useAuth: true,
        }),
        item({
          name: "Search Patients",
          method: "GET",
          url: "{{baseUrl}}/patients?search=Thabo",
          useAuth: true,
        }),
        item({
          name: "Get Patient",
          method: "GET",
          url: "{{baseUrl}}/patients/{{patientId}}",
          useAuth: true,
        }),
        item({
          name: "Update Patient",
          method: "PATCH",
          url: "{{baseUrl}}/patients/{{patientId}}",
          useAuth: true,
          body: {
            phone: "0799999999",
            administrativeNotes:
              "Updated contact number. Patient prefers WhatsApp reminders.",
          },
        }),
      ],
    },
    {
      name: "Appointments",
      item: [
        item({
          name: "Create Appointment",
          method: "POST",
          url: "{{baseUrl}}/appointments",
          useAuth: true,
          body: {
            patientId: "{{patientId}}",
            serviceId: "{{serviceId}}",
            practitionerId: "{{practitionerId}}",
            startAt: "2026-06-22T09:00:00.000Z",
            durationMinutes: 30,
            status: "CONFIRMED",
            reason: "General consultation",
            internalNotes: "First booking created from Postman.",
          },
          tests: saveIdTest("json?.data?.appointment?.id", "appointmentId"),
        }),
        item({
          name: "List Appointments",
          method: "GET",
          url: "{{baseUrl}}/appointments",
          useAuth: true,
        }),
        item({
          name: "Today Appointments",
          method: "GET",
          url: "{{baseUrl}}/appointments/today",
          useAuth: true,
        }),
        item({
          name: "Reception Queue",
          method: "GET",
          url: "{{baseUrl}}/appointments/queue",
          useAuth: true,
        }),
        item({
          name: "Check In",
          method: "PATCH",
          url: "{{baseUrl}}/appointments/{{appointmentId}}/check-in",
          useAuth: true,
          body: {
            internalNotes: "Patient arrived at reception.",
          },
        }),
        item({
          name: "Start Consultation",
          method: "PATCH",
          url: "{{baseUrl}}/appointments/{{appointmentId}}/start-consultation",
          useAuth: true,
          body: {
            internalNotes: "Patient entered consultation room.",
          },
        }),
      ],
    },
    {
      name: "Encounters",
      item: [
        item({
          name: "Create Encounter",
          method: "POST",
          url: "{{baseUrl}}/encounters",
          useAuth: true,
          body: {
            appointmentId: "{{appointmentId}}",
            chiefComplaint: "Headache and fatigue for two days.",
            clinicalNotes:
              "Patient reports mild headache, no fever, no chest pain.",
            assessment: "Likely viral illness. Monitor symptoms.",
            treatmentPlan:
              "Rest, hydration, symptomatic treatment. Return if symptoms worsen.",
            privateNotes: "Patient seemed anxious and requested reassurance.",
            followUpDate: "2026-06-29T08:00:00.000Z",
          },
          tests: saveIdTest("json?.data?.encounter?.id", "encounterId"),
        }),
        item({
          name: "List Encounters",
          method: "GET",
          url: "{{baseUrl}}/encounters",
          useAuth: true,
        }),
        item({
          name: "Get Encounter",
          method: "GET",
          url: "{{baseUrl}}/encounters/{{encounterId}}",
          useAuth: true,
        }),
        item({
          name: "Complete Encounter",
          method: "PATCH",
          url: "{{baseUrl}}/encounters/{{encounterId}}/complete",
          useAuth: true,
          body: {
            assessment: "Mild viral illness.",
            treatmentPlan: "Rest, fluids, and return if symptoms worsen.",
          },
        }),
      ],
    },
    {
      name: "Payments",
      item: [
        item({
          name: "Create Payment",
          method: "POST",
          url: "{{baseUrl}}/payments",
          useAuth: true,
          body: {
            patientId: "{{patientId}}",
            appointmentId: "{{appointmentId}}",
            amountCents: 45000,
            amountPaidCents: 0,
            notes: "General consultation fee.",
          },
          tests: saveIdTest("json?.data?.payment?.id", "paymentId"),
        }),
        item({
          name: "Record Payment",
          method: "PATCH",
          url: "{{baseUrl}}/payments/{{paymentId}}/record-payment",
          useAuth: true,
          body: {
            amountReceivedCents: 45000,
            method: "CARD",
            notes: "Patient paid by card.",
          },
        }),
        item({
          name: "List Payments",
          method: "GET",
          url: "{{baseUrl}}/payments",
          useAuth: true,
        }),
        item({
          name: "Daily Payment Report",
          method: "GET",
          url: "{{baseUrl}}/payments/reports/daily",
          useAuth: true,
        }),
      ],
    },
    {
      name: "Follow-ups",
      item: [
        item({
          name: "Create Follow-up",
          method: "POST",
          url: "{{baseUrl}}/follow-ups",
          useAuth: true,
          body: {
            patientId: "{{patientId}}",
            practitionerId: "{{practitionerId}}",
            appointmentId: "{{appointmentId}}",
            encounterId: "{{encounterId}}",
            dueAt: "2026-06-29T08:00:00.000Z",
            reason: "Review symptoms after consultation.",
            notes: "Patient should return if symptoms continue.",
            status: "OPEN",
          },
          tests: saveIdTest("json?.data?.followUp?.id", "followUpId"),
        }),
        item({
          name: "List Follow-ups",
          method: "GET",
          url: "{{baseUrl}}/follow-ups",
          useAuth: true,
        }),
        item({
          name: "Due Follow-ups",
          method: "GET",
          url: "{{baseUrl}}/follow-ups/due",
          useAuth: true,
        }),
        item({
          name: "Create Follow-up Reminder",
          method: "POST",
          url: "{{baseUrl}}/follow-ups/{{followUpId}}/reminder",
          useAuth: true,
          body: {
            channel: "SYSTEM",
            subject: "Follow-up due",
            body: "Patient follow-up is due. Reception should contact the patient.",
          },
        }),
      ],
    },
    {
      name: "Documents",
      item: [
        item({
          name: "Create Document By URL",
          method: "POST",
          url: "{{baseUrl}}/documents",
          useAuth: true,
          body: {
            patientId: "{{patientId}}",
            encounterId: "{{encounterId}}",
            fileName: "treatment-consent.pdf",
            fileUrl: "/uploads/documents/treatment-consent.pdf",
            mimeType: "application/pdf",
            sizeBytes: 120000,
            documentType: "Treatment Consent",
            visibility: "SERVICE_TEAM",
          },
          tests: saveIdTest("json?.data?.document?.id", "documentId"),
        }),
        item({
          name: "List Documents",
          method: "GET",
          url: "{{baseUrl}}/documents",
          useAuth: true,
        }),
        item({
          name: "Archive Document",
          method: "PATCH",
          url: "{{baseUrl}}/documents/{{documentId}}/archive",
          useAuth: true,
        }),
      ],
    },
    {
      name: "Consents",
      item: [
        item({
          name: "Create Consent",
          method: "POST",
          url: "{{baseUrl}}/consents",
          useAuth: true,
          body: {
            patientId: "{{patientId}}",
            appointmentId: "{{appointmentId}}",
            type: "TREATMENT",
            status: "GIVEN",
            guardianName: "Nomsa Mokoena",
            notes: "Patient gave consent for treatment.",
          },
          tests: saveIdTest("json?.data?.consent?.id", "consentId"),
        }),
        item({
          name: "List Consents",
          method: "GET",
          url: "{{baseUrl}}/consents",
          useAuth: true,
        }),
        item({
          name: "Revoke Consent",
          method: "PATCH",
          url: "{{baseUrl}}/consents/{{consentId}}/revoke",
          useAuth: true,
          body: {
            notes: "Consent revoked by patient.",
          },
        }),
      ],
    },
    {
      name: "Dashboard",
      item: [
        item({
          name: "Dashboard Overview",
          method: "GET",
          url: "{{baseUrl}}/dashboard/overview",
          useAuth: true,
        }),
        item({
          name: "Dashboard Today",
          method: "GET",
          url: "{{baseUrl}}/dashboard/today",
          useAuth: true,
        }),
      ],
    },
    {
      name: "Reports",
      item: [
        item({
          name: "Appointment Report",
          method: "GET",
          url: "{{baseUrl}}/reports/appointments",
          useAuth: true,
        }),
        item({
          name: "Payment Report",
          method: "GET",
          url: "{{baseUrl}}/reports/payments",
          useAuth: true,
        }),
        item({
          name: "Service Report",
          method: "GET",
          url: "{{baseUrl}}/reports/services",
          useAuth: true,
        }),
        item({
          name: "Practitioner Report",
          method: "GET",
          url: "{{baseUrl}}/reports/practitioners",
          useAuth: true,
        }),
        item({
          name: "Follow-up Report",
          method: "GET",
          url: "{{baseUrl}}/reports/follow-ups",
          useAuth: true,
        }),
      ],
    },
  ],
};

const environment = {
  name: "Dr Zelda Local",
  values: [
    {
      key: "baseUrl",
      value: "http://localhost:5055/api/v1",
      type: "default",
      enabled: true,
    },
    {
      key: "accessToken",
      value: "",
      type: "secret",
      enabled: true,
    },
    {
      key: "patientId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "serviceId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "practitionerId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "appointmentId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "encounterId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "paymentId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "followUpId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "documentId",
      value: "",
      type: "default",
      enabled: true,
    },
    {
      key: "consentId",
      value: "",
      type: "default",
      enabled: true,
    },
  ],
  _postman_variable_scope: "environment",
  _postman_exported_using: "Dr Zelda API Generator",
};

fs.writeFileSync(
  path.join(postmanDir, "dr-zelda-api.postman_collection.json"),
  JSON.stringify(collection, null, 2),
);

fs.writeFileSync(
  path.join(postmanDir, "dr-zelda-api.local.postman_environment.json"),
  JSON.stringify(environment, null, 2),
);

console.log("✅ Postman collection generated");
console.log("postman/dr-zelda-api.postman_collection.json");
console.log("postman/dr-zelda-api.local.postman_environment.json");
