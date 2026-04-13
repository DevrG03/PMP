import type { ApplicationStatus, StudentPlacementStatus, UploadType } from "@/types/enums";

export type SupportedUploadType = Extract<UploadType, "REGISTRATION" | "SHORTLIST" | "SELECTION">;

export type StatusEngineRow = {
  row_number: number;
  student_id_raw: string;
  row_data?: Record<string, string | number | boolean | null>;
};

export type StatusEngineStudent = {
  student_id: string;
  placement_status: StudentPlacementStatus;
  companies_applied: string[];
  disciplinary_ban_remaining_companies?: number;
  disciplinary_ban_history?: string[];
};

export type StatusEngineApplication = {
  status: ApplicationStatus;
  current_round: number;
};

export type StatusEngineInput = {
  upload_type: SupportedUploadType;
  company_id: string;
  rows: StatusEngineRow[];
  students_by_normalized_id: Record<string, StatusEngineStudent>;
  applications_by_student_id: Record<string, StatusEngineApplication | undefined>;
};

export type StatusEngineRejectReason =
  | "INVALID_STUDENT_ID"
  | "STUDENT_NOT_FOUND"
  | "DISCIPLINARY_BAN"
  | "PLACED_TERMINAL"
  | "APPLICATION_NOT_FOUND"
  | "APPLICATION_REJECTED"
  | "APPLICATION_ALREADY_SELECTED";

export type StatusEngineChange = {
  row_number: number;
  student_id: string;
  student_status_before: StudentPlacementStatus;
  student_status_after: StudentPlacementStatus;
  application_before?: StatusEngineApplication;
  application_after: StatusEngineApplication;
  will_upsert_application: boolean;
  add_company_to_student: boolean;
};

export type StatusEngineRejectedRow = {
  row_number: number;
  student_id_raw: string;
  reason: StatusEngineRejectReason;
  student_id?: string;
};

export type StatusEngineUnresolvedRow = {
  row_number: number;
  student_id_raw: string;
  reason: "INVALID_STUDENT_ID" | "STUDENT_NOT_FOUND";
};

export type StatusEngineResult = {
  matched: StatusEngineChange[];
  unresolved: StatusEngineUnresolvedRow[];
  will_reject: StatusEngineRejectedRow[];
  counts: {
    total_rows: number;
    matched: number;
    unresolved: number;
    will_reject: number;
  };
};

const STATUS_RANK: Partial<Record<StudentPlacementStatus, number>> = {
  UNPLACED: 0,
  REGISTERED: 1,
  SHORTLISTED: 2,
  SELECTED: 3,
  PLACED: 4
};

export function normalizeId(input: string): string {
  return input.trim().toLowerCase();
}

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

function nextForRegistration(
  student: StatusEngineStudent,
  currentApp: StatusEngineApplication | undefined
): Omit<StatusEngineChange, "row_number"> {
  return {
    student_id: student.student_id,
    student_status_before: student.placement_status,
    student_status_after: promoteStatus(student.placement_status, "REGISTERED"),
    application_before: currentApp,
    application_after: {
      status: "REGISTERED",
      current_round: currentApp?.current_round ?? 1
    },
    will_upsert_application: true,
    add_company_to_student: true
  };
}

function nextForShortlist(
  student: StatusEngineStudent,
  currentApp: StatusEngineApplication
): Omit<StatusEngineChange, "row_number"> {
  const roundToClear = Math.max(1, currentApp.current_round || 1);

  return {
    student_id: student.student_id,
    student_status_before: student.placement_status,
    student_status_after: promoteStatus(student.placement_status, "SHORTLISTED"),
    application_before: currentApp,
    application_after: {
      status: `ROUND_${roundToClear}_CLEARED` as ApplicationStatus,
      current_round: roundToClear + 1
    },
    will_upsert_application: true,
    add_company_to_student: false
  };
}

function nextForSelection(
  student: StatusEngineStudent,
  currentApp: StatusEngineApplication
): Omit<StatusEngineChange, "row_number"> {
  return {
    student_id: student.student_id,
    student_status_before: student.placement_status,
    student_status_after: promoteStatus(student.placement_status, "SELECTED"),
    application_before: currentApp,
    application_after: {
      status: "SELECTED",
      current_round: Math.max(1, currentApp.current_round || 1)
    },
    will_upsert_application: true,
    add_company_to_student: false
  };
}

export function computeStatusChanges(input: StatusEngineInput): StatusEngineResult {
  const matched: StatusEngineChange[] = [];
  const unresolved: StatusEngineUnresolvedRow[] = [];
  const willReject: StatusEngineRejectedRow[] = [];

  for (const row of input.rows) {
    const normalizedId = normalizeId(row.student_id_raw);

    if (!normalizedId) {
      unresolved.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "INVALID_STUDENT_ID"
      });
      continue;
    }

    const student = input.students_by_normalized_id[normalizedId];

    if (!student) {
      unresolved.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "STUDENT_NOT_FOUND"
      });
      continue;
    }

    const banRemaining = student.disciplinary_ban_remaining_companies ?? 0;
    const normalizedCompanyId = normalizeId(input.company_id);
    const banHistory = (student.disciplinary_ban_history ?? []).map((companyId) => normalizeId(companyId));

    if (banRemaining > 0 && normalizedCompanyId && !banHistory.includes(normalizedCompanyId)) {
      willReject.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        student_id: student.student_id,
        reason: "DISCIPLINARY_BAN"
      });
      continue;
    }

    if (student.placement_status === "PLACED") {
      willReject.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "PLACED_TERMINAL"
      });
      continue;
    }

    const app = input.applications_by_student_id[student.student_id];

    if (input.upload_type === "REGISTRATION") {
      matched.push({
        row_number: row.row_number,
        ...nextForRegistration(student, app)
      });
      continue;
    }

    if (!app) {
      willReject.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "APPLICATION_NOT_FOUND"
      });
      continue;
    }

    if (app.status === "REJECTED") {
      willReject.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "APPLICATION_REJECTED"
      });
      continue;
    }

    if (input.upload_type === "SHORTLIST") {
      matched.push({
        row_number: row.row_number,
        ...nextForShortlist(student, app)
      });
      continue;
    }

    if (app.status === "SELECTED") {
      willReject.push({
        row_number: row.row_number,
        student_id_raw: row.student_id_raw,
        reason: "APPLICATION_ALREADY_SELECTED"
      });
      continue;
    }

    matched.push({
      row_number: row.row_number,
      ...nextForSelection(student, app)
    });
  }

  return {
    matched,
    unresolved,
    will_reject: willReject,
    counts: {
      total_rows: input.rows.length,
      matched: matched.length,
      unresolved: unresolved.length,
      will_reject: willReject.length
    }
  };
}
