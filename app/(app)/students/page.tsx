"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useStudents } from "@/hooks/useTrackSheet";
import { StudentDrawer } from "@/components/track-sheet/StudentDrawer";
import { UploadZone } from "@/components/upload/UploadZone";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

import type { DisciplinarySeverity, Student, StudentPlacementStatus } from "@/types";

type MasterUploadResult = {
  total_rows?: number;
  valid_rows?: number;
  created_count?: number;
  skipped_count?: number;
  duplicate_count?: number;
  duplicate_ids?: string[];
  duplicates?: string[];
  missing_id_rows?: Array<number | string>;
  missing_ids?: Array<number | string>;
  parser_errors?: string[];
};

const PLACEMENT_STATUSES: StudentPlacementStatus[] = [
  "UNPLACED",
  "REGISTERED",
  "SHORTLISTED",
  "SELECTED",
  "PLACED",
  "REJECTED",
  "OUT_OF_DRIVE",
  "OPTED_OUT"
];

const COURSE_TYPE_ALIASES = ["course_type", "course", "degree", "program", "programme"] as const;
const BRANCH_ALIASES = ["branch", "department", "dept", "specialization", "specialisation"] as const;

type OfferStateFilter = "all" | "with" | "without";
type DisciplinaryBanFilter = "all" | "banned" | "not_banned";

function normalizeAliasKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getStudentDataByAliases(student: Student, aliases: readonly string[]): string | null {
  const aliasLookup = new Set(aliases.map(normalizeAliasKey));

  for (const [key, value] of Object.entries(student.data)) {
    if (!aliasLookup.has(normalizeAliasKey(key)) || value == null) {
      continue;
    }

    const text = String(value).trim();
    if (text.length > 0) {
      return text;
    }
  }

  return null;
}

export default function StudentsPage() {
  const queryClient = useQueryClient();
  const { season } = useActiveSeason();
  const { user } = useCurrentUser();
  const { data: students = [], isLoading } = useStudents(season.id);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [statusFilter, setStatusFilter] = useState<StudentPlacementStatus[]>([]);
  const [courseTypeFilter, setCourseTypeFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [offerStateFilter, setOfferStateFilter] = useState<OfferStateFilter>("all");
  const [disciplinaryBanFilter, setDisciplinaryBanFilter] = useState<DisciplinaryBanFilter>("all");
  const [selectedFileName, setSelectedFileName] = useState("");
  const [selectedFileText, setSelectedFileText] = useState("");
  const [previewResult, setPreviewResult] = useState<unknown>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [disciplinarySuccess, setDisciplinarySuccess] = useState<string | null>(null);
  const [disciplinaryError, setDisciplinaryError] = useState<string | null>(null);
  const [isApplyingDisciplinary, setIsApplyingDisciplinary] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isCommitLoading, setIsCommitLoading] = useState(false);

  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }

  async function uploadMasterCsv(commit: boolean, csvText: string, fileName: string): Promise<MasterUploadResult> {
    const response = await fetch("/api/uploads/master", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      credentials: "include",
      body: JSON.stringify({
        season_id: season.id,
        file_name: fileName,
        csv_text: csvText,
        commit
      })
    });

    const json: unknown = await response.json();
    if (!response.ok) {
      const message =
        isRecord(json) &&
        isRecord(json.error) &&
        typeof json.error.message === "string"
          ? json.error.message
          : "Upload failed";
      throw new Error(message);
    }

    if (isRecord(json) && "data" in json && isRecord(json.data)) {
      return json.data as MasterUploadResult;
    }

    if (isRecord(json)) {
      return json as MasterUploadResult;
    }

    return {};
  }

  async function handleFilesSelected(files: File[]) {
    const file = files[0];
    if (!file || !season?.id) {
      return;
    }

    setUploadError(null);
    setUploadSuccess(null);
    setIsPreviewLoading(true);

    try {
      const csvText = await file.text();
      const preview = await uploadMasterCsv(false, csvText, file.name);

      setSelectedFileName(file.name);
      setSelectedFileText(csvText);
      setPreviewResult(preview);
    } catch (error) {
      setPreviewResult(null);
      setUploadError(error instanceof Error ? error.message : "Failed to preview upload");
    } finally {
      setIsPreviewLoading(false);
    }
  }

  async function handleCommitUpload() {
    if (!selectedFileText || !selectedFileName || !season?.id) {
      return;
    }

    setUploadError(null);
    setUploadSuccess(null);
    setIsCommitLoading(true);

    try {
      const result = await uploadMasterCsv(true, selectedFileText, selectedFileName);
      const duplicateIds = Array.isArray(result.duplicate_ids)
        ? result.duplicate_ids
        : Array.isArray(result.duplicates)
          ? result.duplicates
          : [];
      const duplicateCount =
        duplicateIds.length > 0
          ? duplicateIds.length
          : Number(result.duplicate_count ?? 0);
      const missingIdRows = Array.isArray(result.missing_id_rows)
        ? result.missing_id_rows
        : Array.isArray(result.missing_ids)
          ? result.missing_ids
          : [];
      const parserErrors = Array.isArray(result.parser_errors) ? result.parser_errors : [];

      if (missingIdRows.length > 0 || parserErrors.length > 0) {
        setUploadError(
          `Commit failed validation. Missing IDs: ${missingIdRows.length}, Parser errors: ${parserErrors.length}. Fix the file and preview again before committing.`
        );
        return;
      }

      const createdCount = Number(result.created_count ?? 0);
      const skippedCount = Number(result.skipped_count ?? 0);
      const duplicatesMessage =
        duplicateCount > 0 ? `, Duplicates auto-removed: ${duplicateCount}` : "";
      setUploadSuccess(
        createdCount === 0
          ? `No new students were saved. Created: ${createdCount}, Skipped: ${skippedCount}${duplicatesMessage}.`
          : `Student master upload committed successfully. Created: ${createdCount}, Skipped: ${skippedCount}${duplicatesMessage}.`
      );
      await queryClient.invalidateQueries({ queryKey: ["students", season.id] });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "Failed to commit upload");
    } finally {
      setIsCommitLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedStudent) {
      return;
    }

    const refreshedStudent = students.find((row) => row.student_id === selectedStudent.student_id);
    if (refreshedStudent) {
      setSelectedStudent(refreshedStudent);
    }
  }, [students, selectedStudent]);

  async function handleApplyDisciplinary(payload: {
    severity: DisciplinarySeverity;
    reason: string;
    banned_next_companies?: number;
  }) {
    if (!selectedStudent) {
      throw new Error("No student selected");
    }

    setDisciplinaryError(null);
    setDisciplinarySuccess(null);
    setIsApplyingDisciplinary(true);

    try {
      const response = await fetch(`/api/students/${encodeURIComponent(selectedStudent.student_id)}/disciplinary`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify(payload)
      });

      const json: unknown = await response.json();

      if (!response.ok) {
        const message =
          isRecord(json) && isRecord(json.error) && typeof json.error.message === "string"
            ? json.error.message
            : "Failed to apply disciplinary action";
        throw new Error(message);
      }

      await queryClient.invalidateQueries({ queryKey: ["students", season.id] });
      setDisciplinarySuccess("Disciplinary action applied successfully.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to apply disciplinary action";
      setDisciplinaryError(message);
      throw new Error(message);
    } finally {
      setIsApplyingDisciplinary(false);
    }
  }

  function handleCancelPreview() {
    setSelectedFileName("");
    setSelectedFileText("");
    setPreviewResult(null);
    setUploadError(null);
    setUploadSuccess(null);
  }

  const previewData = isRecord(previewResult) ? (previewResult as MasterUploadResult) : null;
  const duplicateList = Array.isArray(previewData?.duplicate_ids)
    ? previewData.duplicate_ids
    : Array.isArray(previewData?.duplicates)
      ? previewData.duplicates
      : null;
  const missingIdsValue = previewData?.missing_id_rows ?? previewData?.missing_ids;

  const courseTypeOptions = useMemo(() => {
    const values = new Set<string>();

    for (const student of students) {
      const value = getStudentDataByAliases(student, COURSE_TYPE_ALIASES);
      if (value) {
        values.add(value);
      }
    }

    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const branchOptions = useMemo(() => {
    const values = new Set<string>();

    for (const student of students) {
      const value = getStudentDataByAliases(student, BRANCH_ALIASES);
      if (value) {
        values.add(value);
      }
    }

    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [students]);

  const filteredStudents = useMemo(() => {
    const normalizedSearchQuery = searchQuery.trim().toLowerCase();

    return students.filter((student) => {
      const studentDataValues = Object.values(student.data)
        .filter((value): value is string | number | boolean => value !== null)
        .map((value) => String(value).toLowerCase());
      const searchableText = [student.student_id.toLowerCase(), ...studentDataValues].join(" ");
      const matchesSearch =
        normalizedSearchQuery.length === 0 || searchableText.includes(normalizedSearchQuery);

      const matchesStatus = statusFilter.length === 0 || statusFilter.includes(student.placement_status);

      const studentCourseType = getStudentDataByAliases(student, COURSE_TYPE_ALIASES);
      const matchesCourseType = !courseTypeFilter || studentCourseType === courseTypeFilter;

      const studentBranch = getStudentDataByAliases(student, BRANCH_ALIASES);
      const matchesBranch = !branchFilter || studentBranch === branchFilter;

      const hasStandingOffer = Boolean(student.standing_offer);
      const matchesOfferState =
        offerStateFilter === "all" ||
        (offerStateFilter === "with" && hasStandingOffer) ||
        (offerStateFilter === "without" && !hasStandingOffer);

      const isBanned = (student.disciplinary_ban_remaining_companies ?? 0) > 0;
      const matchesDisciplinaryBan =
        disciplinaryBanFilter === "all" ||
        (disciplinaryBanFilter === "banned" && isBanned) ||
        (disciplinaryBanFilter === "not_banned" && !isBanned);

      return (
        matchesSearch &&
        matchesStatus &&
        matchesCourseType &&
        matchesBranch &&
        matchesOfferState &&
        matchesDisciplinaryBan
      );
    });
  }, [students, searchQuery, statusFilter, courseTypeFilter, branchFilter, offerStateFilter, disciplinaryBanFilter]);

  function handleResetFilters() {
    setSearchQuery("");
    setStatusFilter([]);
    setCourseTypeFilter("");
    setBranchFilter("");
    setOfferStateFilter("all");
    setDisciplinaryBanFilter("all");
  }

  const getStatusColor = (status: StudentPlacementStatus) => {
    switch (status) {
      case "PLACED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
        return "bg-red-100 text-red-800";
      case "SELECTED":
        return "bg-blue-100 text-blue-800";
      case "SHORTLISTED":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-slate-100 text-slate-800";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Students</h1>
        <p className="mt-1 text-slate-600">Manage all students in this season</p>
      </div>

      {disciplinarySuccess ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {disciplinarySuccess}
        </div>
      ) : null}

      {disciplinaryError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {disciplinaryError}
        </div>
      ) : null}

      <section data-testid="students-master-upload" className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Upload Student Master CSV</h2>
          <p className="mt-1 text-sm text-slate-600">
            Preview and commit student master records for this season from CSV, TSV, or pasted spreadsheet data. B.Tech and M.Tech rows with extra optional fields are accepted.
          </p>
        </div>

        <UploadZone
          onFilesSelected={handleFilesSelected}
          isProcessing={isPreviewLoading || isCommitLoading}
          acceptedTypes=".csv"
          title="Upload Student Master CSV"
        />

        {selectedFileName ? <p className="text-sm text-slate-600">Selected file: {selectedFileName}</p> : null}

        {uploadError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{uploadError}</div>
        ) : null}

        {uploadSuccess ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{uploadSuccess}</div>
        ) : null}

        {previewResult ? (
          <div data-testid="students-master-preview" className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            {duplicateList && duplicateList.length > 0 ? (
              <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                Duplicate IDs detected. On commit, duplicates are auto-removed and the first occurrence is kept.
              </p>
            ) : null}

            {previewData ? (
              <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-2">
                <p>Total rows: {String(previewData.total_rows ?? "-")}</p>
                <p>Valid rows: {String(previewData.valid_rows ?? "-")}</p>
                <p>
                  Duplicates: {duplicateList ? String(duplicateList.length) : String(previewData.duplicate_count ?? "-")}
                </p>
                <p>
                  Missing IDs:{" "}
                  {Array.isArray(missingIdsValue) ? String(missingIdsValue.length) : String(missingIdsValue ?? "-")}
                </p>
              </div>
            ) : (
              <pre className="overflow-auto rounded bg-slate-900 p-3 text-xs text-slate-100">
                {JSON.stringify(previewResult, null, 2)}
              </pre>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                data-testid="students-master-commit"
                type="button"
                onClick={handleCommitUpload}
                disabled={isCommitLoading || !selectedFileText}
                className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isCommitLoading ? "Committing..." : "Commit Upload"}
              </button>
              <button
                type="button"
                onClick={handleCancelPreview}
                disabled={isPreviewLoading || isCommitLoading}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel Preview
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <div className="space-y-4">
        {/* Search and Filter */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search ID, course, branch..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2 text-sm placeholder-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
            />
          </div>

          <select
            value={statusFilter[0] ?? ""}
            onChange={(e) => setStatusFilter(e.target.value ? [e.target.value as StudentPlacementStatus] : [])}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
          >
            <option value="">All statuses</option>
            {PLACEMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>

          <select
            value={courseTypeFilter}
            onChange={(e) => setCourseTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
          >
            <option value="">All course types</option>
            {courseTypeOptions.map((courseType) => (
              <option key={courseType} value={courseType}>
                {courseType}
              </option>
            ))}
          </select>

          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
          >
            <option value="">All branches/departments</option>
            {branchOptions.map((branch) => (
              <option key={branch} value={branch}>
                {branch}
              </option>
            ))}
          </select>

          <select
            value={offerStateFilter}
            onChange={(e) => setOfferStateFilter(e.target.value as OfferStateFilter)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
          >
            <option value="all">Offer: all</option>
            <option value="with">With standing offer</option>
            <option value="without">Without standing offer</option>
          </select>

          <select
            value={disciplinaryBanFilter}
            onChange={(e) => setDisciplinaryBanFilter(e.target.value as DisciplinaryBanFilter)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-brand focus:ring-1 focus:ring-brand"
          >
            <option value="all">Disciplinary: all</option>
            <option value="banned">Banned</option>
            <option value="not_banned">Not banned</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!isLoading ? (
            <p className="text-sm text-slate-600">
              Showing {filteredStudents.length} of {students.length} students
            </p>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={handleResetFilters}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Reset Filters
          </button>
        </div>

        {/* Results */}
        {isLoading ? (
          <div className="rounded-lg border border-slate-200 bg-white p-6">
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 bg-slate-200 rounded animate-pulse" />
              ))}
            </div>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
            <p className="text-slate-600">No students found</p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredStudents.map((student) => {
                const courseType = getStudentDataByAliases(student, COURSE_TYPE_ALIASES);
                const branch = getStudentDataByAliases(student, BRANCH_ALIASES);

                return (
                  <button
                    key={student.student_id}
                    onClick={() => setSelectedStudent(student)}
                    className="rounded-lg border border-slate-200 bg-white p-4 text-left hover:border-brand hover:shadow-md transition-all"
                  >
                    <p className="font-semibold text-slate-900">{student.student_id}</p>
                    <span
                      className={`mt-2 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(student.placement_status)}`}
                    >
                      {student.placement_status}
                    </span>
                    {student.standing_offer && (
                      <p className="mt-2 text-xs text-slate-600">
                        Offer: ₹{student.standing_offer.effective_ctc_lpa} LPA
                      </p>
                    )}

                    {courseType ? <p className="mt-2 text-xs text-slate-600">Course: {courseType}</p> : null}
                    {branch ? <p className="mt-1 text-xs text-slate-600">Branch: {branch}</p> : null}
                  </button>
                );
              })}
          </div>
        )}
      </div>

      <StudentDrawer
        isOpen={!!selectedStudent}
        student={selectedStudent}
        onClose={() => setSelectedStudent(null)}
        currentUserRole={user?.role}
        onApplyDisciplinary={handleApplyDisciplinary}
        isApplyingDisciplinary={isApplyingDisciplinary}
      />
    </div>
  );
}
