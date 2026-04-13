import { NextRequest, NextResponse } from "next/server";

import { AuthError, errorResponse, withAuth } from "@/lib/auth-middleware";

export async function GET(request: NextRequest) {
  try {
    const auth = await withAuth(request);

    return NextResponse.json({
      success: true,
      data: auth
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "INTERNAL_ERROR", "Unable to retrieve current user");
  }
}
