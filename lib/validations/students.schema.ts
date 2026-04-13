import { z } from "zod";

import { STUDENT_PLACEMENT_STATUSES } from "@/types/enums";

const scalarValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const standingOfferSchema = z.object({
  company_id: z.string().min(1),
  company_name: z.string().min(1),
  offer_type: z.enum(["J", "WI_PLUS_J", "WI", "SI"]),
  effective_ctc_lpa: z.number().nonnegative(),
  category: z.enum(["CAT_I", "CAT_II"])
});

export const studentStatusOverrideSchema = z.object({
  changed_by: z.string().min(1),
  from_status: z.enum(STUDENT_PLACEMENT_STATUSES),
  to_status: z.enum(STUDENT_PLACEMENT_STATUSES),
  reason: z.string().min(1),
  changed_at: z.date()
});

export const studentSchema = z.object({
  student_id: z.string().min(1),
  season_id: z.string().min(1),
  data: z.record(scalarValueSchema),
  source_file: z.string().min(1).optional(),
  placement_status: z.enum(STUDENT_PLACEMENT_STATUSES),
  standing_offer: standingOfferSchema.optional(),
  companies_applied: z.array(z.string().min(1)).default([]),
  status_overrides: z.array(studentStatusOverrideSchema).default([]),
  created_at: z.date(),
  updated_at: z.date()
});

export const createStudentInputSchema = studentSchema.omit({
  created_at: true,
  updated_at: true
});

export const updateStudentStatusInputSchema = z.object({
  status: z.enum(STUDENT_PLACEMENT_STATUSES),
  reason: z.string().min(1),
  standing_offer: standingOfferSchema.optional()
});
