import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Student } from "@/types";
import type { StudentPlacementStatus } from "@/types/enums";

const studentsCol = adminDb.collection("students");

function toStudent(id: string, data: FirebaseFirestore.DocumentData): Student {
  return {
    student_id: data.student_id ?? id,
    season_id: data.season_id,
    data: data.data ?? {},
    source_file: data.source_file,
    placement_status: data.placement_status,
    standing_offer: data.standing_offer,
    companies_applied: data.companies_applied ?? [],
    status_overrides: (data.status_overrides ?? []).map((row: any) => ({
      ...row,
      changed_at: (row.changed_at as Timestamp).toDate()
    })),
    disciplinary_ban_remaining_companies: data.disciplinary_ban_remaining_companies ?? 0,
    disciplinary_ban_history: data.disciplinary_ban_history ?? [],
    disciplinary_actions: (data.disciplinary_actions ?? []).map((row: any) => ({
      ...row,
      created_at: (row.created_at as Timestamp).toDate()
    })),
    created_at: (data.created_at as Timestamp).toDate(),
    updated_at: (data.updated_at as Timestamp).toDate()
  };
}

export async function getStudentById(studentId: string): Promise<Student | null> {
  const doc = await studentsCol.doc(studentId).get();
  if (!doc.exists) return null;
  return toStudent(doc.id, doc.data()!);
}

export async function listStudentsBySeason(seasonId: string): Promise<Student[]> {
  const snapshot = await studentsCol.where("season_id", "==", seasonId).get();
  return snapshot.docs.map((doc) => toStudent(doc.id, doc.data()));
}

export async function createStudent(input: {
  student_id: string;
  season_id: string;
  data: Student["data"];
  source_file?: string;
  placement_status?: StudentPlacementStatus;
}): Promise<Student> {
  await studentsCol.doc(input.student_id).set({
    student_id: input.student_id,
    season_id: input.season_id,
    data: input.data,
    source_file: input.source_file,
    placement_status: input.placement_status ?? "UNPLACED",
    companies_applied: [],
    status_overrides: [],
    disciplinary_ban_remaining_companies: 0,
    disciplinary_ban_history: [],
    disciplinary_actions: [],
    created_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp()
  });

  const created = await getStudentById(input.student_id);
  if (!created) throw new Error("Failed to create student");
  return created;
}

export async function updateStudentData(
  studentId: string,
  patch: Partial<Student["data"]>
): Promise<void> {
  await studentsCol.doc(studentId).update({
    data: patch,
    updated_at: FieldValue.serverTimestamp()
  });
}

export async function overrideStudentStatus(input: {
  student_id: string;
  actor_uid: string;
  reason: string;
  to_status: StudentPlacementStatus;
  standing_offer?: Student["standing_offer"];
}): Promise<void> {
  const ref = studentsCol.doc(input.student_id);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new Error("Student not found");

    const data = snap.data()!;
    const fromStatus = data.placement_status as StudentPlacementStatus;
    const statusOverride = {
      changed_by: input.actor_uid,
      from_status: fromStatus,
      to_status: input.to_status,
      reason: input.reason,
      changed_at: FieldValue.serverTimestamp()
    };

    const updatePatch: Record<string, unknown> = {
      placement_status: input.to_status,
      updated_at: FieldValue.serverTimestamp(),
      status_overrides: FieldValue.arrayUnion(statusOverride)
    };

    if (input.standing_offer) {
      updatePatch.standing_offer = input.standing_offer;
    }

    tx.update(ref, updatePatch);
  });
}
