import { randomUUID } from "crypto";

import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { adminDb } from "@/lib/firebase/admin";

const requireDisciplinaryEditor = withRole(["CONVENER", "DEPUTY_CONVENER"]);

const applyDisciplinarySchema = z.object({
  severity: z.enum(["LOW", "MEDIUM", "HIGH"]),
  reason: z.string().min(10),
  banned_next_companies: z.number().int().positive().optional()
});

type RouteParams = {
  params: {
    id: string;
  };
};

const DEFAULT_BAN_BY_SEVERITY: Record<"LOW" | "MEDIUM" | "HIGH", number> = {
  LOW: 1,
  MEDIUM: 3,
  HIGH: 5
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const auth = await requireDisciplinaryEditor(request);
    const payload = applyDisciplinarySchema.parse(await request.json());

    const studentsCol = adminDb.collection("students");
    const activityCol = adminDb.collection("activity_log");

    const bannedNextCompanies = payload.banned_next_companies ?? DEFAULT_BAN_BY_SEVERITY[payload.severity];

    await adminDb.runTransaction(async (tx) => {
      const studentRef = studentsCol.doc(params.id);
      const studentSnap = await tx.get(studentRef);

      if (!studentSnap.exists) {
        throw new Error("Student not found");
      }

      const studentData = studentSnap.data()!;
      const disciplinaryAction = {
        action_id: randomUUID(),
        reason: payload.reason,
        severity: payload.severity,
        banned_next_companies: bannedNextCompanies,
        created_by: auth.uid,
        created_at: FieldValue.serverTimestamp()
      };

      tx.update(studentRef, {
        disciplinary_ban_remaining_companies: bannedNextCompanies,
        disciplinary_ban_history: [],
        disciplinary_actions: FieldValue.arrayUnion(disciplinaryAction),
        updated_at: FieldValue.serverTimestamp()
      });

      const activityRef = activityCol.doc();
      tx.set(activityRef, {
        log_id: activityRef.id,
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: "STUDENT_EDITED",
        entity_type: "student",
        entity_id: params.id,
        season_id: studentData.season_id,
        description: `Disciplinary action for unfair means: ${bannedNextCompanies}-company ban applied`,
        metadata: {
          reason: payload.reason,
          severity: payload.severity,
          banned_next_companies: bannedNextCompanies
        },
        created_at: FieldValue.serverTimestamp()
      });
    });

    return NextResponse.json({
      success: true,
      data: {
        student_id: params.id,
        banned_next_companies: bannedNextCompanies,
        severity: payload.severity
      }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    const message = error instanceof Error ? error.message : "Unable to apply disciplinary action";
    return errorResponse(400, "DISCIPLINARY_UPDATE_FAILED", message);
  }
}
