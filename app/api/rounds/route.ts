import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { createRound, deleteRound, getRoundById, listRoundsByCompany, updateRound } from "@/lib/db/rounds";

const dutySlotSchema = z.object({
  slot_id: z.string().min(1),
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  duty_member_uids: z.array(z.string().min(1))
});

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

const roundUpdateSchema = z.object({
  round_id: z.string().min(1),
  round_number: z.number().int().positive().optional(),
  round_type: z.enum(["APTITUDE", "TECHNICAL_INTERVIEW", "HR_INTERVIEW", "GROUP_DISCUSSION", "CODING_TEST", "CUSTOM"]).optional(),
  label: z.string().min(1).optional(),
  scheduled_at: z.string().datetime().optional(),
  venue_or_link: z.string().min(1).optional(),
  is_final_round: z.boolean().optional(),
  duty_slots: z.array(dutySlotSchema).optional()
});

const roundDeleteSchema = z.object({
  round_id: z.string().min(1)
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
    const auth = await withAuth(request);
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

export async function PATCH(request: NextRequest) {
  try {
    const auth = await withAuth(request);
    const payload = roundUpdateSchema.parse(await request.json());

    if (
      payload.duty_slots !== undefined &&
      auth.role !== "ASSIGNMENT_TEAM" &&
      auth.role !== "CONVENER"
    ) {
      return errorResponse(403, "FORBIDDEN", "Only assignment team can edit duty slots");
    }

    const normalizedDutySlots = payload.duty_slots?.map((slot) => ({
      slot_id: slot.slot_id,
      start_time: new Date(slot.start_time),
      end_time: new Date(slot.end_time),
      duty_member_uids: slot.duty_member_uids
    }));

    if (normalizedDutySlots) {
      const seenDutyMembers = new Set<string>();

      for (const slot of normalizedDutySlots) {
        for (const dutyMemberUid of slot.duty_member_uids) {
          if (seenDutyMembers.has(dutyMemberUid)) {
            return errorResponse(400, "INVALID_REQUEST", "Duty member UIDs must be unique across duty slots");
          }

          seenDutyMembers.add(dutyMemberUid);
        }
      }
    }

    const existing = await getRoundById(payload.round_id);
    if (!existing) {
      return errorResponse(404, "ROUND_NOT_FOUND", "Round not found");
    }

    const updated = await updateRound(payload.round_id, {
      round_number: payload.round_number,
      round_type: payload.round_type,
      label: payload.label,
      scheduled_at: payload.scheduled_at ? new Date(payload.scheduled_at) : undefined,
      venue_or_link: payload.venue_or_link,
      is_final_round: payload.is_final_round,
      duty_slots: normalizedDutySlots
    });

    const dutySlotCount = normalizedDutySlots?.length;
    const dutyMemberCount = normalizedDutySlots?.reduce((count, slot) => count + slot.duty_member_uids.length, 0);

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ROUND_EDITED",
      entity_type: "round",
      entity_id: updated.round_id,
      season_id: updated.season_id,
      description: `Round ${updated.round_number} updated for company ${updated.company_id}`,
      metadata: {
        company_id: updated.company_id,
        round_type: updated.round_type,
        is_final_round: updated.is_final_round,
        ...(dutySlotCount !== undefined ? { duty_slot_count: dutySlotCount } : {}),
        ...(dutyMemberCount !== undefined ? { duty_member_count: dutyMemberCount } : {})
      }
    });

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

    return errorResponse(500, "UPDATE_ROUND_FAILED", "Unable to update round");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await withAuth(request);
    const payload = roundDeleteSchema.parse(await request.json());

    const existing = await getRoundById(payload.round_id);
    if (!existing) {
      return errorResponse(404, "ROUND_NOT_FOUND", "Round not found");
    }

    await deleteRound(payload.round_id);

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ROUND_DELETED",
      entity_type: "round",
      entity_id: existing.round_id,
      season_id: existing.season_id,
      description: `Round ${existing.round_number} deleted for company ${existing.company_id}`,
      metadata: {
        company_id: existing.company_id,
        round_type: existing.round_type,
        is_final_round: existing.is_final_round
      }
    });

    return NextResponse.json({
      success: true,
      data: { round_id: payload.round_id }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "DELETE_ROUND_FAILED", "Unable to delete round");
  }
}
