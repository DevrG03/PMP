"use client";

import { useEffect, useMemo, useState } from "react";
import { useActiveSeason } from "@/hooks/useActiveSeason";
import { queryKeys, useCompanies, useRounds } from "@/hooks/useTrackSheet";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, DollarSign, Globe, MapPin } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import { RoundCard } from "@/components/companies/RoundCard";
import { UploadZone } from "@/components/upload/UploadZone";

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

export default function CompanyDetailPage() {
  const queryClient = useQueryClient();
  const { season } = useActiveSeason();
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

  const company = companies.find((c) => c.company_id === companyId);
  const selectedRound = useMemo(
    () => rounds.find((round) => round.round_id === selectedRoundId),
    [rounds, selectedRoundId]
  );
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

      {/* Rounds */}
      <div>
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
              <RoundCard key={round.round_id} round={round} company={company} />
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
