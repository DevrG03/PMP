import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { cancelUploadPreview } from "@/lib/csv/upload-processor";
import { createActivityLog } from "@/lib/db/activity-log";
import { adminDb } from "@/lib/firebase/admin";

const requireCanceller = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const cancelSchema = z.object({
  upload_id: z.string().min(1)
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCanceller(request);
    const payload = cancelSchema.parse(await request.json());

    const uploadSnap = await adminDb.collection("csv_uploads").doc(payload.upload_id).get();

    const cancelled = await cancelUploadPreview({
      upload_id: payload.upload_id
    });

    const uploadData = uploadSnap.data();
    if (uploadData?.season_id) {
      await createActivityLog({
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: "UPLOAD_CANCELLED",
        entity_type: "upload",
        entity_id: payload.upload_id,
        season_id: uploadData.season_id as string,
        description: "Upload preview cancelled",
        metadata: {
          upload_type: uploadData.upload_type,
          company_id: uploadData.company_id ?? null,
          round_id: uploadData.round_id ?? null
        }
      });
    }

    return NextResponse.json({
      success: true,
      data: cancelled
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", "upload_id is required");
    }

    const message = error instanceof Error ? error.message : "Failed to cancel upload";
    return errorResponse(400, "CANCEL_FAILED", message);
  }
}
