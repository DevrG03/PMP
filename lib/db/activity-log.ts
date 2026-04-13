import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { ActivityLog } from "@/types";

const activityLogCol = adminDb.collection("activity_log");

function parseCreatedAt(value: unknown, fallback: "epoch" | "now" = "epoch"): Date {
  if (value instanceof Timestamp) {
    return value.toDate();
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? (fallback === "now" ? new Date() : new Date(0)) : value;
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  return fallback === "now" ? new Date() : new Date(0);
}

function toActivityLog(
  id: string,
  data: FirebaseFirestore.DocumentData,
  createdAtFallback: "epoch" | "now" = "epoch"
): ActivityLog {
  return {
    log_id: data.log_id ?? id,
    actor_uid: data.actor_uid,
    actor_email: data.actor_email,
    actor_role: data.actor_role,
    action_type: data.action_type,
    entity_type: data.entity_type,
    entity_id: data.entity_id,
    season_id: data.season_id,
    description: data.description,
    metadata: data.metadata,
    created_at: parseCreatedAt(data.created_at, createdAtFallback)
  };
}

export async function createActivityLog(input: Omit<ActivityLog, "log_id" | "created_at">): Promise<ActivityLog> {
  const ref = activityLogCol.doc();

  await ref.set({
    log_id: ref.id,
    ...input,
    created_at: FieldValue.serverTimestamp()
  });

  const doc = await ref.get();
  return toActivityLog(doc.id, doc.data()!, "now");
}

export async function listActivityLogBySeason(seasonId: string, limitCount = 100): Promise<ActivityLog[]> {
  const cappedLimit = Math.min(Math.max(limitCount * 3, limitCount), 1000);

  const snapshot = await activityLogCol
    .where("season_id", "==", seasonId)
    .limit(cappedLimit)
    .get();

  return snapshot.docs
    .map((doc) => toActivityLog(doc.id, doc.data()))
    .sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
    .slice(0, limitCount);
}
