import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { buildUploadPreview } from "@/lib/csv/upload-processor";
import { createActivityLog } from "@/lib/db/activity-log";

const requireUploader = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]);

const previewSchema = z.object({
  season_id: z.string().min(1),
  company_id: z.string().min(1),
  round_id: z.string().min(1).optional(),
  upload_type: z.enum(["REGISTRATION", "SHORTLIST", "SELECTION"]),
  source_label: z.string().min(1).optional(),
  id_column: z.string().min(1).optional(),
  file_name: z.string().min(1),
  csv_text: z.string().min(1)
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUploader(request);
    const payload = previewSchema.parse(await request.json());

    const preview = await buildUploadPreview({
      ...payload,
      uploaded_by: auth.uid
    });

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "UPLOAD_PREVIEWED",
      entity_type: "upload",
      entity_id: preview.upload_id,
      season_id: payload.season_id,
      description: `Preview generated for ${payload.upload_type} upload`,
      metadata: {
        upload_type: payload.upload_type,
        company_id: payload.company_id,
        round_id: payload.round_id ?? null,
        file_name: payload.file_name,
        source_label: payload.source_label ?? null,
        counts: preview.counts
      }
    });

    return NextResponse.json({
      success: true,
      data: preview
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "PREVIEW_FAILED", "Failed to build upload preview");
  }
}
