export const ROLES = [
  "CONVENER",
  "DEPUTY_CONVENER",
  "ASSIGNMENT_TEAM",
  "COMPANY_MANAGER",
  "CR",
  "GENERAL"
] as const;

export type Role = (typeof ROLES)[number];

export type AuthContext = {
  uid: string;
  role: Role;
  email: string;
  name?: string;
};

export type User = {
  uid: string;
  email: string;
  role: Role;
  name?: string;
  created_at: Date;
  updated_at: Date;
};

export type ApiErrorShape = {
  success: false;
  error: {
    code: string;
    message: string;
  };
};

export const SESSION_COOKIE_NAME = "pmp-session";
export const E2E_BYPASS_COOKIE_NAME = "pmp-e2e-auth";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
