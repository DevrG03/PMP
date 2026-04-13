import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Company } from "@/types";

const companiesCol = adminDb.collection("companies");

function safeToDate(value: unknown): Date {
  return value instanceof Timestamp ? value.toDate() : new Date();
}

function toCompany(id: string, data: FirebaseFirestore.DocumentData): Company {
  return {
    company_id: data.company_id ?? id,
    season_id: data.season_id,
    name: data.name,
    sector: data.sector,
    website: data.website,
    ctc_min_lpa: data.ctc_min_lpa,
    ctc_max_lpa: data.ctc_max_lpa,
    effective_ctc_lpa: data.effective_ctc_lpa,
    offer_type: data.offer_type,
    category: data.category,
    eligible_branches: data.eligible_branches ?? [],
    minimum_cgpa: data.minimum_cgpa,
    assigned_crs: data.assigned_crs ?? [],
    status: data.status,
    created_by: data.created_by,
    created_at: safeToDate(data.created_at),
    updated_at: safeToDate(data.updated_at)
  };
}

function computeEffectiveCtc(ctcMinLpa: number, ctcMaxLpa?: number): number {
  if (typeof ctcMaxLpa !== "number") return ctcMinLpa;
  return (ctcMinLpa + ctcMaxLpa) / 2;
}

export async function getCompanyById(companyId: string): Promise<Company | null> {
  const doc = await companiesCol.doc(companyId).get();
  if (!doc.exists) return null;
  return toCompany(doc.id, doc.data()!);
}

export async function listCompaniesBySeason(seasonId: string): Promise<Company[]> {
  const snapshot = await companiesCol.where("season_id", "==", seasonId).get();
  return snapshot.docs.map((doc) => toCompany(doc.id, doc.data()));
}

export async function listCompaniesForCr(seasonId: string, crUid: string): Promise<Company[]> {
  const snapshot = await companiesCol
    .where("season_id", "==", seasonId)
    .where("assigned_crs", "array-contains", crUid)
    .get();

  return snapshot.docs.map((doc) => toCompany(doc.id, doc.data()));
}

export async function createCompany(input: {
  season_id: string;
  name: string;
  sector: string;
  website?: string;
  ctc_min_lpa: number;
  ctc_max_lpa?: number;
  offer_type: Company["offer_type"];
  eligible_branches: string[];
  minimum_cgpa: number;
  assigned_crs: string[];
  created_by: string;
}): Promise<Company> {
  const ref = companiesCol.doc();
  const effective = computeEffectiveCtc(input.ctc_min_lpa, input.ctc_max_lpa);

  await ref.set({
    company_id: ref.id,
    season_id: input.season_id,
    name: input.name,
    sector: input.sector,
    website: input.website,
    ctc_min_lpa: input.ctc_min_lpa,
    ctc_max_lpa: input.ctc_max_lpa,
    effective_ctc_lpa: effective,
    offer_type: input.offer_type,
    category: effective >= 10 ? "CAT_I" : "CAT_II",
    eligible_branches: input.eligible_branches,
    minimum_cgpa: input.minimum_cgpa,
    assigned_crs: input.assigned_crs,
    status: "ACTIVE",
    created_by: input.created_by,
    created_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp()
  });

  const created = await getCompanyById(ref.id);
  if (!created) throw new Error("Failed to create company");
  return created;
}

export async function updateCompany(companyId: string, patch: Partial<Company>): Promise<void> {
  await companiesCol.doc(companyId).update({
    ...patch,
    updated_at: FieldValue.serverTimestamp()
  });
}
