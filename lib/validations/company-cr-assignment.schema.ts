import { z } from "zod";

/**
 * Schema for granular CR assignment operations on a company.
 * 
 * Provides semantic control over CR assignments instead of full array replacement.
 * Prevents accidental data loss and makes operations explicit.
 * 
 * Usage:
 * - ADD: Assigns a CR to a company if not already assigned
 * - REMOVE: Unassigns a CR from a company if assigned
 */
export const assignCRSchema = z.object({
  company_id: z.string().min(1, "company_id is required"),
  cr_uid: z.string().min(1, "cr_uid is required"),
  action: z.enum(["ADD", "REMOVE"], {
    errorMap: () => ({ message: "action must be either 'ADD' or 'REMOVE'" })
  })
});

export type AssignCRPayload = z.infer<typeof assignCRSchema>;
