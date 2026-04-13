import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { getActiveSeason } from "@/lib/db/seasons";
import { adminAuth } from "@/lib/firebase/admin";
import { ROLES, Role } from "@/types/auth";

const requireConvener = withRole(["CONVENER"]);

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(ROLES)
});

const deleteUserSchema = z.object({
  uid: z.string().min(1)
});

function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

function getCurrentSeasonId(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  return month < 6 ? `${year}-spring` : `${year}-fall`;
}

export async function GET(request: NextRequest) {
  try {
    await requireConvener(request);

    const result = await adminAuth.listUsers(200);
    const data = result.users.map((user) => {
      const claimRole = user.customClaims?.role;

      return {
        uid: user.uid,
        email: user.email ?? "",
        role: isRole(claimRole) ? claimRole : "GENERAL"
      };
    });

    return NextResponse.json({
      success: true,
      data
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "LIST_USERS_FAILED", "Unable to list users");
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireConvener(request);
    const payload = createUserSchema.parse(await request.json());

    const user = await adminAuth.createUser({
      email: payload.email,
      password: payload.password
    });

    await adminAuth.setCustomUserClaims(user.uid, {
      role: payload.role
    });

    const activeSeason = await getActiveSeason();
    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ACCOUNT_CREATED",
      entity_type: "account",
      entity_id: user.uid,
      season_id: activeSeason?.season_id ?? getCurrentSeasonId(),
      description: `Account ${payload.email} created with role ${payload.role}`,
      metadata: {
        email: payload.email,
        role: payload.role
      }
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          uid: user.uid,
          email: payload.email,
          role: payload.role
        }
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "CREATE_USER_FAILED", "Unable to create user");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireConvener(request);
    const payload = deleteUserSchema.parse(await request.json());

    if (payload.uid === auth.uid) {
      return errorResponse(400, "SELF_DELETE_FORBIDDEN", "You cannot delete your own convener account");
    }

    const userToDelete = await adminAuth.getUser(payload.uid);

    await adminAuth.deleteUser(payload.uid);

    const activeSeason = await getActiveSeason();
    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ACCOUNT_DELETED",
      entity_type: "account",
      entity_id: payload.uid,
      season_id: activeSeason?.season_id ?? getCurrentSeasonId(),
      description: `Account ${userToDelete.email ?? payload.uid} deleted`,
      metadata: {
        uid: payload.uid,
        email: userToDelete.email ?? null,
        role: isRole(userToDelete.customClaims?.role) ? userToDelete.customClaims?.role : "GENERAL"
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        uid: payload.uid
      }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "DELETE_USER_FAILED", "Unable to delete user");
  }
}