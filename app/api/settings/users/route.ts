import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { AuthError, errorResponse, withAuth, withRole } from "@/lib/auth-middleware";
import { createActivityLog } from "@/lib/db/activity-log";
import { createUser, getUser, getUsers, updateUserName } from "@/lib/db/users";
import { getActiveSeason } from "@/lib/db/seasons";
import { adminAuth } from "@/lib/firebase/admin";
import { ROLES, Role } from "@/types/auth";
import { updateUserNameSchema } from "@/lib/validations/users.schema";

const requireAccountAdmin = withRole(["CONVENER", "DEPUTY_CONVENER"]);
const requireNameEditor = withRole(["CONVENER", "DEPUTY_CONVENER"]);

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(ROLES),
  name: z.string().max(255).optional()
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

function resolveRole(value: unknown): Role {
  return isRole(value) ? value : "GENERAL";
}

async function backfillFirestoreUser(uid: string) {
  const authUser = await adminAuth.getUser(uid);

  return createUser({
    uid: authUser.uid,
    email: authUser.email ?? "",
    role: resolveRole(authUser.customClaims?.role),
    name: ""
  });
}

async function getOrBackfillFirestoreUser(uid: string) {
  const existingUser = await getUser(uid);
  if (existingUser) {
    return existingUser;
  }

  return backfillFirestoreUser(uid);
}

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const result = await adminAuth.listUsers(200);
    const uids = result.users.map((user) => user.uid);

    // Fetch user data from Firestore to get names
    let firestoreUsers: Record<string, Awaited<ReturnType<typeof getOrBackfillFirestoreUser>>> = {};
    if (uids.length > 0) {
      try {
        const usersData = await getUsers(uids);
        firestoreUsers = Object.fromEntries(usersData.map((u) => [u.uid, u]));

        await Promise.all(
          result.users
            .filter((user) => !firestoreUsers[user.uid])
            .map(async (user) => {
              firestoreUsers[user.uid] = await getOrBackfillFirestoreUser(user.uid);
            })
        );
      } catch (error) {
        // Log but don't fail if Firestore fetch fails
        console.error("Failed to fetch user names from Firestore:", error);
      }
    }

    const data = result.users.map((user) => {
      const claimRole = user.customClaims?.role;
      const fsUser = firestoreUsers[user.uid];

      return {
        uid: user.uid,
        email: user.email ?? "",
        role: isRole(claimRole) ? claimRole : "GENERAL",
        name: fsUser?.name || undefined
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
    const auth = await requireAccountAdmin(request);
    const payload = createUserSchema.parse(await request.json());

    const user = await adminAuth.createUser({
      email: payload.email,
      password: payload.password
    });

    await adminAuth.setCustomUserClaims(user.uid, {
      role: payload.role
    });

    // Create user document in Firestore with name
    await createUser({
      uid: user.uid,
      email: payload.email,
      role: payload.role,
      name: payload.name
    });

    const activeSeason = await getActiveSeason();
    const metadata: Record<string, any> = {
      email: payload.email,
      role: payload.role
    };

    if (payload.name) {
      metadata.name = payload.name;
    }

    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "ACCOUNT_CREATED",
      entity_type: "account",
      entity_id: user.uid,
      season_id: activeSeason?.season_id ?? getCurrentSeasonId(),
      description: `Account ${payload.email} created with role ${payload.role}`,
      metadata
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          uid: user.uid,
          email: payload.email,
          role: payload.role,
          name: payload.name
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
    const auth = await requireAccountAdmin(request);
    const payload = deleteUserSchema.parse(await request.json());

    if (payload.uid === auth.uid) {
      return errorResponse(400, "SELF_DELETE_FORBIDDEN", "You cannot delete your own account");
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

export async function PUT(request: NextRequest) {
  try {
    const auth = await requireNameEditor(request);
    const payload = updateUserNameSchema.parse(await request.json());

    await getOrBackfillFirestoreUser(payload.uid);

    // Update user name in Firestore
    const updatedUser = await updateUserName(payload);

    const activeSeason = await getActiveSeason();
    await createActivityLog({
      actor_uid: auth.uid,
      actor_email: auth.email,
      actor_role: auth.role,
      action_type: "USER_NAME_UPDATED",
      entity_type: "account",
      entity_id: payload.uid,
      season_id: activeSeason?.season_id ?? getCurrentSeasonId(),
      description: `User name updated for ${payload.uid}`,
      metadata: {
        uid: payload.uid,
        name: payload.name
      }
    });

    return NextResponse.json({
      success: true,
      data: {
        uid: updatedUser.uid,
        email: updatedUser.email,
        role: updatedUser.role,
        name: updatedUser.name
      }
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    if (error instanceof z.ZodError) {
      return errorResponse(400, "INVALID_REQUEST", error.issues.map((issue) => issue.message).join(", "));
    }

    return errorResponse(500, "UPDATE_USER_FAILED", "Unable to update user");
  }
}