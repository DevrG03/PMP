import { z } from "zod";

import { COMPANY_CATEGORIES, COMPANY_STATUSES, OFFER_TYPES } from "@/types/enums";

export const companySchema = z.object({
  company_id: z.string().min(1),
  season_id: z.string().min(1),
  name: z.string().min(1),
  sector: z.string().min(1),
  website: z.string().url().optional(),
  ctc_min_lpa: z.number().nonnegative(),
  ctc_max_lpa: z.number().nonnegative().optional(),
  effective_ctc_lpa: z.number().nonnegative(),
  offer_type: z.enum(OFFER_TYPES),
  category: z.enum(COMPANY_CATEGORIES),
  eligible_branches: z.array(z.string().min(1)).default([]),
  minimum_cgpa: z.number().min(0).max(10),
  assigned_crs: z.array(z.string().min(1)).default([]),
  status: z.enum(COMPANY_STATUSES),
  created_by: z.string().min(1),
  created_at: z.date(),
  updated_at: z.date()
});

export const createCompanyInputSchema = companySchema.omit({
  created_at: true,
  updated_at: true
});
