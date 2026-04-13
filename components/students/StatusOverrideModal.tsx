"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import type { UnresolvedId } from "@/types";

type StatusOverrideModalProps = {
  isOpen: boolean;
  studentId: string;
  currentStatus: string;
  onClose: () => void;
  onSubmit: (data: { status: string; reason: string; standing_offer?: unknown }) => Promise<void>;
};

const PLACEMENT_STATUSES = [
  "UNPLACED",
  "REGISTERED",
  "SHORTLISTED",
  "SELECTED",
  "PLACED",
  "REJECTED",
  "OUT_OF_DRIVE",
  "OPTED_OUT"
] as const;

export function StatusOverrideModal({
  isOpen,
  studentId,
  currentStatus,
  onClose,
  onSubmit
}: StatusOverrideModalProps) {
  const queryClient = useQueryClient();
  const [selectedStatus, setSelectedStatus] = useState<string>("");
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedStatus || !reason.trim()) {
      setError("Please select a status and provide a reason");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await onSubmit({
        status: selectedStatus,
        reason: reason.trim()
      });

      setSelectedStatus("");
      setReason("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to override status");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50 sm:items-center">
      <div className="w-full max-w-md rounded-t-xl bg-white p-6 sm:rounded-lg">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Override Status</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700">Student ID</label>
            <p className="mt-1 text-sm text-slate-600">{studentId}</p>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Current Status</label>
            <p className="mt-1 text-sm text-slate-600">{currentStatus}</p>
          </div>

          <div>
            <label htmlFor="status" className="text-sm font-medium text-slate-700">
              New Status *
            </label>
            <select
              id="status"
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
            >
              <option value="">Select a status</option>
              {PLACEMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reason" className="text-sm font-medium text-slate-700">
              Reason *
            </label>
            <textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this status is being overridden"
              rows={3}
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          {error && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand/90 disabled:opacity-50"
            >
              {isSubmitting ? "Override..." : "Confirm Override"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
