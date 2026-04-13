import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { parseCsvText, selectIdColumn } from "@/lib/csv/parser";
import { listApplicationsByCompany } from "@/lib/db/applications";
import { listStudentsBySeason } from "@/lib/db/students";
import { createUploadPreview } from "@/lib/db/uploads";
import { adminDb } from "@/lib/firebase/admin";
import {
  computeStatusChanges,
  normalizeId,
  type StatusEngineRow,
  type SupportedUploadType
} from "@/lib/status-engine";
import type { ApplicationStatus, UploadType } from "@/types/enums";

const previewSnapshotsCol = adminDb.collection("csv_upload_snapshots");

type Scalar = string | number | boolean | null;

type PreviewInput = {
  season_id: string;
  company_id: string;
  round_id?: string;
  upload_type: SupportedUploadType;
  source_label?: string;
  id_column?: string;
  file_name: string;
  uploaded_by: string;
  csv_text: string;
};

export type PreviewResult = {
  upload_id: string;
  matched: ReturnType<typeof computeStatusChanges>["matched"];
  unresolved: ReturnType<typeof computeStatusChanges>["unresolved"];
  will_reject: ReturnType<typeof computeStatusChanges>["will_reject"];
  counts: ReturnType<typeof computeStatusChanges>["counts"];
};

function toSerializableRow(row: Record<string, string>): Record<string, Scalar> {
  const out: Record<string, Scalar> = {};

  Object.entries(row).forEach(([key, value]) => {
    out[key] = value;
  });

  return out;
}

export async function buildUploadPreview(input: PreviewInput): Promise<PreviewResult> {
  const parsed = parseCsvText(input.csv_text);

  if (parsed.errors.length > 0) {
    throw new Error(`CSV parse failed: ${parsed.errors.join("; ")}`);
  }

  const idColumn = selectIdColumn(parsed.headers, input.id_column);
  const rows: StatusEngineRow[] = parsed.rows.map((row, index) => ({
    row_number: index + 2,
    student_id_raw: row[idColumn] ?? "",
    row_data: toSerializableRow(row)
  }));

  const [students, applications] = await Promise.all([
    listStudentsBySeason(input.season_id),
    listApplicationsByCompany(input.company_id)
  ]);

  const studentsByNormalizedId = Object.fromEntries(
    students.map((student) => [normalizeId(student.student_id), student])
  );

  const applicationsByStudentId = Object.fromEntries(
    applications.map((application) => [application.student_id, application])
  );

  const computed = computeStatusChanges({
    upload_type: input.upload_type,
    company_id: input.company_id,
    rows,
    students_by_normalized_id: studentsByNormalizedId,
    applications_by_student_id: applicationsByStudentId
  });

  const upload = await createUploadPreview({
    season_id: input.season_id,
    company_id: input.company_id,
    round_id: input.round_id,
    upload_type: input.upload_type,
    source_label: input.source_label,
    id_column: idColumn,
    file_name: input.file_name,
    uploaded_by: input.uploaded_by,
    total_rows: computed.counts.total_rows,
    matched_count: computed.counts.matched,
    unresolved_count: computed.counts.unresolved,
    preview_snapshot_path: `csv_upload_snapshots/${input.season_id}`
  });

  await previewSnapshotsCol.doc(upload.upload_id).set({
    upload_id: upload.upload_id,
    season_id: input.season_id,
    company_id: input.company_id,
    round_id: input.round_id,
    upload_type: input.upload_type,
    id_column: idColumn,
    matched: computed.matched,
    unresolved: computed.unresolved,
    will_reject: computed.will_reject,
    rows,
    created_at: FieldValue.serverTimestamp()
  });

  return {
    upload_id: upload.upload_id,
    matched: computed.matched,
    unresolved: computed.unresolved,
    will_reject: computed.will_reject,
    counts: computed.counts
  };
}

function timestampToDate(value: unknown): Date {
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  return new Date();
}

function isPreviewUpload(data: FirebaseFirestore.DocumentData): data is {
  status: "PREVIEW";
  season_id: string;
  company_id?: string;
  round_id?: string;
  upload_type: UploadType;
} {
  return data.status === "PREVIEW" && typeof data.season_id === "string";
}

export async function commitUploadPreview(input: {
  upload_id: string;
  actor_uid: string;
  actor_email: string;
  actor_role: string;
}): Promise<{ applied: number; unresolved_created: number }> {
  const uploadsCol = adminDb.collection("csv_uploads");
  const unresolvedCol = adminDb.collection("unresolved_ids");
  const studentsCol = adminDb.collection("students");
  const applicationsCol = adminDb.collection("applications");
  const activityCol = adminDb.collection("activity_log");

  let applied = 0;
  let unresolvedCreated = 0;

  await adminDb.runTransaction(async (tx) => {
    const uploadRef = uploadsCol.doc(input.upload_id);
    const snapshotRef = previewSnapshotsCol.doc(input.upload_id);

    const [uploadSnap, snapshotSnap] = await Promise.all([tx.get(uploadRef), tx.get(snapshotRef)]);

    if (!uploadSnap.exists) {
      throw new Error("Upload not found");
    }

    if (!snapshotSnap.exists) {
      throw new Error("Upload preview snapshot not found");
    }

    const uploadData = uploadSnap.data();
    const snapshotData = snapshotSnap.data();

    if (!uploadData || !isPreviewUpload(uploadData)) {
      throw new Error("Upload is not in PREVIEW state");
    }

    const matched = (snapshotData?.matched ?? []) as Array<{
      student_id: string;
      student_status_after: string;
      application_after: { status: ApplicationStatus; current_round: number };
      add_company_to_student: boolean;
    }>;

    const unresolved = (snapshotData?.unresolved ?? []) as Array<{
      student_id_raw: string;
      row_data?: Record<string, Scalar>;
    }>;

    const willReject = (snapshotData?.will_reject ?? []) as Array<{
      reason?: string;
      student_id?: string;
    }>;

    const studentIdsToRead = new Set<string>();
    matched.forEach((change) => {
      studentIdsToRead.add(change.student_id);
    });

    willReject.forEach((row) => {
      if (row.reason === "DISCIPLINARY_BAN" && row.student_id) {
        studentIdsToRead.add(row.student_id);
      }
    });

    const studentRefsById = new Map<string, FirebaseFirestore.DocumentReference>();
    studentIdsToRead.forEach((studentId) => {
      studentRefsById.set(studentId, studentsCol.doc(studentId));
    });

    const appRefsById = new Map<string, FirebaseFirestore.DocumentReference>();
    if (uploadData.company_id) {
      matched.forEach((change) => {
        const appRef = applicationsCol.doc(`${change.student_id}_${uploadData.company_id}`);
        appRefsById.set(appRef.id, appRef);
      });
    }

    const studentRefs = Array.from(studentRefsById.values());
    const appRefs = Array.from(appRefsById.values());

    const [studentSnaps, appSnaps] = await Promise.all([
      studentRefs.length > 0 ? tx.getAll(...studentRefs) : Promise.resolve([]),
      appRefs.length > 0 ? tx.getAll(...appRefs) : Promise.resolve([])
    ]);

    const studentSnapById = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    studentSnaps.forEach((snap) => {
      studentSnapById.set(snap.id, snap);
    });

    const appSnapById = new Map<string, FirebaseFirestore.DocumentSnapshot>();
    appSnaps.forEach((snap) => {
      appSnapById.set(snap.id, snap);
    });

    const disciplinaryStateByStudentId = new Map<
      string,
      { remaining: number; history: Set<string> }
    >();

    willReject.forEach((row) => {
      if (row.reason !== "DISCIPLINARY_BAN" || !row.student_id) {
        return;
      }

      const studentSnap = studentSnapById.get(row.student_id);
      if (!studentSnap?.exists) {
        return;
      }

      const studentData = studentSnap.data() ?? {};
      disciplinaryStateByStudentId.set(row.student_id, {
        remaining: Math.max(0, Number(studentData.disciplinary_ban_remaining_companies ?? 0)),
        history: new Set(
          ((studentData.disciplinary_ban_history ?? []) as string[]).map((companyId) =>
            normalizeId(companyId)
          )
        )
      });
    });

    for (const change of matched) {
      const studentRef = studentRefsById.get(change.student_id);
      const studentSnap = studentRef ? studentSnapById.get(change.student_id) : undefined;

      if (!studentRef || !studentSnap?.exists) {
        continue;
      }

      const studentPatch: Record<string, unknown> = {
        placement_status: change.student_status_after,
        updated_at: FieldValue.serverTimestamp()
      };

      if (change.add_company_to_student && uploadData.company_id) {
        studentPatch.companies_applied = FieldValue.arrayUnion(uploadData.company_id);
      }

      tx.update(studentRef, studentPatch);

      if (uploadData.company_id) {
        const appRef = appRefsById.get(`${change.student_id}_${uploadData.company_id}`);
        const appSnap = appRef ? appSnapById.get(appRef.id) : undefined;

        if (!appRef) {
          continue;
        }

        const appPayload = {
          app_id: appRef.id,
          student_id: change.student_id,
          company_id: uploadData.company_id,
          season_id: uploadData.season_id,
          status: change.application_after.status,
          current_round: change.application_after.current_round,
          round_history: appSnap?.exists ? appSnap?.data()?.round_history ?? [] : [],
          registered_at: appSnap?.exists
            ? appSnap?.data()?.registered_at ?? FieldValue.serverTimestamp()
            : FieldValue.serverTimestamp(),
          updated_at: FieldValue.serverTimestamp()
        };

        tx.set(appRef, appPayload, { merge: true });
      }

      applied += 1;
    }

    for (const row of willReject) {
      if (row.reason !== "DISCIPLINARY_BAN" || !row.student_id || !uploadData.company_id) {
        continue;
      }

      const normalizedCompanyId = normalizeId(uploadData.company_id);
      const studentRef = studentRefsById.get(row.student_id);

      const state = disciplinaryStateByStudentId.get(row.student_id);
      if (!studentRef || !state || state.remaining <= 0 || state.history.has(normalizedCompanyId)) {
        continue;
      }

      state.remaining = Math.max(0, state.remaining - 1);
      state.history.add(normalizedCompanyId);

      tx.update(studentRef, {
        disciplinary_ban_remaining_companies: state.remaining,
        disciplinary_ban_history: FieldValue.arrayUnion(uploadData.company_id),
        updated_at: FieldValue.serverTimestamp()
      });
    }

    for (const item of unresolved) {
      const ref = unresolvedCol.doc();
      tx.set(ref, {
        unresolved_id: ref.id,
        student_id_raw: item.student_id_raw,
        upload_id: input.upload_id,
        upload_type: uploadData.upload_type,
        company_id: uploadData.company_id,
        round_id: uploadData.round_id,
        season_id: uploadData.season_id,
        status: "PENDING",
        row_data: item.row_data,
        created_at: FieldValue.serverTimestamp()
      });
      unresolvedCreated += 1;
    }

    tx.update(uploadRef, {
      status: "COMMITTED",
      committed_at: FieldValue.serverTimestamp()
    });

    const activityRef = activityCol.doc();
    tx.set(activityRef, {
      log_id: activityRef.id,
      actor_uid: input.actor_uid,
      actor_email: input.actor_email,
      actor_role: input.actor_role,
      action_type: "CSV_UPLOAD_COMMITTED",
      entity_type: "upload",
      entity_id: input.upload_id,
      season_id: uploadData.season_id,
      description: "CSV upload committed",
      metadata: {
        applied,
        unresolved_created: unresolvedCreated,
        upload_type: uploadData.upload_type
      },
      created_at: FieldValue.serverTimestamp()
    });
  });

  return {
    applied,
    unresolved_created: unresolvedCreated
  };
}

export async function cancelUploadPreview(input: {
  upload_id: string;
}): Promise<{ upload_id: string; status: "CANCELLED" }> {
  const uploadsCol = adminDb.collection("csv_uploads");

  await adminDb.runTransaction(async (tx) => {
    const ref = uploadsCol.doc(input.upload_id);
    const snap = await tx.get(ref);

    if (!snap.exists) {
      throw new Error("Upload not found");
    }

    if (snap.data()?.status !== "PREVIEW") {
      throw new Error("Only PREVIEW uploads can be cancelled");
    }

    tx.update(ref, {
      status: "CANCELLED",
      updated_at: FieldValue.serverTimestamp()
    });
  });

  return {
    upload_id: input.upload_id,
    status: "CANCELLED"
  };
}

export async function getUploadPreviewSnapshot(uploadId: string) {
  const snap = await previewSnapshotsCol.doc(uploadId).get();

  if (!snap.exists) {
    throw new Error("Upload preview snapshot not found");
  }

  const data = snap.data()!;

  return {
    ...data,
    created_at: timestampToDate(data.created_at)
  };
}
