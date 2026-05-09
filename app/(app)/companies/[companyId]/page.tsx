"use client";

import { useEffect, useMemo, useState } from "react";
import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { queryKeys, useCompanies, useRounds } from "@/hooks/useTrackSheet";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Calendar, ChevronLeft, DollarSign, Globe, MapPin, Plus, Trash2, UserPlus, X } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { RoundCard } from "@/components/companies/RoundCard";
import { UploadZone } from "@/components/upload/UploadZone";
import { ROUND_TYPES } from "@/types/enums";
import type { DutySlot, Round } from "@/types";
import type { User } from "@/types/auth";

type UploadPreviewData = {
  upload_id: string;
  matched: Array<{
    row_number: number;
    student_id: string;
    student_status_after: string;
    application_after: {
      status: string;
      current_round: number;
    };
  }>;
  unresolved: Array<{
    row_number: number;
    student_id_raw: string;
    reason: string;
  }>;
  will_reject: Array<{
    row_number: number;
    student_id_raw: string;
    reason: string;
  }>;
  counts: {
    total_rows: number;
    matched: number;
    unresolved: number;
    will_reject: number;
  };
};

type ApiError = {
  error?: {
    message?: string;
  };
};

type UploadType = "SHORTLIST" | "SELECTION";

type ScheduleRoundFormState = {
  round_number: string;
  round_type: (typeof ROUND_TYPES)[number];
  label: string;
  scheduled_at: string;
  venue_or_link: string;
  is_final_round: boolean;
};

type DutySlotDraft = {
  slot_id: string;
  start_time: string;
  end_time: string;
  duty_member_uids: string[];
};

type DutyFeedbackState = {
  type: "success" | "error";
  message: string;
};

const DEFAULT_SCHEDULE_ROUND_FORM: ScheduleRoundFormState = {
  round_number: "",
  round_type: ROUND_TYPES[0],
  label: "",
  scheduled_at: "",
  venue_or_link: "",
  is_final_round: false
};

function toDatetimeLocalValue(value?: string | Date | null) {
  if (!value) {
    return "";
  }

  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const offsetMinutes = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offsetMinutes * 60_000);

  return localDate.toISOString().slice(0, 16);
}

function generateDutySlotId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }

  return `duty-slot-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createDutySlotDraft(slot?: DutySlot | null): DutySlotDraft {
  return {
    slot_id: slot?.slot_id ?? generateDutySlotId(),
    start_time: toDatetimeLocalValue(slot?.start_time),
    end_time: toDatetimeLocalValue(slot?.end_time),
    duty_member_uids: slot?.duty_member_uids ? [...slot.duty_member_uids] : []
  };
}

function formatDutySlotDateTime(value?: string | Date | null) {
  if (!value) {
    return "";
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function formatDutySlotTimeRange(startTime?: string | Date | null, endTime?: string | Date | null) {
  if (!startTime || !endTime) {
    return formatDutySlotDateTime(startTime) || formatDutySlotDateTime(endTime) || "No time set";
  }

  const startDate = startTime instanceof Date ? startTime : new Date(startTime);
  const endDate = endTime instanceof Date ? endTime : new Date(endTime);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return "No time set";
  }

  const startDateLabel = startDate.toLocaleDateString(undefined, { dateStyle: "medium" });
  const endDateLabel = endDate.toLocaleDateString(undefined, { dateStyle: "medium" });
  const startTimeLabel = startDate.toLocaleTimeString(undefined, { timeStyle: "short" });
  const endTimeLabel = endDate.toLocaleTimeString(undefined, { timeStyle: "short" });

  if (startDateLabel === endDateLabel) {
    return `${startDateLabel}, ${startTimeLabel} - ${endTimeLabel}`;
  }

  return `${startDateLabel}, ${startTimeLabel} - ${endDateLabel}, ${endTimeLabel}`;
}

function getRoundEditFormState(round: { round_number: number; round_type: ScheduleRoundFormState["round_type"]; label?: string; scheduled_at?: string | Date | null; venue_or_link?: string | null; is_final_round: boolean }): ScheduleRoundFormState {
  return {
    round_number: String(round.round_number),
    round_type: round.round_type,
    label: round.label ?? "",
    scheduled_at: toDatetimeLocalValue(round.scheduled_at),
    venue_or_link: round.venue_or_link ?? "",
    is_final_round: round.is_final_round
  };
}

export default function CompanyDetailPage() {
  const queryClient = useQueryClient();
  const { season } = useActiveSeason();
  const { user } = useCurrentUser();
  const params = useParams();
  const companyId = params.companyId as string;

  const { data: companies = [], isLoading: companiesLoading } = useCompanies(season.id);
  const { data: rounds = [], isLoading: roundsLoading } = useRounds(companyId);
  const [selectedRoundId, setSelectedRoundId] = useState("");
  const [preview, setPreview] = useState<UploadPreviewData | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [scheduleForm, setScheduleForm] = useState<ScheduleRoundFormState>(DEFAULT_SCHEDULE_ROUND_FORM);
  const [scheduleFeedback, setScheduleFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isSchedulingRound, setIsSchedulingRound] = useState(false);
  const [editingRoundId, setEditingRoundId] = useState<string | null>(null);
  const [roundEditForm, setRoundEditForm] = useState<ScheduleRoundFormState>(DEFAULT_SCHEDULE_ROUND_FORM);
  const [roundEditFeedback, setRoundEditFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isUpdatingRound, setIsUpdatingRound] = useState(false);
  const [deletingRoundId, setDeletingRoundId] = useState<string | null>(null);
  const [dutyEditingRoundId, setDutyEditingRoundId] = useState<string | null>(null);
  const [dutyDraftSlots, setDutyDraftSlots] = useState<DutySlotDraft[]>([]);
  const [dutyMemberSelections, setDutyMemberSelections] = useState<Record<string, string>>({});
  const [dutyFeedback, setDutyFeedback] = useState<DutyFeedbackState | null>(null);
  const [isSavingDuty, setIsSavingDuty] = useState(false);
  const [crUidInput, setCrUidInput] = useState("");
  const [crFeedback, setCrFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isAddingCr, setIsAddingCr] = useState(false);
  const [removingCrUid, setRemovingCrUid] = useState<string | null>(null);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);

  const company = companies.find((c) => c.company_id === companyId);
  const selectedRound = useMemo(
    () => rounds.find((round) => round.round_id === selectedRoundId),
    [rounds, selectedRoundId]
  );
  const editingRound = useMemo(
    () => rounds.find((round) => round.round_id === editingRoundId) ?? null,
    [rounds, editingRoundId]
  );
  const dutyEditingRound = useMemo(
    () => rounds.find((round) => round.round_id === dutyEditingRoundId) ?? null,
    [rounds, dutyEditingRoundId]
  );
  const upcomingRound = useMemo(() => {
    const upcomingRounds = rounds.filter((round) => round.status === "UPCOMING");

    return upcomingRounds.sort((first, second) => {
      const firstScheduledAt = first.scheduled_at ? new Date(first.scheduled_at).getTime() : null;
      const secondScheduledAt = second.scheduled_at ? new Date(second.scheduled_at).getTime() : null;

      if (firstScheduledAt !== null && secondScheduledAt !== null) {
        return firstScheduledAt - secondScheduledAt;
      }

      if (firstScheduledAt !== null) {
        return -1;
      }

      if (secondScheduledAt !== null) {
        return 1;
      }

      return first.round_number - second.round_number;
    })[0];
  }, [rounds]);
  const uploadType: UploadType = selectedRound?.is_final_round ? "SELECTION" : "SHORTLIST";

  useEffect(() => {
    if (rounds.length === 0) {
      setSelectedRoundId("");
      return;
    }

    const hasSelection = rounds.some((round) => round.round_id === selectedRoundId);
    if (!hasSelection) {
      setSelectedRoundId(rounds[0].round_id);
    }
  }, [rounds, selectedRoundId]);

  useEffect(() => {
    if (!editingRoundId) {
      return;
    }

    if (!editingRound) {
      setEditingRoundId(null);
      setRoundEditForm(DEFAULT_SCHEDULE_ROUND_FORM);
      setRoundEditFeedback(null);
    }
  }, [editingRound, editingRoundId]);

  useEffect(() => {
    if (!dutyEditingRoundId) {
      return;
    }

    if (!dutyEditingRound) {
      setDutyEditingRoundId(null);
      setDutyDraftSlots([]);
      setDutyMemberSelections({});
      setDutyFeedback(null);
    }
  }, [dutyEditingRound, dutyEditingRoundId]);

  // Fetch users list for CR assignment
  useEffect(() => {
    const fetchUsers = async () => {
      setIsLoadingUsers(true);
      setUsersError(null);

      try {
        const response = await fetch("/api/settings/users", {
          method: "GET",
          credentials: "include"
        });

        const payload = (await response.json()) as { success?: boolean; data?: User[] } & ApiError;

        if (!response.ok || !payload.success || !payload.data) {
          throw new Error(toErrorMessage(payload, "Failed to fetch users"));
        }

        setUsersList(payload.data);
      } catch (error) {
        setUsersError(error instanceof Error ? error.message : "Failed to fetch users");
      } finally {
        setIsLoadingUsers(false);
      }
    };

    if (user?.role === "ASSIGNMENT_TEAM" || user?.role === "CONVENER") {
      fetchUsers();
    }
  }, [user?.role]);

  // Helper function to get user display name
  const getUserDisplay = (uid: string): string => {
    const user = usersList.find((u) => u.uid === uid);
    if (user?.name) {
      return `${user.name} (${uid})`;
    }
    return uid;
  };

  // Get available users for assignment (excluding already assigned)
  const availableUsers = useMemo(() => {
    if (!company) return [];
    return usersList.filter(
      (u) => !company.assigned_crs.includes(u.uid)
    );
  }, [usersList, company]);

  const isAssignmentTeam = user?.role === "ASSIGNMENT_TEAM";
  const canManageDuties = user?.role === "ASSIGNMENT_TEAM" || user?.role === "CONVENER";

  const getDutyMemberName = (uid: string) => {
    const matchingUser = usersList.find((item) => item.uid === uid);

    return matchingUser?.name?.trim() || "Unnamed duty member";
  };

  const openDutyManager = (round: Round) => {
    setDutyEditingRoundId(round.round_id);
    setDutyDraftSlots(
      round.duty_slots && round.duty_slots.length > 0
        ? round.duty_slots.map((slot) => createDutySlotDraft(slot))
        : [createDutySlotDraft()]
    );
    setDutyMemberSelections({});
    setDutyFeedback(null);
  };

  const cancelDutyManager = () => {
    setDutyEditingRoundId(null);
    setDutyDraftSlots([]);
    setDutyMemberSelections({});
    setDutyFeedback(null);
  };

  const updateDutySlotField = <K extends keyof Pick<DutySlotDraft, "start_time" | "end_time">>(
    slotId: string,
    field: K,
    value: DutySlotDraft[K]
  ) => {
    setDutyDraftSlots((prev) =>
      prev.map((slot) => (slot.slot_id === slotId ? { ...slot, [field]: value } : slot))
    );
  };

  const addDutySlot = () => {
    const nextSlot = createDutySlotDraft();

    setDutyDraftSlots((prev) => [...prev, nextSlot]);
    setDutyMemberSelections((prev) => ({ ...prev, [nextSlot.slot_id]: "" }));
  };

  const removeDutySlot = (slotId: string) => {
    setDutyDraftSlots((prev) => prev.filter((slot) => slot.slot_id !== slotId));
    setDutyMemberSelections((prev) => {
      const nextSelections = { ...prev };
      delete nextSelections[slotId];
      return nextSelections;
    });
  };

  const updateDutyMemberSelection = (slotId: string, uid: string) => {
    setDutyMemberSelections((prev) => ({ ...prev, [slotId]: uid }));
  };

  const addDutyMemberToSlot = (slotId: string) => {
    const selectedUid = dutyMemberSelections[slotId];

    if (!selectedUid) {
      return;
    }

    setDutyDraftSlots((prev) =>
      prev.map((slot) => {
        if (slot.slot_id !== slotId || slot.duty_member_uids.includes(selectedUid)) {
          return slot;
        }

        return {
          ...slot,
          duty_member_uids: [...slot.duty_member_uids, selectedUid]
        };
      })
    );

    setDutyMemberSelections((prev) => ({ ...prev, [slotId]: "" }));
  };

  const removeDutyMemberFromSlot = (slotId: string, uid: string) => {
    setDutyDraftSlots((prev) =>
      prev.map((slot) =>
        slot.slot_id === slotId
          ? { ...slot, duty_member_uids: slot.duty_member_uids.filter((memberUid) => memberUid !== uid) }
          : slot
      )
    );

    setDutyMemberSelections((prev) => {
      if (prev[slotId] !== uid) {
        return prev;
      }

      return { ...prev, [slotId]: "" };
    });
  };

  const getAvailableDutyMembersForSlot = (slotId: string) => {
    const assignedDutyMembers = new Set(
      dutyDraftSlots.flatMap((slot) => slot.duty_member_uids)
    );

    return usersList.filter((member) => !assignedDutyMembers.has(member.uid));
  };

  async function handleSaveDutySlots() {
    if (!dutyEditingRoundId) {
      return;
    }

    setDutyFeedback(null);

    try {
      const normalizedDutySlots = dutyDraftSlots.map((slot, index) => {
        if (!slot.start_time || !slot.end_time) {
          throw new Error(`Duty slot ${index + 1} requires both start and end times.`);
        }

        const startTime = new Date(slot.start_time);
        const endTime = new Date(slot.end_time);

        if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
          throw new Error(`Duty slot ${index + 1} has an invalid date or time.`);
        }

        if (endTime <= startTime) {
          throw new Error(`Duty slot ${index + 1} must end after it starts.`);
        }

        if (slot.duty_member_uids.length === 0) {
          throw new Error(`Duty slot ${index + 1} needs at least one duty member.`);
        }

        return {
          slot_id: slot.slot_id || generateDutySlotId(),
          start_time: startTime.toISOString(),
          end_time: endTime.toISOString(),
          duty_member_uids: [...new Set(slot.duty_member_uids)]
        };
      });

      const duplicateMember = normalizedDutySlots.find((slot, slotIndex) =>
        normalizedDutySlots.some(
          (otherSlot, otherIndex) =>
            otherIndex !== slotIndex &&
            slot.duty_member_uids.some((memberUid) => otherSlot.duty_member_uids.includes(memberUid))
        )
      );

      if (duplicateMember) {
        setDutyFeedback({
          type: "error",
          message: "Each duty member can only be assigned to one slot in the same round."
        });
        return;
      }

      setIsSavingDuty(true);

      const response = await fetch("/api/rounds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          round_id: dutyEditingRoundId,
          duty_slots: normalizedDutySlots
        })
      });

      const payload = (await response.json().catch(() => null)) as ApiError | null;
      if (!response.ok) {
        throw new Error(toErrorMessage(payload, "Failed to update duty slots"));
      }

      setDutyDraftSlots(
        normalizedDutySlots.map((slot) => ({
          slot_id: slot.slot_id,
          start_time: toDatetimeLocalValue(slot.start_time),
          end_time: toDatetimeLocalValue(slot.end_time),
          duty_member_uids: [...slot.duty_member_uids]
        }))
      );
      setDutyFeedback({
        type: "success",
        message: "Duty slots saved successfully."
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.rounds(companyId) });
    } catch (error) {
      setDutyFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to update duty slots"
      });
    } finally {
      setIsSavingDuty(false);
    }
  }

  function toErrorMessage(payload: unknown, fallback: string) {
    if (
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      (payload as ApiError).error?.message
    ) {
      return (payload as ApiError).error?.message as string;
    }

    return fallback;
  }

  const updateScheduleForm = <K extends keyof ScheduleRoundFormState>(field: K, value: ScheduleRoundFormState[K]) => {
    setScheduleForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateRoundEditForm = <K extends keyof ScheduleRoundFormState>(field: K, value: ScheduleRoundFormState[K]) => {
    setRoundEditForm((prev) => ({ ...prev, [field]: value }));
  };

  async function handleScheduleRoundSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setScheduleFeedback(null);

    const roundNumber = Number(scheduleForm.round_number);

    if (!Number.isInteger(roundNumber) || roundNumber <= 0) {
      setScheduleFeedback({
        type: "error",
        message: "Round number must be a positive integer."
      });
      return;
    }

    if (scheduleForm.label.trim().length === 0) {
      setScheduleFeedback({
        type: "error",
        message: "Label is required."
      });
      return;
    }

    try {
      setIsSchedulingRound(true);

      const response = await fetch("/api/rounds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          season_id: season.id,
          company_id: companyId,
          round_number: roundNumber,
          round_type: scheduleForm.round_type,
          label: scheduleForm.label.trim(),
          scheduled_at: scheduleForm.scheduled_at ? new Date(scheduleForm.scheduled_at).toISOString() : undefined,
          venue_or_link: scheduleForm.venue_or_link.trim() || undefined,
          is_final_round: scheduleForm.is_final_round
        })
      });

      const payload = (await response.json().catch(() => null)) as ApiError | null;
      if (!response.ok) {
        throw new Error(toErrorMessage(payload, "Failed to schedule round"));
      }

      setScheduleForm(DEFAULT_SCHEDULE_ROUND_FORM);
      setScheduleFeedback({
        type: "success",
        message: "Round scheduled successfully."
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.rounds(companyId) });
    } catch (error) {
      setScheduleFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to schedule round"
      });
    } finally {
      setIsSchedulingRound(false);
    }
  }

  function startEditingRound(round: NonNullable<typeof editingRound>) {
    setScheduleFeedback(null);
    setRoundEditFeedback(null);
    setEditingRoundId(round.round_id);
    setRoundEditForm(getRoundEditFormState(round));
  }

  function cancelEditingRound() {
    setEditingRoundId(null);
    setRoundEditForm(DEFAULT_SCHEDULE_ROUND_FORM);
    setRoundEditFeedback(null);
  }

  async function handleRoundEditSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRoundEditFeedback(null);

    if (!editingRoundId) {
      return;
    }

    const roundNumber = Number(roundEditForm.round_number);

    if (!Number.isInteger(roundNumber) || roundNumber <= 0) {
      setRoundEditFeedback({
        type: "error",
        message: "Round number must be a positive integer."
      });
      return;
    }

    if (roundEditForm.label.trim().length === 0) {
      setRoundEditFeedback({
        type: "error",
        message: "Label is required."
      });
      return;
    }

    try {
      setIsUpdatingRound(true);

      const response = await fetch("/api/rounds", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          round_id: editingRoundId,
          round_number: roundNumber,
          round_type: roundEditForm.round_type,
          label: roundEditForm.label.trim(),
          scheduled_at: roundEditForm.scheduled_at ? new Date(roundEditForm.scheduled_at).toISOString() : undefined,
          venue_or_link: roundEditForm.venue_or_link.trim() || undefined,
          is_final_round: roundEditForm.is_final_round
        })
      });

      const payload = (await response.json().catch(() => null)) as ApiError | null;
      if (!response.ok) {
        throw new Error(toErrorMessage(payload, "Failed to update round"));
      }

      setRoundEditFeedback({
        type: "success",
        message: "Round updated successfully."
      });
      setEditingRoundId(null);
      setRoundEditForm(DEFAULT_SCHEDULE_ROUND_FORM);

      await queryClient.invalidateQueries({ queryKey: queryKeys.rounds(companyId) });
    } catch (error) {
      setRoundEditFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to update round"
      });
    } finally {
      setIsUpdatingRound(false);
    }
  }

  async function handleDeleteRound(roundId: string) {
    if (!window.confirm("Delete this round? This action cannot be undone.")) {
      return;
    }

    setRoundEditFeedback(null);

    try {
      setDeletingRoundId(roundId);

      const response = await fetch("/api/rounds", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ round_id: roundId })
      });

      const payload = (await response.json().catch(() => null)) as ApiError | null;
      if (!response.ok) {
        throw new Error(toErrorMessage(payload, "Failed to delete round"));
      }

      const remainingRounds = rounds.filter((round) => round.round_id !== roundId);
      if (selectedRoundId === roundId) {
        setSelectedRoundId(remainingRounds[0]?.round_id ?? "");
        setPreview(null);
        setFeedback(null);
      }

      if (editingRoundId === roundId) {
        cancelEditingRound();
      }

      if (dutyEditingRoundId === roundId) {
        cancelDutyManager();
      }

      await queryClient.invalidateQueries({ queryKey: queryKeys.rounds(companyId) });
      setScheduleFeedback({
        type: "success",
        message: "Round deleted successfully."
      });
    } catch (error) {
      setScheduleFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to delete round"
      });
    } finally {
      setDeletingRoundId(null);
    }
  }

  async function handleFilesSelected(files: File[]) {
    const file = files[0];
    if (!file) {
      return;
    }

    setFeedback(null);
    setPreview(null);

    if (!selectedRound) {
      setFeedback({
        type: "error",
        message: "Please select a round before uploading results"
      });
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      setFeedback({
        type: "error",
        message: "Only .csv files are supported for this upload flow"
      });
      return;
    }

    try {
      setIsPreviewing(true);
      const csvText = await file.text();

      const response = await fetch("/api/uploads/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          season_id: season.id,
          company_id: companyId,
          round_id: selectedRound.round_id,
          upload_type: uploadType,
          file_name: file.name,
          csv_text: csvText,
          source_label: `Company ${companyId} ${selectedRound.round_number}`
        })
      });

      const payload = (await response.json()) as { success?: boolean; data?: UploadPreviewData } & ApiError;

      if (!response.ok || !payload.success || !payload.data) {
        throw new Error(toErrorMessage(payload, "Failed to build upload preview"));
      }

      setPreview(payload.data);
      setFeedback({ type: "success", message: "Upload preview generated" });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to build upload preview"
      });
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleCommit() {
    if (!preview) {
      return;
    }

    setFeedback(null);

    try {
      setIsCommitting(true);
      const response = await fetch("/api/uploads/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ upload_id: preview.upload_id })
      });

      const payload = (await response.json()) as {
        success?: boolean;
        data?: { applied?: number; unresolved_created?: number };
      } & ApiError;

      if (!response.ok || !payload.success) {
        throw new Error(toErrorMessage(payload, "Failed to commit upload"));
      }

      setPreview(null);
      setFeedback({
        type: "success",
        message: `Upload committed successfully${
          payload.data
            ? ` (${payload.data.applied ?? 0} applied, ${payload.data.unresolved_created ?? 0} unresolved)`
            : ""
        }`
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.rounds(companyId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.students(season.id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.unresolved(season.id) })
      ]);
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to commit upload"
      });
    } finally {
      setIsCommitting(false);
    }
  }

  async function handleCancel() {
    if (!preview) {
      return;
    }

    setFeedback(null);

    try {
      setIsCancelling(true);
      const response = await fetch("/api/uploads/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ upload_id: preview.upload_id })
      });

      const payload = (await response.json()) as { success?: boolean } & ApiError;

      if (!response.ok || !payload.success) {
        throw new Error(toErrorMessage(payload, "Failed to cancel upload preview"));
      }

      setPreview(null);
      setFeedback({ type: "success", message: "Upload preview cancelled" });
    } catch (error) {
      setFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to cancel upload preview"
      });
    } finally {
      setIsCancelling(false);
    }
  }

  async function handleAddCr(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCrFeedback(null);

    if (!crUidInput.trim()) {
      setCrFeedback({
        type: "error",
        message: "Please select a user"
      });
      return;
    }

    try {
      setIsAddingCr(true);

      const response = await fetch(`/api/companies/${companyId}/assign-cr`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          company_id: companyId,
          cr_uid: crUidInput.trim(),
          action: "ADD"
        })
      });

      const payload = (await response.json()) as { success?: boolean; message?: string } & ApiError;

      if (!response.ok || !payload.success) {
        throw new Error(toErrorMessage(payload, "Failed to assign CR"));
      }

      setCrUidInput("");
      setCrFeedback({
        type: "success",
        message: payload.message || "CR assigned successfully"
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.companies(season.id) });
    } catch (error) {
      setCrFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to assign CR"
      });
    } finally {
      setIsAddingCr(false);
    }
  }

  async function handleRemoveCr(crUid: string) {
    setCrFeedback(null);

    try {
      setRemovingCrUid(crUid);

      const response = await fetch(`/api/companies/${companyId}/assign-cr`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          company_id: companyId,
          cr_uid: crUid,
          action: "REMOVE"
        })
      });

      const payload = (await response.json()) as { success?: boolean; message?: string } & ApiError;

      if (!response.ok || !payload.success) {
        throw new Error(toErrorMessage(payload, "Failed to remove CR"));
      }

      setCrFeedback({
        type: "success",
        message: payload.message || "CR removed successfully"
      });

      await queryClient.invalidateQueries({ queryKey: queryKeys.companies(season.id) });
    } catch (error) {
      setCrFeedback({
        type: "error",
        message: error instanceof Error ? error.message : "Failed to remove CR"
      });
    } finally {
      setRemovingCrUid(null);
    }
  }

  const isBusy = isPreviewing || isCommitting || isCancelling;

  if (companiesLoading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="h-96 bg-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (!company) {
    return (
      <div className="space-y-6">
        <Link
          href="/companies"
          className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:text-brand/80"
        >
          <ChevronLeft className="h-4 w-4" />
          Back to Companies
        </Link>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="text-slate-600">Company not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/companies"
        className="inline-flex items-center gap-2 text-sm font-medium text-brand hover:text-brand/80"
      >
        <ChevronLeft className="h-4 w-4" />
        Back to Companies
      </Link>

      {/* Company Header */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">{company.name}</h1>
            <p className="mt-1 text-slate-600">{company.sector}</p>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
              company.status === "ACTIVE"
                ? "bg-green-100 text-green-800"
                : "bg-slate-100 text-slate-800"
            }`}
          >
            {company.status}
          </span>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 mt-6">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
              <DollarSign className="h-3 w-3" /> CTC Range
            </p>
            <p className="mt-2 text-lg font-semibold text-slate-900">
              ₹{company.ctc_min_lpa}
              {company.ctc_max_lpa ? ` - ₹${company.ctc_max_lpa}` : ""} LPA
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Effective CTC</p>
            <p className="mt-2 text-lg font-semibold text-brand">₹{company.effective_ctc_lpa} LPA</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Offer Type</p>
            <p className="mt-2 text-sm text-slate-900">{company.offer_type}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Category</p>
            <p className="mt-2 text-sm text-slate-900">{company.category}</p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Minimum CGPA</p>
            <p className="mt-2 text-sm text-slate-900">{company.minimum_cgpa}</p>
          </div>

          {company.website && (
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 flex items-center gap-1">
                <Globe className="h-3 w-3" /> Website
              </p>
              <a
                href={company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 text-sm text-brand hover:underline break-all"
              >
                Visit Website
              </a>
            </div>
          )}

          {company.eligible_branches && company.eligible_branches.length > 0 && (
            <div className="sm:col-span-2">
              <p className="text-xs font-semibold uppercase text-slate-500">Eligible Branches</p>
              <p className="mt-2 text-sm text-slate-900">
                {company.eligible_branches.join(", ")}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* CR Assignment Section - Only for ASSIGNMENT_TEAM when company is ACTIVE */}
      {user?.role === "ASSIGNMENT_TEAM" && company.status === "ACTIVE" && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Company Representatives</h2>
            <p className="mt-1 text-sm text-slate-600">Manage the team members assigned to this company.</p>
          </div>

          {crFeedback && (
            <div
              className={
                crFeedback.type === "success"
                  ? "rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                  : "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              }
            >
              {crFeedback.message}
            </div>
          )}

          {/* Users loading error */}
          {usersError && !isLoadingUsers && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-amber-800 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-medium">Could not load users list</p>
                <p className="mt-1">{usersError}</p>
              </div>
            </div>
          )}

          {/* Assigned CRs List */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Assigned CRs</h3>
            {company.assigned_crs && company.assigned_crs.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {company.assigned_crs.map((crUid) => (
                  <div
                    key={crUid}
                    className="inline-flex items-center gap-2 rounded-full bg-brand/10 px-3 py-1 text-sm font-medium text-brand border border-brand/20"
                  >
                    {getUserDisplay(crUid)}
                    <button
                      onClick={() => handleRemoveCr(crUid)}
                      disabled={removingCrUid === crUid}
                      className="ml-1 -mr-1 inline-flex text-brand hover:text-brand/80 disabled:opacity-60 disabled:cursor-not-allowed"
                      title="Remove CR"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 italic">No CRs assigned</p>
            )}
          </div>

          {/* Add CR Form */}
          <form onSubmit={handleAddCr} className="space-y-3 border-t border-slate-200 pt-4">
            <label className="space-y-1">
              <span className="text-sm font-medium text-slate-700">
                {isLoadingUsers ? "Loading users..." : "Add CR by Name"}
              </span>
              <select
                value={crUidInput}
                onChange={(e) => setCrUidInput(e.target.value)}
                disabled={isAddingCr || isLoadingUsers || availableUsers.length === 0}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="">
                  {isLoadingUsers
                    ? "Loading users..."
                    : availableUsers.length === 0
                      ? "No users available"
                      : "Select a user..."}
                </option>
                {availableUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.name ? `${u.name} (${u.uid})` : u.uid}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={isAddingCr || isLoadingUsers || !crUidInput.trim()}
              className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAddingCr ? "Assigning..." : "Assign CR"}
            </button>
          </form>
        </div>
      )}

      {/* Rounds */}
      <div>
        <section className="mb-6 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Schedule Round</h2>
            <p className="mt-1 text-sm text-slate-600">Add a new round for this company.</p>
          </div>

          {scheduleFeedback ? (
            <div
              className={
                scheduleFeedback.type === "success"
                  ? "rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                  : "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              }
            >
              {scheduleFeedback.message}
            </div>
          ) : null}

          <form onSubmit={handleScheduleRoundSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-sm font-medium text-slate-700">Round Number *</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={scheduleForm.round_number}
                  onChange={(event) => updateScheduleForm("round_number", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm font-medium text-slate-700">Round Type *</span>
                <select
                  required
                  value={scheduleForm.round_type}
                  onChange={(event) => updateScheduleForm("round_type", event.target.value as (typeof ROUND_TYPES)[number])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                >
                  {ROUND_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-sm font-medium text-slate-700">Label *</span>
                <input
                  type="text"
                  required
                  value={scheduleForm.label}
                  onChange={(event) => updateScheduleForm("label", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm font-medium text-slate-700">Scheduled At</span>
                <input
                  type="datetime-local"
                  value={scheduleForm.scheduled_at}
                  onChange={(event) => updateScheduleForm("scheduled_at", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </label>

              <label className="space-y-1">
                <span className="text-sm font-medium text-slate-700">Venue or Link</span>
                <input
                  type="text"
                  value={scheduleForm.venue_or_link}
                  onChange={(event) => updateScheduleForm("venue_or_link", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={scheduleForm.is_final_round}
                onChange={(event) => updateScheduleForm("is_final_round", event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
              />
              Is final round
            </label>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSchedulingRound}
                className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSchedulingRound ? "Scheduling..." : "Schedule Round"}
              </button>
            </div>
          </form>
        </section>

        <section className="mb-6 rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Upcoming Schedule</h2>
              <p className="mt-1 text-base font-semibold text-slate-900">
                {upcomingRound ? `Round ${upcomingRound.round_number}` : "No upcoming schedule yet"}
              </p>
            </div>
            <Calendar className="h-5 w-5 text-slate-400" />
          </div>

          {upcomingRound ? (
            <div className="space-y-2 text-sm text-slate-600">
              <p className="font-medium text-slate-900">
                {upcomingRound.label || upcomingRound.round_type}{" "}
                <span className="text-slate-500">({upcomingRound.round_type})</span>
              </p>

              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 flex-shrink-0" />
                <span>
                  {new Date(upcomingRound.scheduled_at!).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short"
                  })}
                </span>
              </div>

              {upcomingRound.venue_or_link ? (
                upcomingRound.venue_or_link.startsWith("http") ? (
                  <div className="flex items-start gap-2">
                    <Globe className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <a
                      href={upcomingRound.venue_or_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-brand hover:underline"
                    >
                      {upcomingRound.venue_or_link}
                    </a>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" />
                    <span className="break-words">{upcomingRound.venue_or_link}</span>
                  </div>
                )
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No upcoming schedule yet</p>
          )}
        </section>

        {canManageDuties && dutyEditingRound && (
          <section className="mb-6 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Manage Duties</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Round {dutyEditingRound.round_number}: {dutyEditingRound.label || dutyEditingRound.round_type}
                </p>
              </div>
              <button
                type="button"
                onClick={cancelDutyManager}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            {dutyFeedback ? (
              <div
                className={
                  dutyFeedback.type === "success"
                    ? "rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                    : "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                }
              >
                {dutyFeedback.message}
              </div>
            ) : null}

            {usersError && !isLoadingUsers ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-800" />
                <div className="text-sm text-amber-800">
                  <p className="font-medium">Could not load duty members</p>
                  <p className="mt-1">{usersError}</p>
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <div>
                <p className="font-medium text-slate-900">
                  {dutyDraftSlots.length} slot{dutyDraftSlots.length === 1 ? "" : "s"}
                </p>
                <p className="mt-1">
                  {dutyDraftSlots.length > 0
                    ? `Next slot: ${formatDutySlotTimeRange(
                        dutyDraftSlots
                          .filter((slot) => slot.start_time)
                          .sort((first, second) =>
                            new Date(first.start_time).getTime() - new Date(second.start_time).getTime()
                          )[0]?.start_time,
                        dutyDraftSlots
                          .filter((slot) => slot.start_time)
                          .sort((first, second) =>
                            new Date(first.start_time).getTime() - new Date(second.start_time).getTime()
                          )[0]?.end_time
                      )}`
                    : "Add at least one duty slot to begin."}
                </p>
              </div>

              <button
                type="button"
                onClick={addDutySlot}
                disabled={isSavingDuty}
                className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 bg-brand/10 px-3 py-2 text-sm font-medium text-brand hover:bg-brand/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                Add Slot
              </button>
            </div>

            <div className="space-y-4">
              {dutyDraftSlots.length > 0 ? (
                dutyDraftSlots.map((slot, index) => {
                  const availableMembers = getAvailableDutyMembersForSlot(slot.slot_id);
                  const selectedMemberUid = dutyMemberSelections[slot.slot_id] || "";
                  const selectedMemberExists = availableMembers.some((member) => member.uid === selectedMemberUid);

                  return (
                    <div key={slot.slot_id} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-900">Duty Slot {index + 1}</p>
                          <p className="mt-1 text-xs text-slate-500">Define the time window and assign members.</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeDutySlot(slot.slot_id)}
                          disabled={isSavingDuty}
                          className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Slot
                        </button>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <label className="space-y-1">
                          <span className="text-sm font-medium text-slate-700">Start Time *</span>
                          <input
                            type="datetime-local"
                            value={slot.start_time}
                            onChange={(event) => updateDutySlotField(slot.slot_id, "start_time", event.target.value)}
                            disabled={isSavingDuty}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-50"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-sm font-medium text-slate-700">End Time *</span>
                          <input
                            type="datetime-local"
                            value={slot.end_time}
                            onChange={(event) => updateDutySlotField(slot.slot_id, "end_time", event.target.value)}
                            disabled={isSavingDuty}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-50"
                          />
                        </label>
                      </div>

                      <div className="mt-4 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
                          <UserPlus className="h-4 w-4" />
                          Assign Duty Members
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                          <label className="flex-1 space-y-1">
                            <span className="text-sm font-medium text-slate-700">Member</span>
                            <select
                              value={selectedMemberUid}
                              onChange={(event) => updateDutyMemberSelection(slot.slot_id, event.target.value)}
                              disabled={isSavingDuty || isLoadingUsers || availableMembers.length === 0}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 disabled:bg-slate-50 disabled:text-slate-500"
                            >
                              <option value="">
                                {isLoadingUsers
                                  ? "Loading duty members..."
                                  : availableMembers.length === 0
                                    ? "No duty members available"
                                    : "Select a member..."}
                              </option>
                              {availableMembers.map((member) => (
                                <option key={member.uid} value={member.uid}>
                                  {getDutyMemberName(member.uid)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <button
                            type="button"
                            onClick={() => addDutyMemberToSlot(slot.slot_id)}
                            disabled={isSavingDuty || isLoadingUsers || !selectedMemberUid || !selectedMemberExists}
                            className="inline-flex items-center justify-center rounded-lg border border-brand/20 bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Add Member
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {slot.duty_member_uids.length > 0 ? (
                            slot.duty_member_uids.map((memberUid) => (
                              <span
                                key={`${slot.slot_id}-${memberUid}`}
                                className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-medium text-slate-700"
                              >
                                {getDutyMemberName(memberUid)}
                                <button
                                  type="button"
                                  onClick={() => removeDutyMemberFromSlot(slot.slot_id, memberUid)}
                                  disabled={isSavingDuty}
                                  className="inline-flex text-slate-500 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
                                  title="Remove member"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </span>
                            ))
                          ) : (
                            <p className="text-sm italic text-slate-500">No duty members assigned yet.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                  No duty slots added yet.
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={cancelDutyManager}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveDutySlots}
                disabled={isSavingDuty}
                className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSavingDuty ? "Saving..." : "Save Duties"}
              </button>
            </div>
          </section>
        )}

        {editingRound && (
          <section className="mb-6 rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Edit Round</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Updating Round {editingRound.round_number}. Save changes or cancel to leave edit mode.
                </p>
              </div>
              <button
                type="button"
                onClick={cancelEditingRound}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>

            {roundEditFeedback ? (
              <div
                className={
                  roundEditFeedback.type === "success"
                    ? "rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
                    : "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                }
              >
                {roundEditFeedback.message}
              </div>
            ) : null}

            <form onSubmit={handleRoundEditSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-sm font-medium text-slate-700">Round Number *</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={roundEditForm.round_number}
                    onChange={(event) => updateRoundEditForm("round_number", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-sm font-medium text-slate-700">Round Type *</span>
                  <select
                    required
                    value={roundEditForm.round_type}
                    onChange={(event) => updateRoundEditForm("round_type", event.target.value as (typeof ROUND_TYPES)[number])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  >
                    {ROUND_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="text-sm font-medium text-slate-700">Label *</span>
                  <input
                    type="text"
                    required
                    value={roundEditForm.label}
                    onChange={(event) => updateRoundEditForm("label", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-sm font-medium text-slate-700">Scheduled At</span>
                  <input
                    type="datetime-local"
                    value={roundEditForm.scheduled_at}
                    onChange={(event) => updateRoundEditForm("scheduled_at", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-sm font-medium text-slate-700">Venue or Link</span>
                  <input
                    type="text"
                    value={roundEditForm.venue_or_link}
                    onChange={(event) => updateRoundEditForm("venue_or_link", event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </label>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={roundEditForm.is_final_round}
                  onChange={(event) => updateRoundEditForm("is_final_round", event.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand"
                />
                Is final round
              </label>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={cancelEditingRound}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingRound}
                  className="inline-flex items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUpdatingRound ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        )}

        <h2 className="text-xl font-semibold text-slate-900 mb-4">Rounds</h2>

        {roundsLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 bg-slate-200 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : rounds.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center">
            <p className="text-slate-600">No rounds scheduled</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {rounds.map((round) => (
              <RoundCard
                key={round.round_id}
                round={round}
                company={company}
                onEdit={() => startEditingRound(round)}
                onDelete={() => handleDeleteRound(round.round_id)}
                isDeleting={deletingRoundId === round.round_id}
                onManageDuties={canManageDuties && round.status === "UPCOMING" ? () => openDutyManager(round) : undefined}
              />
            ))}
          </div>
        )}
      </div>

      {/* Upload Results */}
      <section data-testid="company-upload-section" className="rounded-lg border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Upload Results</h2>
          <p className="mt-1 text-sm text-slate-600">Upload round outcome CSV and preview changes before commit.</p>
        </div>

        {feedback && (
          <div
            className={
              feedback.type === "success"
                ? "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                : "rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            }
          >
            {feedback.message}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="company-round-select" className="text-sm font-medium text-slate-700">
              Round
            </label>
            <select
              id="company-round-select"
              data-testid="company-round-select"
              value={selectedRoundId}
              onChange={(event) => {
                setSelectedRoundId(event.target.value);
                setPreview(null);
                setFeedback(null);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              disabled={rounds.length === 0 || isBusy}
            >
              {rounds.length === 0 ? (
                <option value="">No rounds available</option>
              ) : (
                rounds.map((round) => (
                  <option key={round.round_id} value={round.round_id}>
                    Round {round.round_number} - {round.round_type}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-700">Upload Type</p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">
              {uploadType}
            </div>
          </div>
        </div>

        <UploadZone
          onFilesSelected={handleFilesSelected}
          isProcessing={isBusy}
          acceptedTypes=".csv"
          title="Upload Results CSV"
        />

        {preview && (
          <div data-testid="company-upload-preview" className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <p className="text-xs uppercase text-slate-500">Total Rows</p>
                <p className="mt-1 text-lg font-semibold text-slate-900">{preview.counts.total_rows}</p>
              </div>
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <p className="text-xs uppercase text-slate-500">Matched</p>
                <p className="mt-1 text-lg font-semibold text-emerald-700">{preview.counts.matched}</p>
              </div>
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <p className="text-xs uppercase text-slate-500">Unresolved</p>
                <p className="mt-1 text-lg font-semibold text-amber-700">{preview.counts.unresolved}</p>
              </div>
              <div className="rounded-lg bg-white p-3 border border-slate-200">
                <p className="text-xs uppercase text-slate-500">Will Reject</p>
                <p className="mt-1 text-lg font-semibold text-red-700">{preview.counts.will_reject}</p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900">Matched (first 10)</p>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Student ID</th>
                      <th className="px-3 py-2 font-medium">Student Status</th>
                      <th className="px-3 py-2 font-medium">Application Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.matched.slice(0, 10).map((row) => (
                      <tr key={`matched-${row.row_number}-${row.student_id}`} className="border-t border-slate-200">
                        <td className="px-3 py-2 text-slate-700">{row.row_number}</td>
                        <td className="px-3 py-2 text-slate-900">{row.student_id}</td>
                        <td className="px-3 py-2 text-slate-700">{row.student_status_after}</td>
                        <td className="px-3 py-2 text-slate-700">{row.application_after.status}</td>
                      </tr>
                    ))}
                    {preview.matched.length === 0 && (
                      <tr>
                        <td className="px-3 py-3 text-slate-500" colSpan={4}>
                          No matched rows.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900">Unresolved (first 10)</p>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Student ID (Raw)</th>
                      <th className="px-3 py-2 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.unresolved.slice(0, 10).map((row) => (
                      <tr key={`unresolved-${row.row_number}-${row.student_id_raw}`} className="border-t border-slate-200">
                        <td className="px-3 py-2 text-slate-700">{row.row_number}</td>
                        <td className="px-3 py-2 text-slate-900">{row.student_id_raw}</td>
                        <td className="px-3 py-2 text-slate-700">{row.reason}</td>
                      </tr>
                    ))}
                    {preview.unresolved.length === 0 && (
                      <tr>
                        <td className="px-3 py-3 text-slate-500" colSpan={3}>
                          No unresolved rows.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-slate-900">Will Reject (first 10)</p>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="px-3 py-2 font-medium">Row</th>
                      <th className="px-3 py-2 font-medium">Student ID (Raw)</th>
                      <th className="px-3 py-2 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.will_reject.slice(0, 10).map((row) => (
                      <tr key={`reject-${row.row_number}-${row.student_id_raw}`} className="border-t border-slate-200">
                        <td className="px-3 py-2 text-slate-700">{row.row_number}</td>
                        <td className="px-3 py-2 text-slate-900">{row.student_id_raw}</td>
                        <td className="px-3 py-2 text-slate-700">{row.reason}</td>
                      </tr>
                    ))}
                    {preview.will_reject.length === 0 && (
                      <tr>
                        <td className="px-3 py-3 text-slate-500" colSpan={3}>
                          No rejected rows.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                data-testid="company-upload-commit"
                onClick={handleCommit}
                disabled={isBusy}
                className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCommitting ? "Committing..." : "Commit"}
              </button>
              <button
                data-testid="company-upload-cancel"
                onClick={handleCancel}
                disabled={isBusy}
                className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCancelling ? "Cancelling..." : "Cancel"}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
