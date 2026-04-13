import { z } from "zod";

import { UPLOAD_STATUSES, UPLOAD_TYPES } from "@/types/enums";

export const csvUploadSchema = z.object({
  upload_id: z.string().min(1),
  season_id: z.string().min(1),
  company_id: z.string().min(1).optional(),
  round_id: z.string().min(1).optional(),
  upload_type: z.enum(UPLOAD_TYPES),
  source_label: z.string().min(1).optional(),
  id_column: z.string().min(1),
  file_name: z.string().min(1),
  uploaded_by: z.string().min(1),
  uploaded_at: z.date(),
  total_rows: z.number().int().nonnegative(),
  matched_count: z.number().int().nonnegative(),
  unresolved_count: z.number().int().nonnegative(),
  status: z.enum(UPLOAD_STATUSES),
  preview_snapshot_path: z.string().min(1).optional(),
  committed_at: z.date().optional()
});

export const createCsvUploadInputSchema = csvUploadSchema.omit({
  uploaded_at: true,
  committed_at: true
});
