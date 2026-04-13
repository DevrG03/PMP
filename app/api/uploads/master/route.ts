import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { importMasterCsv } from "@/lib/csv/master-importer";
import { createActivityLog } from "@/lib/db/activity-log";

const requireMasterUploader = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const masterUploadSchema = z.object({
  season_id: z.string().min(1),
  file_name: z.string().min(1),
  id_column: z.string().min(1).optional(),
  source_label: z.string().min(1).optional(),
  csv_text: z.string().min(1),
  commit: z.boolean().optional().default(false)
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireMasterUploader(request);
    const payload = masterUploadSchema.parse(await request.json());

    const result = await importMasterCsv({
      season_id: payload.season_id,
      csv_text: payload.csv_text,
      id_column: payload.id_column,
      source_file: payload.source_label ?? payload.file_name,
      uploaded_by: auth.uid,
      commit: payload.commit
    });

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "MASTER_UPLOAD",
      entity_type: "upload",
      entity_id: payload.file_name,
      season_id: payload.season_id,
      description: payload.commit ? "Master CSV committed" : "Master CSV preview generated",
      metadata: {
        file_name: payload.file_name,
        source_label: payload.source_label ?? null,
        id_column: result.id_column,
        total_rows: result.total_rows,
        valid_rows: result.valid_rows,
        created_count: result.created_count,
        skipped_count: result.skipped_count,
        commit: payload.commit
      }
    });

    return NextResponse.json({
      success: true,
      data: result
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    const message = error instanceof Error ? error.message : "Master upload failed";
    return errorResponse(400, "MASTER_UPLOAD_FAILED", message);
  }
}
