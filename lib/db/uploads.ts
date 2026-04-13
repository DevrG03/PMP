import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { CsvUpload, UnresolvedId } from "@/types";
import type { UnresolvedStatus } from "@/types/enums";

const uploadsCol = adminDb.collection("csv_uploads");
const unresolvedCol = adminDb.collection("unresolved_ids");

function toUpload(id: string, data: FirebaseFirestore.DocumentData): CsvUpload {
  return {
    upload_id: data.upload_id ?? id,
    season_id: data.season_id,
    company_id: data.company_id,
    round_id: data.round_id,
    upload_type: data.upload_type,
    source_label: data.source_label,
    id_column: data.id_column,
    file_name: data.file_name,
    uploaded_by: data.uploaded_by,
    uploaded_at: (data.uploaded_at as Timestamp).toDate(),
    total_rows: data.total_rows,
    matched_count: data.matched_count,
    unresolved_count: data.unresolved_count,
    status: data.status,
    preview_snapshot_path: data.preview_snapshot_path,
    committed_at: data.committed_at ? (data.committed_at as Timestamp).toDate() : undefined
  };
}

function toUnresolved(id: string, data: FirebaseFirestore.DocumentData): UnresolvedId {
  return {
    unresolved_id: data.unresolved_id ?? id,
    student_id_raw: data.student_id_raw,
    upload_id: data.upload_id,
    upload_type: data.upload_type,
    company_id: data.company_id,
    round_id: data.round_id,
    season_id: data.season_id,
    status: data.status,
    row_data: data.row_data,
    resolved_to_student_id: data.resolved_to_student_id,
    resolution_reason: data.resolution_reason,
    resolved_by: data.resolved_by,
    resolved_at: data.resolved_at ? (data.resolved_at as Timestamp).toDate() : undefined,
    created_at: (data.created_at as Timestamp).toDate()
  };
}

export async function createUploadPreview(input: {
  season_id: string;
  company_id?: string;
  round_id?: string;
  upload_type: CsvUpload["upload_type"];
  source_label?: string;
  id_column: string;
  file_name: string;
  uploaded_by: string;
  total_rows: number;
  matched_count: number;
  unresolved_count: number;
  preview_snapshot_path?: string;
}): Promise<CsvUpload> {
  const ref = uploadsCol.doc();

  await ref.set({
    upload_id: ref.id,
    season_id: input.season_id,
    company_id: input.company_id,
    round_id: input.round_id,
    upload_type: input.upload_type,
    source_label: input.source_label,
    id_column: input.id_column,
    file_name: input.file_name,
    uploaded_by: input.uploaded_by,
    uploaded_at: FieldValue.serverTimestamp(),
    total_rows: input.total_rows,
    matched_count: input.matched_count,
    unresolved_count: input.unresolved_count,
    status: "PREVIEW",
    preview_snapshot_path: input.preview_snapshot_path
  });

  const doc = await ref.get();
  return toUpload(doc.id, doc.data()!);
}

export async function commitUpload(uploadId: string): Promise<void> {
  await uploadsCol.doc(uploadId).update({
    status: "COMMITTED",
    committed_at: FieldValue.serverTimestamp()
  });
}

export async function cancelUpload(uploadId: string): Promise<void> {
  await uploadsCol.doc(uploadId).update({
    status: "CANCELLED"
  });
}

export async function listUploadsBySeason(seasonId: string): Promise<CsvUpload[]> {
  const snapshot = await uploadsCol.where("season_id", "==", seasonId).orderBy("uploaded_at", "desc").get();
  return snapshot.docs.map((doc) => toUpload(doc.id, doc.data()));
}

export async function addUnresolvedId(input: {
  student_id_raw: string;
  upload_id: string;
  upload_type: UnresolvedId["upload_type"];
  company_id?: string;
  round_id?: string;
  season_id: string;
  row_data?: UnresolvedId["row_data"];
}): Promise<UnresolvedId> {
  const ref = unresolvedCol.doc();

  await ref.set({
    unresolved_id: ref.id,
    student_id_raw: input.student_id_raw,
    upload_id: input.upload_id,
    upload_type: input.upload_type,
    company_id: input.company_id,
    round_id: input.round_id,
    season_id: input.season_id,
    status: "PENDING",
    row_data: input.row_data,
    created_at: FieldValue.serverTimestamp()
  });

  const doc = await ref.get();
  return toUnresolved(doc.id, doc.data()!);
}

export async function listPendingUnresolvedBySeason(seasonId: string): Promise<UnresolvedId[]> {
  const snapshot = await unresolvedCol
    .where("season_id", "==", seasonId)
    .where("status", "==", "PENDING")
    .get();

  return snapshot.docs
    .map((doc) => toUnresolved(doc.id, doc.data()))
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
}

export async function resolveUnresolvedId(input: {
  unresolved_id: string;
  status: Exclude<UnresolvedStatus, "PENDING">;
  resolved_by: string;
  resolved_to_student_id?: string;
  resolution_reason: string;
}): Promise<void> {
  await unresolvedCol.doc(input.unresolved_id).update({
    status: input.status,
    resolved_by: input.resolved_by,
    resolved_to_student_id: input.resolved_to_student_id,
    resolution_reason: input.resolution_reason,
    resolved_at: FieldValue.serverTimestamp()
  });
}
