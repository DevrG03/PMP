import "server-only";

import { FieldValue } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import { normalizeId } from "@/lib/status-engine";
import type { Role } from "@/types/auth";
import type { ApplicationStatus, StudentPlacementStatus, UploadType } from "@/types/enums";

type Scalar = string | number | boolean | null;

type ResolveActor = {
  uid: string;
  email: string;
  role: Role;
};

type ResolveMapInput = {
  unresolved_id: string;
  target_student_id: string;
  actor: ResolveActor;
};

type ResolveCreateInput = {
  unresolved_id: string;
  student_id: string;
  data?: Record<string, Scalar>;
  actor: ResolveActor;
};

type ResolveResult = {
  unresolved_id: string;
  resolved_to_student_id: string;
};

type UnresolvedDoc = {
  unresolved_id: string;
  status: string;
  season_id: string;
  upload_type: UploadType;
  company_id?: string;
};

const STATUS_RANK: Partial<Record<StudentPlacementStatus, number>> = {
  UNPLACED: 0,
  REGISTERED: 1,
  SHORTLISTED: 2,
  SELECTED: 3,
  PLACED: 4
};

function promoteStatus(
  current: StudentPlacementStatus,
  target: StudentPlacementStatus
): StudentPlacementStatus {
  const currentRank = STATUS_RANK[current];
  const targetRank = STATUS_RANK[target];

  if (typeof currentRank !== "number" || typeof targetRank !== "number") {
    return current;
  }

  return targetRank > currentRank ? target : current;
}

async function getPendingUnresolved(
  tx: FirebaseFirestore.Transaction,
  unresolvedId: string
): Promise<{ ref: FirebaseFirestore.DocumentReference; data: UnresolvedDoc }> {
  const unresolvedRef = adminDb.collection("unresolved_ids").doc(unresolvedId);
  const unresolvedSnap = await tx.get(unresolvedRef);

  if (!unresolvedSnap.exists) {
    throw new Error("Unresolved ID not found");
  }

  const unresolvedData = unresolvedSnap.data() as UnresolvedDoc;

  if (unresolvedData.status !== "PENDING") {
    throw new Error("Unresolved ID is not in PENDING state");
  }

  return {
    ref: unresolvedRef,
    data: unresolvedData
  };
}

async function findStudentByNormalizedId(
  tx: FirebaseFirestore.Transaction,
  seasonId: string,
  studentIdInput: string
): Promise<{ ref: FirebaseFirestore.DocumentReference; data: FirebaseFirestore.DocumentData } | null> {
  const normalized = normalizeId(studentIdInput);

  if (!normalized) return null;

  const query = adminDb.collection("students").where("season_id", "==", seasonId);
  const snapshot = await tx.get(query);

  for (const doc of snapshot.docs) {
    const rawStudentId = (doc.data().student_id as string | undefined) ?? doc.id;
    if (normalizeId(rawStudentId) === normalized || normalizeId(doc.id) === normalized) {
      return {
        ref: doc.ref,
        data: doc.data()
      };
    }
  }

  return null;
}

function writeResolutionPatch(
  tx: FirebaseFirestore.Transaction,
  unresolvedRef: FirebaseFirestore.DocumentReference,
  input: {
    status: "RESOLVED_MAPPED" | "RESOLVED_CREATED";
    resolved_to_student_id: string;
    resolved_by: string;
  }
) {
  tx.update(unresolvedRef, {
    status: input.status,
    resolved_to_student_id: input.resolved_to_student_id,
    resolved_by: input.resolved_by,
    resolved_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp()
  });
}

function writeActivityLog(
  tx: FirebaseFirestore.Transaction,
  input: {
    unresolved_id: string;
    season_id: string;
    resolved_to_student_id: string;
    actor: ResolveActor;
    resolution_status: "RESOLVED_MAPPED" | "RESOLVED_CREATED";
    upload_type: UploadType;
  }
) {
  const logRef = adminDb.collection("activity_log").doc();

  tx.set(logRef, {
    log_id: logRef.id,
    actor_uid: input.actor.uid,
    actor_email: input.actor.email,
    actor_role: input.actor.role,
    action_type: "UNRESOLVED_RESOLVED",
    entity_type: "unresolved",
    entity_id: input.unresolved_id,
    season_id: input.season_id,
    description: `Unresolved ID ${input.unresolved_id} resolved to ${input.resolved_to_student_id}`,
    metadata: {
      unresolved_id: input.unresolved_id,
      resolved_to_student_id: input.resolved_to_student_id,
      resolution_status: input.resolution_status,
      upload_type: input.upload_type
    },
    created_at: FieldValue.serverTimestamp()
  });
}

function shouldSkipStudentMutation(studentStatus: StudentPlacementStatus): boolean {
  return studentStatus === "PLACED";
}

function appRef(studentId: string, companyId: string): FirebaseFirestore.DocumentReference {
  return adminDb.collection("applications").doc(`${studentId}_${companyId}`);
}

async function applyPendingUploadEffect(
  tx: FirebaseFirestore.Transaction,
  input: {
    unresolved: UnresolvedDoc;
    studentRef: FirebaseFirestore.DocumentReference;
    studentData: FirebaseFirestore.DocumentData;
    resolved_to_student_id: string;
  }
): Promise<void> {
  const studentStatus = input.studentData.placement_status as StudentPlacementStatus;

  if (shouldSkipStudentMutation(studentStatus)) {
    return;
  }

  const uploadType = input.unresolved.upload_type;
  const companyId = input.unresolved.company_id;

  if (uploadType === "REGISTRATION") {
    if (!companyId) return;

    const registrationAppRef = appRef(input.resolved_to_student_id, companyId);

    tx.set(
      registrationAppRef,
      {
        app_id: registrationAppRef.id,
        student_id: input.resolved_to_student_id,
        company_id: companyId,
        season_id: input.unresolved.season_id,
        status: "REGISTERED",
        current_round: 1,
        round_history: [],
        registered_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

    const studentPatch: Record<string, unknown> = {
      updated_at: FieldValue.serverTimestamp(),
      companies_applied: FieldValue.arrayUnion(companyId)
    };

    if (studentStatus === "UNPLACED") {
      studentPatch.placement_status = "REGISTERED";
    }

    tx.update(input.studentRef, studentPatch);
    return;
  }

  if (!companyId) return;

  const studentAppRef = appRef(input.resolved_to_student_id, companyId);
  const studentAppSnap = await tx.get(studentAppRef);

  if (!studentAppSnap.exists) {
    return;
  }

  const appData = studentAppSnap.data()!;
  const appStatus = appData.status as ApplicationStatus;
  const currentRound = Math.max(1, (appData.current_round as number | undefined) ?? 1);

  if (uploadType === "SHORTLIST") {
    if (appStatus === "REJECTED" || appStatus === "SELECTED") {
      return;
    }

    tx.update(studentAppRef, {
      status: `ROUND_${currentRound}_CLEARED`,
      current_round: currentRound + 1,
      updated_at: FieldValue.serverTimestamp()
    });

    tx.update(input.studentRef, {
      placement_status: promoteStatus(studentStatus, "SHORTLISTED"),
      updated_at: FieldValue.serverTimestamp()
    });
    return;
  }

  if (uploadType === "SELECTION") {
    if (appStatus === "REJECTED") {
      return;
    }

    tx.update(studentAppRef, {
      status: "SELECTED",
      current_round: currentRound,
      updated_at: FieldValue.serverTimestamp()
    });

    tx.update(input.studentRef, {
      placement_status: promoteStatus(studentStatus, "SELECTED"),
      updated_at: FieldValue.serverTimestamp()
    });
  }
}

export async function resolveByMapping(input: ResolveMapInput): Promise<ResolveResult> {
  return adminDb.runTransaction(async (tx) => {
    const unresolved = await getPendingUnresolved(tx, input.unresolved_id);
    const targetStudent = await findStudentByNormalizedId(tx, unresolved.data.season_id, input.target_student_id);

    if (!targetStudent) {
      throw new Error("Target student not found for unresolved season");
    }

    if (targetStudent.data.season_id !== unresolved.data.season_id) {
      throw new Error("Target student season does not match unresolved season");
    }

    const resolvedStudentId =
      (targetStudent.data.student_id as string | undefined)?.trim() || targetStudent.ref.id;

    await applyPendingUploadEffect(tx, {
      unresolved: unresolved.data,
      studentRef: targetStudent.ref,
      studentData: targetStudent.data,
      resolved_to_student_id: resolvedStudentId
    });

    writeResolutionPatch(tx, unresolved.ref, {
      status: "RESOLVED_MAPPED",
      resolved_to_student_id: resolvedStudentId,
      resolved_by: input.actor.uid
    });

    writeActivityLog(tx, {
      unresolved_id: input.unresolved_id,
      season_id: unresolved.data.season_id,
      resolved_to_student_id: resolvedStudentId,
      actor: input.actor,
      resolution_status: "RESOLVED_MAPPED",
      upload_type: unresolved.data.upload_type
    });

    return {
      unresolved_id: input.unresolved_id,
      resolved_to_student_id: resolvedStudentId
    };
  });
}

export async function resolveByCreatingStudent(input: ResolveCreateInput): Promise<ResolveResult> {
  return adminDb.runTransaction(async (tx) => {
    const unresolved = await getPendingUnresolved(tx, input.unresolved_id);
    const existing = await findStudentByNormalizedId(tx, unresolved.data.season_id, input.student_id);

    if (existing && existing.data.season_id !== unresolved.data.season_id) {
      throw new Error("Student exists in a different season");
    }

    const normalizedStudentId = input.student_id.trim();

    if (!normalizedStudentId) {
      throw new Error("student_id is required");
    }

    let studentRef: FirebaseFirestore.DocumentReference;
    let studentData: FirebaseFirestore.DocumentData;
    let resolvedStudentId: string;

    if (existing) {
      studentRef = existing.ref;
      studentData = existing.data;
      resolvedStudentId =
        (existing.data.student_id as string | undefined)?.trim() || existing.ref.id;
    } else {
      studentRef = adminDb.collection("students").doc(normalizedStudentId);
      studentData = {
        student_id: normalizedStudentId,
        season_id: unresolved.data.season_id,
        data: input.data ?? {},
        placement_status: "UNPLACED",
        companies_applied: [],
        status_overrides: []
      };
      resolvedStudentId = normalizedStudentId;

      tx.set(studentRef, {
        ...studentData,
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp()
      });
    }

    await applyPendingUploadEffect(tx, {
      unresolved: unresolved.data,
      studentRef,
      studentData,
      resolved_to_student_id: resolvedStudentId
    });

    writeResolutionPatch(tx, unresolved.ref, {
      status: "RESOLVED_CREATED",
      resolved_to_student_id: resolvedStudentId,
      resolved_by: input.actor.uid
    });

    writeActivityLog(tx, {
      unresolved_id: input.unresolved_id,
      season_id: unresolved.data.season_id,
      resolved_to_student_id: resolvedStudentId,
      actor: input.actor,
      resolution_status: "RESOLVED_CREATED",
      upload_type: unresolved.data.upload_type
    });

    return {
      unresolved_id: input.unresolved_id,
      resolved_to_student_id: resolvedStudentId
    };
  });
}