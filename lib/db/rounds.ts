import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { Round } from "@/types";

const roundsCol = adminDb.collection("rounds");

function toRound(id: string, data: FirebaseFirestore.DocumentData): Round {
  return {
    round_id: data.round_id ?? id,
    company_id: data.company_id,
    season_id: data.season_id,
    round_number: data.round_number,
    round_type: data.round_type,
    label: data.label,
    scheduled_at: data.scheduled_at ? (data.scheduled_at as Timestamp).toDate() : undefined,
    venue_or_link: data.venue_or_link,
    status: data.status,
    is_final_round: Boolean(data.is_final_round),
    upload_id: data.upload_id,
    created_by: data.created_by,
    created_at: (data.created_at as Timestamp).toDate(),
    updated_at: (data.updated_at as Timestamp).toDate()
  };
}

export async function getRoundById(roundId: string): Promise<Round | null> {
  const doc = await roundsCol.doc(roundId).get();
  if (!doc.exists) return null;
  return toRound(doc.id, doc.data()!);
}

export async function listRoundsByCompany(companyId: string): Promise<Round[]> {
  const snapshot = await roundsCol.where("company_id", "==", companyId).orderBy("round_number", "asc").get();
  return snapshot.docs.map((doc) => toRound(doc.id, doc.data()));
}

export async function createRound(input: {
  company_id: string;
  season_id: string;
  round_number: number;
  round_type: Round["round_type"];
  label?: string;
  scheduled_at?: Date;
  venue_or_link?: string;
  is_final_round?: boolean;
  created_by: string;
}): Promise<Round> {
  const ref = roundsCol.doc();

  await ref.set({
    round_id: ref.id,
    company_id: input.company_id,
    season_id: input.season_id,
    round_number: input.round_number,
    round_type: input.round_type,
    label: input.label,
    scheduled_at: input.scheduled_at,
    venue_or_link: input.venue_or_link,
    status: "UPCOMING",
    is_final_round: input.is_final_round ?? false,
    created_by: input.created_by,
    created_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp()
  });

  const created = await getRoundById(ref.id);
  if (!created) throw new Error("Failed to create round");
  return created;
}

export async function markRoundUpload(roundId: string, uploadId: string, completed: boolean): Promise<void> {
  await roundsCol.doc(roundId).update({
    upload_id: uploadId,
    status: completed ? "COMPLETED" : "UPCOMING",
    updated_at: FieldValue.serverTimestamp()
  });
}
