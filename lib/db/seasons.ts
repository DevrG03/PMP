import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Season } from "@/types";
import type { SeasonStatus } from "@/types/enums";

const seasonsCol = adminDb.collection("seasons");

function toSeason(id: string, data: FirebaseFirestore.DocumentData): Season {
  return {
    season_id: id,
    name: data.name,
    type: data.type,
    status: data.status,
    master_columns: data.master_columns ?? [],
    student_id_column: data.student_id_column,
    master_locked: Boolean(data.master_locked),
    created_by: data.created_by,
    created_at: (data.created_at as Timestamp).toDate(),
    activated_at: data.activated_at ? (data.activated_at as Timestamp).toDate() : undefined,
    concluded_at: data.concluded_at ? (data.concluded_at as Timestamp).toDate() : undefined
  };
}

export async function listSeasons(): Promise<Season[]> {
  const snapshot = await seasonsCol.orderBy("created_at", "desc").get();
  return snapshot.docs.map((doc) => toSeason(doc.id, doc.data()));
}

export async function getSeasonById(seasonId: string): Promise<Season | null> {
  const doc = await seasonsCol.doc(seasonId).get();
  if (!doc.exists) return null;
  return toSeason(doc.id, doc.data()!);
}

export async function getActiveSeason(): Promise<Season | null> {
  const snapshot = await seasonsCol.where("status", "==", "ACTIVE").limit(1).get();
  if (snapshot.empty) return null;
  const doc = snapshot.docs[0];
  return toSeason(doc.id, doc.data());
}

export async function createSeason(input: {
  season_id: string;
  name: string;
  type: Season["type"];
  created_by: string;
  master_columns?: string[];
  student_id_column?: string;
}): Promise<Season> {
  const now = FieldValue.serverTimestamp();

  await seasonsCol.doc(input.season_id).set({
    name: input.name,
    type: input.type,
    status: "PRE_SEASON",
    master_columns: input.master_columns ?? [],
    student_id_column: input.student_id_column ?? "student_id",
    master_locked: false,
    created_by: input.created_by,
    created_at: now
  });

  const created = await getSeasonById(input.season_id);
  if (!created) throw new Error("Failed to create season");
  return created;
}

export async function updateSeasonStatus(seasonId: string, status: SeasonStatus): Promise<void> {
  const patch: Record<string, unknown> = {
    status
  };

  if (status === "ACTIVE") {
    patch.master_locked = true;
    patch.activated_at = FieldValue.serverTimestamp();
  }

  if (status === "CONCLUDED") {
    patch.concluded_at = FieldValue.serverTimestamp();
  }

  await seasonsCol.doc(seasonId).update(patch);
}
