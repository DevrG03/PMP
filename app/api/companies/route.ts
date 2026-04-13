import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { createCompany, listCompaniesBySeason, listCompaniesForCr } from "@/lib/db/companies";

const requireCompanyEditor = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const createCompanySchema = z.object({
  season_id: z.string().min(1),
  name: z.string().min(1),
  sector: z.string().min(1),
  website: z.string().url().optional(),
  ctc_min_lpa: z.number().nonnegative(),
  ctc_max_lpa: z.number().nonnegative().optional(),
  offer_type: z.enum(["J", "WI_PLUS_J", "WI", "SI"]),
  eligible_branches: z.array(z.string().min(1)).default([]),
  minimum_cgpa: z.number().min(0).max(10),
  assigned_crs: z.array(z.string().min(1)).default([])
});

export async function GET(request: NextRequest) {
  try {
    const auth = await withAuth(request);
    const seasonId = request.nextUrl.searchParams.get("season_id");

    if (!seasonId) {
      return errorResponse(400, "INVALID_REQUEST", "season_id is required");
    }

    const data = auth.role === "CR" ? await listCompaniesForCr(seasonId, auth.uid) : await listCompaniesBySeason(seasonId);

    return NextResponse.json({
      success: true,
      data
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "FETCH_COMPANIES_FAILED", "Unable to fetch companies");
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireCompanyEditor(request);
    const payload = createCompanySchema.parse(await request.json());

    const created = await createCompany({
      ...payload,
      created_by: auth.uid
    });

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "COMPANY_CREATED",
      entity_type: "company",
      entity_id: created.company_id,
      season_id: created.season_id,
      description: `Company ${created.name} created`,
      metadata: {
        offer_type: created.offer_type,
        category: created.category,
        effective_ctc_lpa: created.effective_ctc_lpa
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

    return errorResponse(500, "CREATE_COMPANY_FAILED", "Unable to create company");
  }
}
