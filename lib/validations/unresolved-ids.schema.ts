import { z } from "zod";

import { UNRESOLVED_STATUSES, UPLOAD_TYPES } from "@/types/enums";

const scalarValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const unresolvedIdSchema = z.object({
  unresolved_id: z.string().min(1),
  student_id_raw: z.string().min(1),
  upload_id: z.string().min(1),
  upload_type: z.enum(UPLOAD_TYPES),
  company_id: z.string().min(1).optional(),
  round_id: z.string().min(1).optional(),
  season_id: z.string().min(1),
  status: z.enum(UNRESOLVED_STATUSES),
  row_data: z.record(scalarValueSchema).optional(),
  resolved_to_student_id: z.string().min(1).optional(),
  resolution_reason: z.string().min(1).optional(),
  resolved_by: z.string().min(1).optional(),
  resolved_at: z.date().optional(),
  created_at: z.date()
});

export const unresolvedDecisionSchema = z.object({
  status: z.enum(["RESOLVED_MAPPED", "RESOLVED_CREATED", "IGNORED"]),
  resolved_to_student_id: z.string().min(1).optional(),
  resolution_reason: z.string().min(1),
  resolved_by: z.string().min(1),
  resolved_at: z.date()
});
