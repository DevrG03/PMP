import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { adminDb } from "@/lib/firebase/admin";
import { listPendingUnresolvedBySeason, resolveUnresolvedId } from "@/lib/db/uploads";

const requireResolver = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const resolveSchema = z.object({
  unresolved_id: z.string().min(1),
  status: z.enum(["RESOLVED_MAPPED", "RESOLVED_CREATED", "IGNORED"]),
  resolved_to_student_id: z.string().min(1).optional(),
  resolution_reason: z.string().min(1).optional()
});

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const seasonId = request.nextUrl.searchParams.get("season_id");

    if (!seasonId) {
      return errorResponse(400, "INVALID_REQUEST", "season_id is required");
    }

    const unresolved = await listPendingUnresolvedBySeason(seasonId);

    return NextResponse.json({
      success: true,
      data: unresolved
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "FETCH_UNRESOLVED_FAILED", "Unable to fetch unresolved IDs");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireResolver(request);
    const payload = resolveSchema.parse(await request.json());

    const unresolvedSnap = await adminDb.collection("unresolved_ids").doc(payload.unresolved_id).get();

    await resolveUnresolvedId({
      unresolved_id: payload.unresolved_id,
      status: payload.status,
      resolved_by: auth.uid,
      resolved_to_student_id: payload.resolved_to_student_id,
      resolution_reason: payload.resolution_reason ?? ""
    });

    const unresolvedData = unresolvedSnap.data();
    if (unresolvedData?.season_id) {
      await createActivityLog({
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: "UNRESOLVED_RESOLVED",
        entity_type: "unresolved",
        entity_id: payload.unresolved_id,
        season_id: unresolvedData.season_id as string,
        description: `Unresolved ID ${payload.unresolved_id} marked as ${payload.status}`,
        metadata: {
          previous_status: unresolvedData.status ?? null,
          status: payload.status,
          resolved_to_student_id: payload.resolved_to_student_id ?? null,
          resolution_reason: payload.resolution_reason ?? ""
        }
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        unresolved_id: payload.unresolved_id,
        status: payload.status
      }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    const message = error instanceof Error ? error.message : "Failed to resolve unresolved ID";
    return errorResponse(400, "RESOLVE_FAILED", message);
  }
}
