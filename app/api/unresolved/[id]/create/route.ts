import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { resolveByCreatingStudent } from "@/lib/db/unresolved-resolution";

const requireResolver = withRole(["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]);

const createSchema = z.object({
  student_id: z.string().min(1),
  data: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional()
});

type RouteParams = {
  params: {
    id: string;
  };
};

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const auth = await requireResolver(request);
    const payload = createSchema.parse(await request.json());

    const resolved = await resolveByCreatingStudent({
      unresolved_id: params.id,
      student_id: payload.student_id,
      data: payload.data,
      actor: {
        uid: auth.uid,
        email: auth.email,
        role: auth.role
      }
    });

    return NextResponse.json({
      success: true,
      data: resolved
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    const message = error instanceof Error ? error.message : "Failed to resolve unresolved ID by creating student";
    return errorResponse(400, "UNRESOLVED_CREATE_FAILED", message);
  }
}