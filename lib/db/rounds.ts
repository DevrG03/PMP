import "server-only";

import { FieldValue, Timestamp } from "firebase-admin/firestore";

import { adminDb } from "@/lib/firebase/admin";
import type { DutySlot, Round } from "@/types";

const roundsCol = adminDb.collection("rounds");

function parseTimestampLike(value: unknown): Date | undefined {
  if (!value) return undefined;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? undefined : value;
  }

  if (value instanceof Timestamp) {
    const parsed = value.toDate();
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }

  if (typeof value === "object") {
    const candidate = value as {
      toDate?: () => Date;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };

    if (typeof candidate.toDate === "function") {
      const parsed = candidate.toDate();
      return parsed instanceof Date && !Number.isNaN(parsed.getTime()) ? parsed : undefined;
    }

    const seconds =
      typeof candidate.seconds === "number"
        ? candidate.seconds
        : typeof candidate._seconds === "number"
          ? candidate._seconds
          : undefined;

    const nanoseconds =
      typeof candidate.nanoseconds === "number"
        ? candidate.nanoseconds
        : typeof candidate._nanoseconds === "number"
          ? candidate._nanoseconds
          : 0;

    if (typeof seconds === "number") {
      const parsed = new Date(seconds * 1000 + Math.floor(nanoseconds / 1_000_000));
      return Number.isNaN(parsed.getTime()) ? undefined : parsed;
    }
  }

  return undefined;
}

function parseDutySlot(value: unknown): DutySlot | undefined {
  if (!value || typeof value !== "object") return undefined;

  const candidate = value as {
    slot_id?: unknown;
    start_time?: unknown;
    end_time?: unknown;
    duty_member_uids?: unknown;
  };

  const slotId = typeof candidate.slot_id === "string" ? candidate.slot_id : undefined;
  const startTime = parseTimestampLike(candidate.start_time);
  const endTime = parseTimestampLike(candidate.end_time);
  const dutyMemberUids = Array.isArray(candidate.duty_member_uids)
    ? candidate.duty_member_uids.filter((uid): uid is string => typeof uid === "string" && uid.length > 0)
    : undefined;

  if (!slotId || !startTime || !endTime || !dutyMemberUids) return undefined;

  return {
    slot_id: slotId,
    start_time: startTime,
    end_time: endTime,
    duty_member_uids: dutyMemberUids
  };
}

function parseDutySlots(value: unknown): DutySlot[] {
  if (!Array.isArray(value)) return [];

  return value.map(parseDutySlot).filter((slot): slot is DutySlot => Boolean(slot));
}

function toRound(id: string, data: FirebaseFirestore.DocumentData): Round {
  const createdAt = parseTimestampLike(data.created_at) ?? new Date(0);
  const updatedAt = parseTimestampLike(data.updated_at) ?? createdAt;

  return {
    round_id: data.round_id ?? id,
    company_id: data.company_id,
    season_id: data.season_id,
    round_number: data.round_number,
    round_type: data.round_type,
    label: data.label,
    scheduled_at: parseTimestampLike(data.scheduled_at),
    venue_or_link: data.venue_or_link,
    status: data.status,
    is_final_round: Boolean(data.is_final_round),
    duty_slots: parseDutySlots(data.duty_slots),
    upload_id: data.upload_id,
    created_by: data.created_by,
    created_at: createdAt,
    updated_at: updatedAt
  };
}

export async function getRoundById(roundId: string): Promise<Round | null> {
  const doc = await roundsCol.doc(roundId).get();
  if (!doc.exists) return null;
  return toRound(doc.id, doc.data()!);
}

export async function listRoundsByCompany(companyId: string): Promise<Round[]> {
  const snapshot = await roundsCol.where("company_id", "==", companyId).get();
  return snapshot.docs.map((doc) => toRound(doc.id, doc.data())).sort((a, b) => a.round_number - b.round_number);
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
  duty_slots?: DutySlot[];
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
    duty_slots: input.duty_slots ?? [],
    created_by: input.created_by,
    created_at: FieldValue.serverTimestamp(),
    updated_at: FieldValue.serverTimestamp()
  });

  const created = await getRoundById(ref.id);
  if (!created) throw new Error("Failed to create round");
  return created;
}

export async function updateRound(
  roundId: string,
  patch: Partial<{
    round_number: Round["round_number"];
    round_type: Round["round_type"];
    label: Round["label"];
    scheduled_at: Round["scheduled_at"];
    venue_or_link: Round["venue_or_link"];
    is_final_round: Round["is_final_round"];
    duty_slots: DutySlot[];
  }>
): Promise<Round> {
  const updateData: Record<string, unknown> = {
    updated_at: FieldValue.serverTimestamp()
  };

  if (patch.round_number !== undefined) updateData.round_number = patch.round_number;
  if (patch.round_type !== undefined) updateData.round_type = patch.round_type;
  if (patch.label !== undefined) updateData.label = patch.label;
  if (patch.scheduled_at !== undefined) updateData.scheduled_at = patch.scheduled_at;
  if (patch.venue_or_link !== undefined) updateData.venue_or_link = patch.venue_or_link;
  if (patch.is_final_round !== undefined) updateData.is_final_round = patch.is_final_round;
  if (patch.duty_slots !== undefined) updateData.duty_slots = patch.duty_slots;

  await roundsCol.doc(roundId).update(updateData);

  const updated = await getRoundById(roundId);
  if (!updated) throw new Error("Failed to update round");
  return updated;
}

export async function deleteRound(roundId: string): Promise<void> {
  await roundsCol.doc(roundId).delete();
}

export async function markRoundUpload(roundId: string, uploadId: string, completed: boolean): Promise<void> {
  await roundsCol.doc(roundId).update({
    upload_id: uploadId,
    status: completed ? "COMPLETED" : "UPCOMING",
    updated_at: FieldValue.serverTimestamp()
  });
}
