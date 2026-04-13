import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { commitUploadPreview } from "@/lib/csv/upload-processor";

const requireCommitter = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const commitSchema = z.object({
  upload_id: z.string().min(1)
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCommitter(request);
    const payload = commitSchema.parse(await request.json());

    const committed = await commitUploadPreview({
      upload_id: payload.upload_id,
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role
    });

    return NextResponse.json({
      success: true,
      data: {
        upload_id: payload.upload_id,
        ...committed
      }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", "upload_id is required");
    }

    const message = error instanceof Error ? error.message : "Failed to commit upload";
    return errorResponse(400, "COMMIT_FAILED", message);
  }
}
