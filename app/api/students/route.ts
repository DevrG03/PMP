import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { createStudent, listStudentsBySeason } from "@/lib/db/students";

const requireStudentEditor = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const createStudentSchema = z.object({
  student_id: z.string().min(1),
  season_id: z.string().min(1),
  data: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])),
  source_file: z.string().min(1).optional(),
  placement_status: z
    .enum(["UNPLACED", "REGISTERED", "SHORTLISTED", "SELECTED", "PLACED", "REJECTED", "OUT_OF_DRIVE", "OPTED_OUT"])
    .optional()
});

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const seasonId = request.nextUrl.searchParams.get("season_id");

    if (!seasonId) {
      return errorResponse(400, "INVALID_REQUEST", "season_id is required");
    }

    const students = await listStudentsBySeason(seasonId);

    return NextResponse.json({
      success: true,
      data: students
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "FETCH_STUDENTS_FAILED", "Unable to fetch students");
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireStudentEditor(request);
    const payload = createStudentSchema.parse(await request.json());

    const created = await createStudent(payload);

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "STUDENT_CREATED",
      entity_type: "student",
      entity_id: created.student_id,
      season_id: created.season_id,
      description: `Student ${created.student_id} created`,
      metadata: {
        source_file: created.source_file ?? null,
        placement_status: created.placement_status
      }
    });

    return NextResponse.json(
      {
        success: true,
        data: created
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "CREATE_STUDENT_FAILED", "Unable to create student");
  }
}
