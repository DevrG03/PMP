"use client";

import { Calendar, DollarSign, PencilLine, Trash2, Users } from "lucide-react";

import type { Company, Round } from "@/types";

type RoundCardProps = {
  round: Round;
  company: Company;
  onEdit?: () => void;
  onDelete?: () => void;
  onManageDuties?: () => void;
  isDeleting?: boolean;
};

function formatDutySlotRange(startTime?: Date | string | null, endTime?: Date | string | null) {
  if (!startTime || !endTime) {
    return "No time set";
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

export function RoundCard({ round, company, onEdit, onDelete, onManageDuties, isDeleting }: RoundCardProps) {
  const statusColor =
    round.status === "COMPLETED"
      ? "bg-green-100 text-green-800"
      : "bg-blue-100 text-blue-800";

  const dutySlots = round.duty_slots ?? [];
  const nextDutySlot = [...dutySlots]
    .sort((first, second) => {
      const firstStart = first.start_time ? new Date(first.start_time).getTime() : Number.POSITIVE_INFINITY;
      const secondStart = second.start_time ? new Date(second.start_time).getTime() : Number.POSITIVE_INFINITY;

      return firstStart - secondStart;
    })[0];

  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <p className="font-semibold text-slate-900">
            Round {round.round_number}: {round.label || round.round_type}
          </p>
          <p className="text-xs text-slate-500">{round.round_type}</p>
        </div>
        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}>
          {round.status}
        </span>
      </div>

      {(onEdit || onDelete || (onManageDuties && round.status === "UPCOMING")) && (
        <div className="mb-3 flex flex-wrap gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <PencilLine className="h-3.5 w-3.5" />
              Edit
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              disabled={isDeleting}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isDeleting ? "Deleting..." : "Delete"}
            </button>
          )}
          {onManageDuties && round.status === "UPCOMING" && (
            <button
              type="button"
              onClick={onManageDuties}
              className="inline-flex items-center gap-1.5 rounded-md border border-brand/20 bg-brand/10 px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand/15"
            >
              <Users className="h-3.5 w-3.5" />
              Manage Duties
            </button>
          )}
        </div>
      )}

      <div className="space-y-2">
        {round.scheduled_at && (
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Calendar className="h-4 w-4" />
            <span>{new Date(round.scheduled_at).toLocaleDateString()}</span>
          </div>
        )}

        {round.venue_or_link && (
          <div className="text-sm text-slate-600">
            <p className="font-medium">Location/Link:</p>
            <p className="truncate">{round.venue_or_link}</p>
          </div>
        )}

        <div className="flex items-center gap-2 text-sm text-slate-600">
          <DollarSign className="h-4 w-4" />
          <span>CTC: ₹{company.effective_ctc_lpa} LPA</span>
        </div>
      </div>

      {dutySlots.length > 0 && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-900">
              {dutySlots.length} slot{dutySlots.length === 1 ? "" : "s"}
            </span>
            {nextDutySlot && (
              <span>
                Next: {formatDutySlotRange(nextDutySlot.start_time, nextDutySlot.end_time)}
              </span>
            )}
          </div>
        </div>
      )}

      {round.is_final_round && (
        <div className="mt-3 rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-800">
          ✓ This is the final round
        </div>
      )}
    </div>
  );
}
