import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { createRound, listRoundsByCompany } from "@/lib/db/rounds";

const requireRoundEditor = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]);

const createRoundSchema = z.object({
  company_id: z.string().min(1),
  season_id: z.string().min(1),
  round_number: z.number().int().positive(),
  round_type: z.enum(["APTITUDE", "TECHNICAL_INTERVIEW", "HR_INTERVIEW", "GROUP_DISCUSSION", "CODING_TEST", "CUSTOM"]),
  label: z.string().min(1).optional(),
  scheduled_at: z.string().datetime().optional(),
  venue_or_link: z.string().min(1).optional(),
  is_final_round: z.boolean().optional()
});

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const companyId = request.nextUrl.searchParams.get("company_id");

    if (!companyId) {
      return errorResponse(400, "INVALID_REQUEST", "company_id is required");
    }

    const rounds = await listRoundsByCompany(companyId);

    return NextResponse.json({
      success: true,
      data: rounds
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "FETCH_ROUNDS_FAILED", "Unable to fetch rounds");
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireRoundEditor(request);
    const payload = createRoundSchema.parse(await request.json());

    const created = await createRound({
      ...payload,
      scheduled_at: payload.scheduled_at ? new Date(payload.scheduled_at) : undefined,
      created_by: auth.uid
    });

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ROUND_CREATED",
      entity_type: "round",
      entity_id: created.round_id,
      season_id: created.season_id,
      description: `Round ${created.round_number} created for company ${created.company_id}`,
      metadata: {
        company_id: created.company_id,
        round_type: created.round_type,
        is_final_round: created.is_final_round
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

    return errorResponse(500, "CREATE_ROUND_FAILED", "Unable to create round");
  }
}
