import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Application } from "@/types";

const applicationsCol = adminDb.collection("applications");

function toApplication(id: string, data: FirebaseFirestore.DocumentData): Application {
  return {
    app_id: data.app_id ?? id,
    student_id: data.student_id,
    company_id: data.company_id,
    season_id: data.season_id,
    status: data.status,
    current_round: data.current_round,
    round_history: (data.round_history ?? []).map((row: any) => ({
      ...row,
      processed_at: (row.processed_at as Timestamp).toDate()
    })),
    registered_at: (data.registered_at as Timestamp).toDate(),
    updated_at: (data.updated_at as Timestamp).toDate()
  };
}

function appId(studentId: string, companyId: string): string {
  return `${studentId}_${companyId}`;
}

export async function getApplication(studentId: string, companyId: string): Promise<Application | null> {
  const doc = await applicationsCol.doc(appId(studentId, companyId)).get();
  if (!doc.exists) return null;
  return toApplication(doc.id, doc.data()!);
}

export async function listApplicationsByCompany(companyId: string): Promise<Application[]> {
  const snapshot = await applicationsCol.where("company_id", "==", companyId).get();
  return snapshot.docs.map((doc) => toApplication(doc.id, doc.data()));
}

export async function listApplicationsByStudent(studentId: string): Promise<Application[]> {
  const snapshot = await applicationsCol.where("student_id", "==", studentId).get();
  return snapshot.docs.map((doc) => toApplication(doc.id, doc.data()));
}

export async function upsertRegistration(input: {
  student_id: string;
  company_id: string;
  season_id: string;
}): Promise<void> {
  const ref = applicationsCol.doc(appId(input.student_id, input.company_id));

  await ref.set(
    {
      app_id: ref.id,
      student_id: input.student_id,
      company_id: input.company_id,
      season_id: input.season_id,
      status: "REGISTERED",
      current_round: 1,
      round_history: [],
      registered_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
}

export async function updateApplicationStatus(input: {
  student_id: string;
  company_id: string;
  status: Application["status"];
  current_round: number;
  history?: Application["round_history"][number];
}): Promise<void> {
  const ref = applicationsCol.doc(appId(input.student_id, input.company_id));

  const patch: Record<string, unknown> = {
    status: input.status,
    current_round: input.current_round,
    updated_at: FieldValue.serverTimestamp()
  };

  if (input.history) {
    patch.round_history = FieldValue.arrayUnion({
      ...input.history,
      processed_at: FieldValue.serverTimestamp()
    });
  }

  await ref.update(patch);
}
