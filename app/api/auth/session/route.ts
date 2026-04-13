import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { errorResponse } from "@/lib/auth-middleware";
import { adminAuth } from "@/lib/firebase/admin";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SECONDS } from "@/types/auth";

const sessionBodySchema = z.object({
  idToken: z.string().min(1)
});

export async function POST(request: NextRequest) {
  try {
    const payload = sessionBodySchema.parse(await request.json());
    await adminAuth.verifyIdToken(payload.idToken, true);

    const expiresIn = SESSION_MAX_AGE_SECONDS * 1000;
    const sessionCookie = await adminAuth.createSessionCookie(payload.idToken, {
      expiresIn
    });

    const response = NextResponse.json({ success: true });

    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: sessionCookie,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS
    });

    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", "Missing or invalid idToken");
    }

    return errorResponse(401, "INVALID_ID_TOKEN", "Unable to create authenticated session");
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });

  return response;
}
