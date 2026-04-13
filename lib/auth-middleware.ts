import { NextRequest, NextResponse } from "next/server";

import { adminAuth } from "@/lib/firebase/admin";
import {
  AuthContext,
  ApiErrorShape,
  E2E_BYPASS_COOKIE_NAME,
  ROLES,
  Role,
  SESSION_COOKIE_NAME
} from "@/types/auth";

export class AuthError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

export function errorResponse(status: number, code: string, message: string) {
  const body: ApiErrorShape = {
    success: false,
    error: {
      code,
      message
    }
  };

  return NextResponse.json(body, { status });
}

export async function withAuth(request: NextRequest): Promise<AuthContext> {
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const bypassEnabled = process.env.E2E_AUTH_BYPASS === "true" && process.env.NODE_ENV !== "production";

  if (!sessionCookie) {
    if (bypassEnabled) {
      const bypassCookie = request.cookies.get(E2E_BYPASS_COOKIE_NAME)?.value;

      if (bypassCookie) {
        try {
          const payload = JSON.parse(decodeURIComponent(bypassCookie)) as {
            uid?: string;
            role?: string;
            email?: string;
          };
          const role = isRole(payload.role) ? payload.role : "GENERAL";

          if (typeof payload.email !== "string") {
            throw new AuthError(401, "INVALID_SESSION", "Session is missing email claim");
          }

          return {
            uid: payload.uid || "e2e-user",
            role,
            email: payload.email
          };
        } catch (error) {
          if (error instanceof AuthError) {
            throw error;
          }

          throw new AuthError(401, "INVALID_SESSION", "Session is invalid or expired");
        }
      }
    }

    throw new AuthError(401, "UNAUTHENTICATED", "No active session");
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    const role = isRole(decoded.role) ? decoded.role : "GENERAL";

    if (!decoded.email) {
      throw new AuthError(401, "INVALID_SESSION", "Session is missing email claim");
    }

    return {
      uid: decoded.uid,
      role,
      email: decoded.email
    };
  } catch {
    throw new AuthError(401, "INVALID_SESSION", "Session is invalid or expired");
  }
}

export function withRole(roles: Role[]) {
  return async function enforceRole(request: NextRequest): Promise<AuthContext> {
    const auth = await withAuth(request);

    if (!roles.includes(auth.role)) {
      throw new AuthError(403, "FORBIDDEN", "Insufficient permissions");
    }

    return auth;
  };
}
