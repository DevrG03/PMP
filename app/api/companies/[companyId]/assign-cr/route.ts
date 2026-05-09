import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { assignCRSchema } from "@/lib/validations/company-cr-assignment.schema";
import { getCompanyById, updateCompany } from "@/lib/db/companies";
import { createActivityLog } from "@/lib/db/activity-log";

/**
 * PATCH /api/companies/[companyId]/assign-cr
 * 
 * Allows ASSIGNMENT_TEAM role to granularly assign/unassign CRs to open companies.
 * 
 * Payload:
 * - cr_uid: string (required, non-empty)
 * - action: "ADD" | "REMOVE" (required)
 * - company_id: string (required, must match route param)
 * 
 * Returns:
 * - 200: Updated company object
 * - 400: Invalid request or company not open
 * - 403: Insufficient permissions
 * - 404: Company not found
 * - 500: Server error
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: { companyId: string } }
) {
  try {
    // Enforce ASSIGNMENT_TEAM role
    const auth = await withRole(["ASSIGNMENT_TEAM"])(request);

    // Parse and validate payload
    const raw = await request.json();
    const payload = assignCRSchema.parse(raw);

    // Ensure route param matches request body
    const companyId = params.companyId;
    if (payload.company_id !== companyId) {
      return errorResponse(
        400,
        "MISMATCH_COMPANY_ID",
        "company_id in payload does not match route parameter"
      );
    }

    // Fetch existing company
    const existing = await getCompanyById(companyId);
    if (!existing) {
      return errorResponse(404, "COMPANY_NOT_FOUND", "Company not found");
    }

    // Ensure company is ACTIVE (open), not CONCLUDED
    if (existing.status === "CONCLUDED") {
      return errorResponse(
        400,
        "COMPANY_NOT_OPEN",
        "Cannot assign CRs to a concluded company"
      );
    }

    // Apply the action
    const currentCRs = existing.assigned_crs || [];
    let updatedCRs = [...currentCRs];
    let actionPerformed = "";

    if (payload.action === "ADD") {
      if (!currentCRs.includes(payload.cr_uid)) {
        updatedCRs.push(payload.cr_uid);
        actionPerformed = "CR_ASSIGNED";
      } else {
        // CR already assigned, return current state
        return NextResponse.json({
          success: true,
          message: "CR already assigned to this company",
          data: existing
        });
      }
    } else if (payload.action === "REMOVE") {
      const initialLength = updatedCRs.length;
      updatedCRs = updatedCRs.filter((uid) => uid !== payload.cr_uid);
      if (updatedCRs.length < initialLength) {
        actionPerformed = "CR_UNASSIGNED";
      } else {
        // CR was not assigned, return current state
        return NextResponse.json({
          success: true,
          message: "CR was not assigned to this company",
          data: existing
        });
      }
    }

    // Update company
    await updateCompany(companyId, {
      assigned_crs: updatedCRs
    });

    // Fetch updated company
    const updated = await getCompanyById(companyId);
    if (!updated) {
      return errorResponse(
        500,
        "UPDATE_VERIFICATION_FAILED",
        "Company update could not be verified"
      );
    }

    // Log the activity
    try {
      const actionType: "CR_ASSIGNED" | "CR_UNASSIGNED" = actionPerformed === "CR_ASSIGNED" ? "CR_ASSIGNED" : "CR_UNASSIGNED";
      await createActivityLog({
        actor_uid: auth.uid,
        actor_email: auth.email,
        actor_role: auth.role,
        action_type: actionType,
        entity_type: "company",
        entity_id: updated.company_id,
        season_id: updated.season_id,
        description: `CR ${payload.cr_uid} ${payload.action === "ADD" ? "assigned to" : "removed from"} company ${updated.name}`,
        metadata: {
          cr_uid: payload.cr_uid,
          action: payload.action,
          total_crs: updated.assigned_crs.length
        }
      });
    } catch (activityLogError) {
      console.error("Failed to write CR assignment activity log", activityLogError);
      // Don't fail the request if activity log fails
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
      const message = error.issues.map((issue) => issue.message).join(", ");
      return errorResponse(400, "INVALID_REQUEST", message);
    }

    const message =
      error instanceof Error
        ? `Failed to assign CR: ${error.message}`
        : "Failed to assign CR";
    return errorResponse(500, "ASSIGN_CR_FAILED", message);
  }
}
