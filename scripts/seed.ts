import "server-only";

import { randomUUID } from "node:crypto";

import { adminAuth, adminDb } from "@/lib/firebase/admin";

type SeedUser = {
  uid: string;
  email: string;
  role: "CONVENER" | "DEPUTY_CONVENER" | "ASSIGNMENT_TEAM" | "CR" | "GENERAL" | "COMPANY_MANAGER";
};

const seedUsers: SeedUser[] = [
  { uid: "seed-convener", email: "convener@example.com", role: "CONVENER" },
  { uid: "seed-deputy", email: "deputy@example.com", role: "DEPUTY_CONVENER" },
  { uid: "seed-assignment", email: "assignment@example.com", role: "ASSIGNMENT_TEAM" },
  { uid: "seed-cr", email: "cr@example.com", role: "CR" }
  , { uid: "seed-company-manager", email: "company-manager@example.com", role: "COMPANY_MANAGER" }
];

async function ensureUserClaims(users: SeedUser[]): Promise<void> {
  const shouldSetClaims = process.env.SEED_SET_CUSTOM_CLAIMS === "true";
  if (!shouldSetClaims) return;

  for (const user of users) {
    try {
      await adminAuth.getUser(user.uid);
      await adminAuth.setCustomUserClaims(user.uid, { role: user.role });
    } catch {
      // The account may not exist in non-prod environments; skip silently.
    }
  }
}

async function seedSeason(): Promise<string> {
  const seasonId = process.env.SEED_SEASON_ID ?? "2025-26";

  await adminDb.collection("seasons").doc(seasonId).set(
    {
      season_id: seasonId,
      name: "Placement Season 2025-26",
      type: "BOTH",
      status: "PRE_SEASON",
      master_columns: ["student_id", "name", "branch", "programme", "cgpa"],
      student_id_column: "student_id",
      master_locked: false,
      created_by: "seed-convener",
      created_at: new Date()
    },
    { merge: true }
  );

  return seasonId;
}

async function seedStudents(seasonId: string): Promise<void> {
  const students = [
    {
      student_id: "23BCS001",
      data: { student_id: "23BCS001", name: "Aarav Shah", branch: "CSE", programme: "BTech", cgpa: 8.7 }
    },
    {
      student_id: "23ICT014",
      data: {
        student_id: "23ICT014",
        name: "Diya Mehta",
        branch: "ICT",
        programme: "BTech",
        cgpa: 9.1
      }
    }
  ];

  const batch = adminDb.batch();

  for (const student of students) {
    batch.set(
      adminDb.collection("students").doc(student.student_id),
      {
        student_id: student.student_id,
        season_id: seasonId,
        data: student.data,
        placement_status: "UNPLACED",
        companies_applied: [],
        status_overrides: [],
        created_at: new Date(),
        updated_at: new Date()
      },
      { merge: true }
    );
  }

  await batch.commit();
}

async function seedCompanies(seasonId: string): Promise<void> {
  const companies: Array<{
    company_id: string;
    name: string;
    sector: string;
    offer_type: string;
    ctc_min_lpa: number;
    ctc_max_lpa?: number;
    eligible_branches: string[];
    minimum_cgpa: number;
    assigned_crs: string[];
  }> = [
    {
      company_id: "seed-company-acme",
      name: "Acme Tech",
      sector: "Software",
      offer_type: "J",
      ctc_min_lpa: 12,
      ctc_max_lpa: 14,
      eligible_branches: ["CSE", "ICT"],
      minimum_cgpa: 7,
      assigned_crs: ["seed-cr"]
    },
    {
      company_id: "seed-company-beta",
      name: "Beta Systems",
      sector: "Consulting",
      offer_type: "SI",
      ctc_min_lpa: 8,
      eligible_branches: ["CSE"],
      minimum_cgpa: 6.5,
      assigned_crs: ["seed-cr"]
    }
  ];

  const batch = adminDb.batch();

  for (const company of companies) {
    const effective =
      typeof company.ctc_max_lpa === "number"
        ? (company.ctc_min_lpa + company.ctc_max_lpa) / 2
        : company.ctc_min_lpa;

    batch.set(
      adminDb.collection("companies").doc(company.company_id),
      {
        ...company,
        season_id: seasonId,
        effective_ctc_lpa: effective,
        category: effective >= 10 ? "CAT_I" : "CAT_II",
        status: "ACTIVE",
        created_by: "seed-assignment",
        created_at: new Date(),
        updated_at: new Date()
      },
      { merge: true }
    );
  }

  await batch.commit();
}

async function seedActivityLog(seasonId: string): Promise<void> {
  await adminDb.collection("activity_log").doc(`seed-${randomUUID()}`).set({
    log_id: `seed-${randomUUID()}`,
    actor_uid: "seed-convener",
    actor_email: "convener@example.com",
    actor_role: "CONVENER",
    action_type: "ACCOUNT_CREATED",
    entity_type: "account",
    entity_id: "seed-init",
    season_id: seasonId,
    description: "Initial seed data inserted",
    metadata: { source: "scripts/seed.ts" },
    created_at: new Date()
  });
}

async function runSeed(): Promise<void> {
  await ensureUserClaims(seedUsers);
  const seasonId = await seedSeason();
  await seedStudents(seasonId);
  await seedCompanies(seasonId);
  await seedActivityLog(seasonId);
  console.log(`Seed complete for season ${seasonId}`);
}

void runSeed().catch((error) => {
  console.error("Seed failed", error);
  process.exitCode = 1;
});
