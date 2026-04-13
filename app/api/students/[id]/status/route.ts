import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { adminDb } from "@/lib/firebase/admin";

const requireStatusEditor = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const updateStatusSchema = z.object({
  status: z.enum(["UNPLACED", "REGISTERED", "SHORTLISTED", "SELECTED", "PLACED", "REJECTED", "OUT_OF_DRIVE", "OPTED_OUT"]),
  reason: z.string().min(1),
  standing_offer: z
    .object({
      company_id: z.string().min(1),
      company_name: z.string().min(1),
      offer_type: z.enum(["J", "WI_PLUS_J", "WI", "SI"]),
      effective_ctc_lpa: z.number().nonnegative(),
      category: z.enum(["CAT_I", "CAT_II"])
    })
    .optional()
});

type RouteParams = {
  params: {
    id: string;
  };
};

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const auth = await requireStatusEditor(request);
    const payload = updateStatusSchema.parse(await request.json());

    const studentsCol = adminDb.collection("students");
    const activityCol = adminDb.collection("activity_log");

    await adminDb.runTransaction(async (tx) => {
      const studentRef = studentsCol.doc(params.id);
      const studentSnap = await tx.get(studentRef);

      if (!studentSnap.exists) {
        throw new Error("Student not found");
      }

      const studentData = studentSnap.data()!;
      const fromStatus = studentData.placement_status;

      const overrideRow = {
        changed_by: auth.uid,
        from_status: fromStatus,
        to_status: payload.status,
        reason: payload.reason,
        changed_at: FieldValue.serverTimestamp()
      };

      const patch: Record<string, unknown> = {
        placement_status: payload.status,
        status_overrides: FieldValue.arrayUnion(overrideRow),
        updated_at: FieldValue.serverTimestamp()
      };

      if (payload.standing_offer) {
        patch.standing_offer = payload.standing_offer;
      }

      tx.update(studentRef, patch);

      const logRef = activityCol.doc();
      tx.set(logRef, {
        log_id: logRef.id,
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: "STATUS_OVERRIDE",
        entity_type: "student",
        entity_id: params.id,
        season_id: studentData.season_id,
        description: `Student status updated from ${fromStatus} to ${payload.status}`,
        metadata: {
          from_status: fromStatus,
          to_status: payload.status,
          reason: payload.reason
        },
        created_at: FieldValue.serverTimestamp()
      });
    });

    return NextResponse.json({
      success: true,
      data: {
        student_id: params.id,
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

    const message = error instanceof Error ? error.message : "Unable to update student status";
    return errorResponse(400, "UPDATE_STATUS_FAILED", message);
  }
}
