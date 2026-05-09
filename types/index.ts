import type { Role } from "@/types/auth";
import type {
  ActivityActionType,
  ActivityEntityType,
  ApplicationStatus,
  CompanyCategory,
  CompanyStatus,
  OfferType,
  RoundResult,
  RoundStatus,
  RoundType,
  SeasonStatus,
  SeasonType,
  StudentPlacementStatus,
  UnresolvedStatus,
  UploadStatus,
  UploadType
} from "@/types/enums";

// Re-export enums for convenience
export type {
  ActivityActionType,
  ActivityEntityType,
  ApplicationStatus,
  CompanyCategory,
  CompanyStatus,
  OfferType,
  RoundResult,
  RoundStatus,
  RoundType,
  SeasonStatus,
  SeasonType,
  StudentPlacementStatus,
  UnresolvedStatus,
  UploadStatus,
  UploadType
};

export type TimestampLike = Date;

export type StandingOffer = {
  company_id: string;
  company_name: string;
  offer_type: OfferType;
  effective_ctc_lpa: number;
  category: CompanyCategory;
};

export type DutySlot = {
  slot_id: string;
  start_time: TimestampLike;
  end_time: TimestampLike;
  duty_member_uids: string[];
};

export type StudentStatusOverride = {
  changed_by: string;
  from_status: StudentPlacementStatus;
  to_status: StudentPlacementStatus;
  reason: string;
  changed_at: TimestampLike;
};

export type DisciplinarySeverity = "LOW" | "MEDIUM" | "HIGH";

export type StudentDisciplinaryAction = {
  action_id: string;
  reason: string;
  severity: DisciplinarySeverity;
  banned_next_companies: number;
  created_by: string;
  created_at: TimestampLike;
};

export type Season = {
  season_id: string;
  name: string;
  type: SeasonType;
  status: SeasonStatus;
  master_columns: string[];
  student_id_column: string;
  master_locked: boolean;
  created_by: string;
  created_at: TimestampLike;
  activated_at?: TimestampLike;
  concluded_at?: TimestampLike;
};

export type Student = {
  student_id: string;
  season_id: string;
  data: Record<string, string | number | boolean | null>;
  source_file?: string;
  placement_status: StudentPlacementStatus;
  standing_offer?: StandingOffer;
  companies_applied: string[];
  status_overrides: StudentStatusOverride[];
  disciplinary_ban_remaining_companies?: number;
  disciplinary_ban_history?: string[];
  disciplinary_actions?: StudentDisciplinaryAction[];
  created_at: TimestampLike;
  updated_at: TimestampLike;
};

export type Company = {
  company_id: string;
  season_id: string;
  name: string;
  sector: string;
  website?: string;
  ctc_min_lpa: number;
  ctc_max_lpa?: number;
  effective_ctc_lpa: number;
  offer_type: OfferType;
  category: CompanyCategory;
  eligible_branches: string[];
  minimum_cgpa: number;
  assigned_crs: string[];
  status: CompanyStatus;
  created_by: string;
  created_at: TimestampLike;
  updated_at: TimestampLike;
};

export type Round = {
  round_id: string;
  company_id: string;
  season_id: string;
  round_number: number;
  round_type: RoundType;
  label?: string;
  scheduled_at?: TimestampLike;
  venue_or_link?: string;
  status: RoundStatus;
  is_final_round: boolean;
  duty_slots?: DutySlot[];
  upload_id?: string;
  created_by: string;
  created_at: TimestampLike;
  updated_at: TimestampLike;
};

export type ApplicationRoundHistory = {
  round_number: number;
  round_type: RoundType;
  result: RoundResult;
  upload_id: string;
  processed_at: TimestampLike;
};

export type Application = {
  app_id: string;
  student_id: string;
  company_id: string;
  season_id: string;
  status: ApplicationStatus;
  current_round: number;
  round_history: ApplicationRoundHistory[];
  registered_at: TimestampLike;
  updated_at: TimestampLike;
};

export type CsvUpload = {
  upload_id: string;
  season_id: string;
  company_id?: string;
  round_id?: string;
  upload_type: UploadType;
  source_label?: string;
  id_column: string;
  file_name: string;
  uploaded_by: string;
  uploaded_at: TimestampLike;
  total_rows: number;
  matched_count: number;
  unresolved_count: number;
  status: UploadStatus;
  preview_snapshot_path?: string;
  committed_at?: TimestampLike;
};

export type UnresolvedId = {
  unresolved_id: string;
  student_id_raw: string;
  upload_id: string;
  upload_type: UploadType;
  company_id?: string;
  round_id?: string;
  season_id: string;
  status: UnresolvedStatus;
  row_data?: Record<string, string | number | boolean | null>;
  resolved_to_student_id?: string;
  resolution_reason?: string;
  resolved_by?: string;
  resolved_at?: TimestampLike;
  created_at: TimestampLike;
};

export type ActivityLog = {
  log_id: string;
  actor_uid: string;
  actor_email?: string;
  actor_role: Role;
  action_type: ActivityActionType;
  entity_type: ActivityEntityType;
  entity_id: string;
  season_id: string;
  description: string;
  metadata?: Record<string, unknown>;
  created_at: TimestampLike;
};
