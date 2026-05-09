import { z } from "zod";

import { ROUND_STATUSES, ROUND_TYPES } from "@/types/enums";

export const dutySlotSchema = z.object({
  slot_id: z.string().min(1),
  start_time: z.date(),
  end_time: z.date(),
  duty_member_uids: z.array(z.string().min(1))
});

export const roundSchema = z.object({
  round_id: z.string().min(1),
  company_id: z.string().min(1),
  season_id: z.string().min(1),
  round_number: z.number().int().positive(),
  round_type: z.enum(ROUND_TYPES),
  label: z.string().min(1).optional(),
  scheduled_at: z.date().optional(),
  venue_or_link: z.string().min(1).optional(),
  status: z.enum(ROUND_STATUSES),
  is_final_round: z.boolean().default(false),
  duty_slots: z.array(dutySlotSchema).optional(),
  upload_id: z.string().min(1).optional(),
  created_by: z.string().min(1),
  created_at: z.date(),
  updated_at: z.date()
});

export const createRoundInputSchema = roundSchema.omit({
  created_at: true,
  updated_at: true
});
