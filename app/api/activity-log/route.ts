import { NextRequest, NextResponse } from "next/server";

import { AuthError, errorResponse, withAuth } from "@/lib/auth-middleware";
import { listActivityLogBySeason } from "@/lib/db/activity-log";

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const seasonId = request.nextUrl.searchParams.get("season_id");
    const limit = request.nextUrl.searchParams.get("limit")
      ? parseInt(request.nextUrl.searchParams.get("limit")!)
      : 100;

    if (!seasonId) {
      return errorResponse(400, "INVALID_REQUEST", "season_id is required");
    }

    const logs = await listActivityLogBySeason(seasonId, limit);

    return NextResponse.json({
      success: true,
      data: logs
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "FETCH_ACTIVITY_LOG_FAILED", "Unable to fetch activity log");
  }
}
