import { z } from "zod";

export const updateUserNameSchema = z.object({
  uid: z.string().min(1, "User ID is required"),
  name: z.string().max(255, "Name must be 255 characters or less").optional(),
});

export type UpdateUserName = z.infer<typeof updateUserNameSchema>;

export const userSchema = z.object({
  uid: z.string().min(1),
  email: z.string().email("Invalid email format"),
  role: z.enum([
    "CONVENER",
    "DEPUTY_CONVENER",
    "ASSIGNMENT_TEAM",
    "COMPANY_MANAGER",
    "CR",
    "GENERAL"
  ]),
  name: z.string().max(255).optional(),
  created_at: z.date(),
  updated_at: z.date(),
});

export type User = z.infer<typeof userSchema>;
