import { z } from "zod";

import { SEASON_STATUSES, SEASON_TYPES } from "@/types/enums";

export const seasonSchema = z.object({
  season_id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(SEASON_TYPES),
  status: z.enum(SEASON_STATUSES),
  master_columns: z.array(z.string().min(1)).default([]),
  student_id_column: z.string().min(1),
  master_locked: z.boolean().default(false),
  created_by: z.string().min(1),
  created_at: z.date(),
  activated_at: z.date().optional(),
  concluded_at: z.date().optional()
});

export const createSeasonInputSchema = seasonSchema.omit({
  created_at: true,
  activated_at: true,
  concluded_at: true
});

export const updateSeasonStatusInputSchema = z.object({
  status: z.enum(SEASON_STATUSES),
  activated_at: z.date().optional(),
  concluded_at: z.date().optional(),
  master_locked: z.boolean().optional()
});
