import { adminDb } from "@/lib/firebase/admin";
import type { User } from "@/types/auth";
import type { UpdateUserName } from "@/lib/validations/users.schema";
import { updateUserNameSchema, userSchema } from "@/lib/validations/users.schema";
import { Timestamp } from "firebase-admin/firestore";
import type { DocumentSnapshot } from "firebase-admin/firestore";

function formatErrorForLog(error: unknown): string {
  if (error instanceof Error) {
    return error.stack || error.message;
  }

  try {
    return String(error);
  } catch {
    return "Unknown error";
  }
}

function toDateValue(value: unknown): Date {
  if (value instanceof Date) {
    return value;
  }

  if (value && typeof value === "object") {
    const maybeValue = value as {
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };

    if (typeof maybeValue.toDate === "function") {
      return maybeValue.toDate();
    }

    const seconds = maybeValue.seconds ?? maybeValue._seconds;
    const nanoseconds = maybeValue.nanoseconds ?? maybeValue._nanoseconds;
    if (typeof seconds === "number" || typeof nanoseconds === "number") {
      return new Date(
        Number(seconds ?? 0) * 1000 + Math.floor(Number(nanoseconds ?? 0) / 1_000_000)
      );
    }
  }

  return new Date();
}

/**
 * Get a user by UID
 */
export async function getUser(uid: string): Promise<User | null> {
  try {
    const doc = await adminDb.collection("users").doc(uid).get();
    if (!doc.exists) {
      return null;
    }
    const data = doc.data();
    if (!data) {
      return null;
    }
    return userSchema.parse({
      uid: doc.id,
      ...data,
      created_at: toDateValue(data.created_at),
      updated_at: toDateValue(data.updated_at),
    });
  } catch (error) {
    console.error(`Failed to get user ${uid}: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Get multiple users by UIDs
 */
export async function getUsers(uids: string[]): Promise<User[]> {
  if (uids.length === 0) {
    return [];
  }

  try {
    const docs = await Promise.all(
      uids.map((uid) => adminDb.collection("users").doc(uid).get())
    );

    return docs
      .filter((doc) => doc.exists)
      .map((doc: DocumentSnapshot) => {
        const data = doc.data();
        if (!data) {
          throw new Error(`User ${doc.id} has no data`);
        }
        return userSchema.parse({
          uid: doc.id,
          ...data,
          created_at: toDateValue(data.created_at),
          updated_at: toDateValue(data.updated_at),
        });
      });
  } catch (error) {
    console.error(`Failed to get users: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Create a new user
 */
export async function createUser(user: Omit<User, "created_at" | "updated_at">): Promise<User> {
  try {
    const now = Timestamp.now();
    const userData = {
      ...user,
      created_at: now,
      updated_at: now,
    };

    await adminDb.collection("users").doc(user.uid).set(userData);

    return userSchema.parse({
      ...userData,
      created_at: now.toDate(),
      updated_at: now.toDate(),
    });
  } catch (error) {
    console.error(`Failed to create user ${user.uid}: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Update user name
 */
export async function updateUserName(data: UpdateUserName): Promise<User> {
  try {
    const validated = updateUserNameSchema.parse(data);
    const now = Timestamp.now();

    await adminDb.collection("users").doc(validated.uid).update({
      name: validated.name || "",
      updated_at: now,
    });

    const updated = await getUser(validated.uid);
    if (!updated) {
      throw new Error(`User ${validated.uid} not found after update`);
    }
    return updated;
  } catch (error) {
    console.error(`Failed to update user name for ${data.uid}: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Update any user fields (admin only)
 */
export async function updateUser(uid: string, updates: Partial<User>): Promise<User> {
  try {
    const now = Timestamp.now();
    const userData = {
      ...updates,
      updated_at: now,
    };

    // Remove fields that shouldn't be updated
    delete userData.uid;
    delete userData.created_at;

    await adminDb.collection("users").doc(uid).update(userData);

    const updated = await getUser(uid);
    if (!updated) {
      throw new Error(`User ${uid} not found after update`);
    }
    return updated;
  } catch (error) {
    console.error(`Failed to update user ${uid}: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Delete a user
 */
export async function deleteUser(uid: string): Promise<void> {
  try {
    await adminDb.collection("users").doc(uid).delete();
  } catch (error) {
    console.error(`Failed to delete user ${uid}: ${formatErrorForLog(error)}`);
    throw error;
  }
}

/**
 * Get all users by role
 */
export async function getUsersByRole(role: string): Promise<User[]> {
  try {
    const docs = await adminDb.collection("users").where("role", "==", role).get();

    return docs.docs
      .map((doc: DocumentSnapshot) => {
        const data = doc.data();
        if (!data) {
          throw new Error(`User ${doc.id} has no data`);
        }
        return userSchema.parse({
          uid: doc.id,
          ...data,
          created_at: toDateValue(data.created_at),
          updated_at: toDateValue(data.updated_at),
        });
      });
  } catch (error) {
    console.error(`Failed to get users by role ${role}: ${formatErrorForLog(error)}`);
    throw error;
  }
}
