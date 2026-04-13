"use client";

import { FormEvent, useState } from "react";
import { X } from "lucide-react";

import type { DisciplinarySeverity, Student, StudentPlacementStatus } from "@/types";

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

type StudentDrawerProps = {
  isOpen: boolean;
  student: Student | null;
  onClose: () => void;
  onStatusChange?: (status: StudentPlacementStatus) => void;
  currentUserRole?: string;
  onApplyDisciplinary?: (payload: {
    severity: DisciplinarySeverity;
    reason: string;
    banned_next_companies?: number;
  }) => Promise<void>;
  isApplyingDisciplinary?: boolean;
};

export function StudentDrawer({
  isOpen,
  student,
  onClose,
  onStatusChange,
  currentUserRole,
  onApplyDisciplinary,
  isApplyingDisciplinary = false
}: StudentDrawerProps) {
  const [severity, setSeverity] = useState<DisciplinarySeverity>("LOW");
  const [reason, setReason] = useState("");
  const [bannedNextCompanies, setBannedNextCompanies] = useState("");
  const [applyError, setApplyError] = useState<string | null>(null);

  if (!isOpen || !student) return null;

  const normalizedRole = (currentUserRole ?? "").toUpperCase();
  const canApplyDisciplinary =
    normalizedRole === "CONVENER" ||
    normalizedRole === "DEPUTY" ||
    normalizedRole === "DEPUTY_CONVENER";

  const disciplinaryHistory = [...(student.disciplinary_actions ?? [])].sort((a, b) => {
    const aTime = new Date(a.created_at).getTime();
    const bTime = new Date(b.created_at).getTime();
    return Number.isNaN(aTime) || Number.isNaN(bTime) ? 0 : bTime - aTime;
  });

  const hasValidReason = reason.trim().length >= 10;

  async function handleApplyDisciplinary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!onApplyDisciplinary) {
      return;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10) {
      setApplyError("Reason must be at least 10 characters.");
      return;
    }

    const parsedBanOverride = bannedNextCompanies.trim()
      ? Number.parseInt(bannedNextCompanies, 10)
      : undefined;

    if (parsedBanOverride !== undefined && (!Number.isFinite(parsedBanOverride) || parsedBanOverride <= 0)) {
      setApplyError("Ban override must be a positive number.");
      return;
    }

    setApplyError(null);
    try {
      await onApplyDisciplinary({
        severity,
        reason: trimmedReason,
        banned_next_companies: parsedBanOverride
      });
      setReason("");
      setBannedNextCompanies("");
      setSeverity("LOW");
    } catch (error) {
      setApplyError(error instanceof Error ? error.message : "Unable to apply disciplinary action");
    }
  }

  return (
    <div className="fixed inset-0 z-40 overflow-hidden">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
        <div className="pointer-events-auto w-screen max-w-md overflow-y-auto bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 p-6">
            <h2 className="text-lg font-semibold text-slate-900">{student.student_id}</h2>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {/* Status Section */}
            <div className="space-y-4 p-6">
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Placement Status</p>
                <span
                  className={`mt-2 inline-flex items-center rounded-full px-3 py-1 text-xs font-medium ${
                    student.placement_status === "PLACED"
                      ? "bg-green-100 text-green-800"
                      : student.placement_status === "REJECTED"
                        ? "bg-red-100 text-red-800"
                        : student.placement_status === "SELECTED"
                          ? "bg-blue-100 text-blue-800"
                          : "bg-slate-100 text-slate-800"
                  }`}
                >
                  {student.placement_status}
                </span>
              </div>

              {student.standing_offer && (
                <div className="rounded-lg bg-amber-50 p-3">
                  <p className="text-xs font-semibold text-amber-900">Standing Offer</p>
                  <p className="mt-1 text-sm font-medium text-amber-900">
                    {student.standing_offer.company_name}
                  </p>
                  <p className="text-xs text-amber-800">
                    ₹{student.standing_offer.effective_ctc_lpa} LPA
                  </p>
                </div>
              )}
            </div>

            {/* Student Data */}
            {student.data && Object.keys(student.data).length > 0 && (
              <div className="p-6">
                <h3 className="mb-4 font-semibold text-slate-900">Student Information</h3>
                <div className="space-y-3">
                  {Object.entries(student.data).map(([key, value]) => (
                    <div key={key} className="flex items-start justify-between border-b border-slate-100 pb-2">
                      <span className="text-sm text-slate-600">{key}</span>
                      <span className="text-right font-mono text-sm text-slate-900">
                        {String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Companies Applied */}
            {student.companies_applied && student.companies_applied.length > 0 && (
              <div className="p-6">
                <h3 className="mb-3 font-semibold text-slate-900">Companies Applied</h3>
                <div className="flex flex-wrap gap-2">
                  {student.companies_applied.map((companyId) => (
                    <span
                      key={companyId}
                      className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                    >
                      {companyId}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Status Overrides */}
            {student.status_overrides && student.status_overrides.length > 0 && (
              <div className="p-6">
                <h3 className="mb-3 font-semibold text-slate-900">Status History</h3>
                <div className="space-y-3">
                  {student.status_overrides.map((override, idx) => (
                    <div key={idx} className="rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {override.from_status} → {override.to_status}
                        </span>
                        <span className="text-slate-500">
                          {new Date(override.changed_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-600">{override.reason}</p>
                      <p className="mt-1 text-slate-500">By: {override.changed_by}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div data-testid="student-disciplinary-section" className="p-6">
              <h3 className="mb-3 font-semibold text-slate-900">Disciplinary Tracking</h3>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                  Current Ban Remaining Companies
                </p>
                <p className="mt-1 text-lg font-semibold text-amber-900">
                  {student.disciplinary_ban_remaining_companies ?? 0}
                </p>
              </div>

              <div className="mt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Disciplinary Action History
                </p>
                {disciplinaryHistory.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-600">No disciplinary actions recorded.</p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {disciplinaryHistory.map((action) => (
                      <div
                        key={action.action_id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700"
                      >
                        <p>
                          <span className="font-medium text-slate-900">Reason:</span> {action.reason}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium text-slate-900">Severity:</span> {action.severity}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium text-slate-900">Banned next companies:</span>{" "}
                          {action.banned_next_companies}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium text-slate-900">Created by:</span> {action.created_by}
                        </p>
                        <p className="mt-1">
                          <span className="font-medium text-slate-900">Date:</span>{" "}
                          {new Date(action.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {canApplyDisciplinary && onApplyDisciplinary ? (
                <form className="mt-4 space-y-3" onSubmit={handleApplyDisciplinary}>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Apply Punishment
                  </p>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="disciplinary-severity">
                      Severity
                    </label>
                    <select
                      id="disciplinary-severity"
                      value={severity}
                      onChange={(event) => setSeverity(event.target.value as DisciplinarySeverity)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
                    >
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="disciplinary-reason">
                      Reason
                    </label>
                    <textarea
                      id="disciplinary-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
                      placeholder="Describe unfair means in at least 10 characters"
                    />
                  </div>

                  <div>
                    <label
                      className="mb-1 block text-xs font-medium text-slate-700"
                      htmlFor="disciplinary-ban-override"
                    >
                      Banned Next Companies (optional override)
                    </label>
                    <input
                      id="disciplinary-ban-override"
                      type="number"
                      min={1}
                      value={bannedNextCompanies}
                      onChange={(event) => setBannedNextCompanies(event.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
                    />
                  </div>

                  {applyError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-700">
                      {applyError}
                    </div>
                  ) : null}

                  <button
                    data-testid="student-disciplinary-apply"
                    type="submit"
                    disabled={isApplyingDisciplinary || !hasValidReason}
                    className="w-full rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isApplyingDisciplinary ? "Applying..." : "Apply Unfair Means Penalty"}
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
