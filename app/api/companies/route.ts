import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import {
  createCompany,
  getCompanyById,
  listCompaniesBySeason,
  listCompaniesForCr,
  updateCompany
} from "@/lib/db/companies";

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

const updateCompanySchema = z.object({
  company_id: z.string().min(1),
  name: z.string().min(1).optional(),
  sector: z.string().min(1).optional(),
  website: z.string().url().optional(),
  ctc_min_lpa: z.number().nonnegative().optional(),
  ctc_max_lpa: z.number().nonnegative().optional(),
  offer_type: z.enum(["J", "WI_PLUS_J", "WI", "SI"]).optional(),
  eligible_branches: z.array(z.string().min(1)).optional(),
  minimum_cgpa: z.number().min(0).max(10).optional(),
  assigned_crs: z.array(z.string().min(1)).optional(),
  status: z.enum(["ACTIVE", "CONCLUDED"]).optional()
});

function computeEffectiveCtc(ctcMinLpa: number, ctcMaxLpa?: number): number {
  if (typeof ctcMaxLpa !== "number") return ctcMinLpa;
  return (ctcMinLpa + ctcMaxLpa) / 2;
}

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

    try {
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
    } catch (activityLogError) {
      console.error("Failed to write company creation activity log", activityLogError);
    }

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

    const message = error instanceof Error ? `Unable to create company: ${error.message}` : "Unable to create company";
    return errorResponse(500, "CREATE_COMPANY_FAILED", message);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireCompanyEditor(request);
    const payload = updateCompanySchema.parse(await request.json());

    const existing = await getCompanyById(payload.company_id);
    if (!existing) {
      return errorResponse(404, "NOT_FOUND", "Company not found");
    }

    const patch: Record<string, unknown> = {};

    if (payload.name !== undefined) patch.name = payload.name;
    if (payload.sector !== undefined) patch.sector = payload.sector;
    if (payload.website !== undefined) patch.website = payload.website;
    if (payload.offer_type !== undefined) patch.offer_type = payload.offer_type;
    if (payload.eligible_branches !== undefined) patch.eligible_branches = payload.eligible_branches;
    if (payload.minimum_cgpa !== undefined) patch.minimum_cgpa = payload.minimum_cgpa;
    if (payload.assigned_crs !== undefined) patch.assigned_crs = payload.assigned_crs;
    if (payload.status !== undefined) patch.status = payload.status;

    const ctcWasUpdated = payload.ctc_min_lpa !== undefined || payload.ctc_max_lpa !== undefined;
    if (payload.ctc_min_lpa !== undefined) patch.ctc_min_lpa = payload.ctc_min_lpa;
    if (payload.ctc_max_lpa !== undefined) patch.ctc_max_lpa = payload.ctc_max_lpa;

    if (ctcWasUpdated) {
      const effective = computeEffectiveCtc(
        payload.ctc_min_lpa ?? existing.ctc_min_lpa,
        payload.ctc_max_lpa ?? existing.ctc_max_lpa
      );
      patch.effective_ctc_lpa = effective;
      patch.category = effective >= 10 ? "CAT_I" : "CAT_II";
    }

    await updateCompany(payload.company_id, patch);

    const updated = await getCompanyById(payload.company_id);
    if (!updated) {
      return errorResponse(500, "UPDATE_COMPANY_FAILED", "Company update could not be verified");
    }

    try {
      await createActivityLog({
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: "COMPANY_EDITED",
        entity_type: "company",
        entity_id: updated.company_id,
        season_id: updated.season_id,
        description: `Company ${updated.name} updated`,
        metadata: {
          updated_fields: Object.keys(patch),
          category: updated.category,
          effective_ctc_lpa: updated.effective_ctc_lpa
        }
      });
    } catch (activityLogError) {
      console.error("Failed to write company update activity log", activityLogError);
    }

    return NextResponse.json({
      success: true,
      data: updated
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    const message = error instanceof Error ? `Unable to update company: ${error.message}` : "Unable to update company";
    return errorResponse(500, "UPDATE_COMPANY_FAILED", message);
  }
}
