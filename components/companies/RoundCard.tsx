"use client";

import { Calendar, PencilLine, Trash2, DollarSign } from "lucide-react";

import type { Company, Round } from "@/types";

type RoundCardProps = {
  round: Round;
  company: Company;
  onEdit?: () => void;
  onDelete?: () => void;
  isDeleting?: boolean;
};

export function RoundCard({ round, company, onEdit, onDelete, isDeleting }: RoundCardProps) {
  const statusColor =
    round.status === "COMPLETED"
      ? "bg-green-100 text-green-800"
      : "bg-blue-100 text-blue-800";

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

      {(onEdit || onDelete) && (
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

      {round.is_final_round && (
        <div className="mt-3 rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-800">
          ✓ This is the final round
        </div>
      )}
    </div>
  );
}
