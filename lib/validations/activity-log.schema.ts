import { z } from "zod";

import { ACTIVITY_ACTION_TYPES, ACTIVITY_ENTITY_TYPES } from "@/types/enums";
import { ROLES } from "@/types/auth";

export const activityLogSchema = z.object({
  log_id: z.string().min(1),
  actor_uid: z.string().min(1),
  actor_email: z.string().email().optional(),
  actor_role: z.enum(ROLES),
  action_type: z.enum(ACTIVITY_ACTION_TYPES),
  entity_type: z.enum(ACTIVITY_ENTITY_TYPES),
  entity_id: z.string().min(1),
  season_id: z.string().min(1),
  description: z.string().min(1),
  metadata: z.record(z.unknown()).optional(),
  created_at: z.date()
});

export const createActivityLogInputSchema = activityLogSchema.omit({
  created_at: true
});
