import { z } from "zod";

import { ROUND_RESULTS } from "@/types/enums";

export const applicationStatusSchema = z
  .string()
  .regex(/^(REGISTERED|SELECTED|REJECTED|ROUND_\d+_CLEARED)$/);

export const applicationRoundHistorySchema = z.object({
  round_number: z.number().int().positive(),
  round_type: z.enum([
    "APTITUDE",
    "TECHNICAL_INTERVIEW",
    "HR_INTERVIEW",
    "GROUP_DISCUSSION",
    "CODING_TEST",
    "CUSTOM"
  ]),
  result: z.enum(ROUND_RESULTS),
  upload_id: z.string().min(1),
  processed_at: z.date()
});

export const applicationSchema = z.object({
  app_id: z.string().min(1),
  student_id: z.string().min(1),
  company_id: z.string().min(1),
  season_id: z.string().min(1),
  status: applicationStatusSchema,
  current_round: z.number().int().positive(),
  round_history: z.array(applicationRoundHistorySchema).default([]),
  registered_at: z.date(),
  updated_at: z.date()
});

export const createApplicationInputSchema = applicationSchema.omit({
  registered_at: true,
  updated_at: true
});
