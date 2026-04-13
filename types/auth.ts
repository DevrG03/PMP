export const ROLES = [
  "CONVENER",
  "DEPUTY_CONVENER",
  "ASSIGNMENT_TEAM",
  "CR",
  "GENERAL"
] as const;

export type Role = (typeof ROLES)[number];

export type AuthContext = {
  uid: string;
  role: Role;
  email: string;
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
