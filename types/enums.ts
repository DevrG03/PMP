export const SEASON_TYPES = ["FULL_TIME", "INTERNSHIP", "BOTH"] as const;
export type SeasonType = (typeof SEASON_TYPES)[number];

export const SEASON_STATUSES = ["PRE_SEASON", "ACTIVE", "CONCLUDED"] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

export const STUDENT_PLACEMENT_STATUSES = [
  "UNPLACED",
  "REGISTERED",
  "SHORTLISTED",
  "SELECTED",
  "PLACED",
  "REJECTED",
  "OUT_OF_DRIVE",
  "OPTED_OUT"
] as const;
export type StudentPlacementStatus = (typeof STUDENT_PLACEMENT_STATUSES)[number];

export const OFFER_TYPES = ["J", "WI_PLUS_J", "WI", "SI"] as const;
export type OfferType = (typeof OFFER_TYPES)[number];

export const COMPANY_CATEGORIES = ["CAT_I", "CAT_II"] as const;
export type CompanyCategory = (typeof COMPANY_CATEGORIES)[number];

export const COMPANY_STATUSES = ["ACTIVE", "CONCLUDED"] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

export const ROUND_TYPES = [
  "APTITUDE",
  "TECHNICAL_INTERVIEW",
  "HR_INTERVIEW",
  "GROUP_DISCUSSION",
  "CODING_TEST",
  "CUSTOM"
] as const;
export type RoundType = (typeof ROUND_TYPES)[number];

export const ROUND_STATUSES = ["UPCOMING", "COMPLETED"] as const;
export type RoundStatus = (typeof ROUND_STATUSES)[number];

export const APPLICATION_BASE_STATUSES = ["REGISTERED", "SELECTED", "REJECTED"] as const;
export type ApplicationBaseStatus = (typeof APPLICATION_BASE_STATUSES)[number];
export type ApplicationRoundClearedStatus = `ROUND_${number}_CLEARED`;
export type ApplicationStatus = ApplicationBaseStatus | ApplicationRoundClearedStatus;

export const ROUND_RESULTS = ["CLEARED", "REJECTED"] as const;
export type RoundResult = (typeof ROUND_RESULTS)[number];

export const UPLOAD_TYPES = ["MASTER", "REGISTRATION", "SHORTLIST", "SELECTION"] as const;
export type UploadType = (typeof UPLOAD_TYPES)[number];

export const UPLOAD_STATUSES = ["PREVIEW", "COMMITTED", "CANCELLED", "FAILED"] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export const UNRESOLVED_STATUSES = [
  "PENDING",
  "RESOLVED_MAPPED",
  "RESOLVED_CREATED",
  "IGNORED"
] as const;
export type UnresolvedStatus = (typeof UNRESOLVED_STATUSES)[number];

export const ACTIVITY_ACTION_TYPES = [
  "MASTER_UPLOAD",
  "UPLOAD_PREVIEWED",
  "UPLOAD_CANCELLED",
  "CSV_UPLOAD_COMMITTED",
  "STATUS_OVERRIDE",
  "STUDENT_CREATED",
  "STUDENT_EDITED",
  "COMPANY_CREATED",
  "COMPANY_EDITED",
  "ROUND_CREATED",
  "ROUND_EDITED",
  "ROUND_DELETED",
  "UNRESOLVED_RESOLVED",
  "SEASON_ACTIVATED",
  "SEASON_CONCLUDED",
  "ACCOUNT_CREATED",
  "ACCOUNT_DELETED",
  "USER_NAME_UPDATED",
  "CR_ASSIGNED",
  "CR_UNASSIGNED"
] as const;
export type ActivityActionType = (typeof ACTIVITY_ACTION_TYPES)[number];

export const ACTIVITY_ENTITY_TYPES = [
  "student",
  "company",
  "round",
  "season",
  "application",
  "upload",
  "account",
  "unresolved"
] as const;
export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPES)[number];
