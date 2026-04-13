"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { UnresolvedRow } from "@/components/students/UnresolvedRow";
import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";

import type { Student, UnresolvedId } from "@/types";

async function fetchUnresolvedIds(seasonId: string): Promise<UnresolvedId[]> {
  const response = await fetch(`/api/unresolved-ids?season_id=${seasonId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch unresolved IDs");
  }

  const data = (await response.json()) as { success: boolean; data: UnresolvedId[] };
  return data.data;
}

async function fetchStudents(seasonId: string): Promise<Student[]> {
  const response = await fetch(`/api/students?season_id=${seasonId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch students");
  }

  const data = (await response.json()) as { success: boolean; data: Student[] };
  return data.data;
}

async function requestJson<T>(url: string, method: "POST" | "PATCH", body: Record<string, unknown>): Promise<T> {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const json = (await response.json()) as { success?: boolean; message?: string; data?: T };

  if (!response.ok || json.success === false) {
    throw new Error(json.message ?? "Request failed");
  }

  return (json.data ?? ({} as T));
}

export default function UnresolvedPage() {
  const { season } = useActiveSeason();
  const queryClient = useQueryClient();
  const [isResolving, setIsResolving] = useState(false);
  const [activeAction, setActiveAction] = useState<null | "map" | "create">(null);
  const [activeUnresolvedId, setActiveUnresolvedId] = useState<string | null>(null);
  const [mapSearch, setMapSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [createForm, setCreateForm] = useState<{ student_id: string; name: string; branch: string }>({
    student_id: "",
    name: "",
    branch: ""
  });
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const { data: unresolved = [], isLoading, error } = useQuery({
    queryKey: ["unresolved", season.id],
    queryFn: () => fetchUnresolvedIds(season.id)
  });
  const { data: students = [] } = useQuery({
    queryKey: ["students", season.id],
    queryFn: () => fetchStudents(season.id)
  });

  const filteredStudents = useMemo(() => {
    const term = mapSearch.trim().toLowerCase();

    if (!term) {
      return students;
    }

    return students.filter((student) => {
      const name = String(student.data?.name ?? "").toLowerCase();
      return student.student_id.toLowerCase().includes(term) || name.includes(term);
    });
  }, [mapSearch, students]);

  const closeModal = useCallback(() => {
    if (isResolving) {
      return;
    }

    setActiveAction(null);
    setActiveUnresolvedId(null);
    setMapSearch("");
    setSelectedStudentId("");
    setCreateForm({
      student_id: "",
      name: "",
      branch: ""
    });
  }, [isResolving]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && activeAction) {
        closeModal();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeAction, closeModal]);

  function handleMap(unresolvedId: string) {
    setActiveAction("map");
    setActiveUnresolvedId(unresolvedId);
    setMapSearch("");
    setSelectedStudentId("");
  }

  async function handleIgnore(unresolvedId: string) {
    setFeedback(null);
    setIsResolving(true);

    try {
      await requestJson(`/api/unresolved-ids`, "PATCH", {
        unresolved_id: unresolvedId,
        status: "IGNORED",
        resolution_reason: "Marked as ignored from unresolved panel"
      });

      await queryClient.invalidateQueries({ queryKey: ["unresolved", season.id] });

      setFeedback({
        type: "success",
        message: "Unresolved ID marked as ignored"
      });
    } catch (resolveError) {
      setFeedback({
        type: "error",
        message: resolveError instanceof Error ? resolveError.message : "Failed to resolve unresolved ID"
      });
    } finally {
      setIsResolving(false);
    }
  }

  async function handleMapConfirm() {
    if (!activeUnresolvedId) {
      return;
    }

    const trimmedStudentId = selectedStudentId.trim();
    if (!trimmedStudentId) {
      return;
    }

    setFeedback(null);
    setIsResolving(true);

    try {
      await requestJson(`/api/unresolved/${activeUnresolvedId}/map`, "POST", {
        target_student_id: trimmedStudentId
      });

      await queryClient.invalidateQueries({ queryKey: ["unresolved", season.id] });

      closeModal();

      setFeedback({
        type: "success",
        message: `Unresolved ID mapped to ${trimmedStudentId}`
      });
    } catch (mapError) {
      setFeedback({
        type: "error",
        message: mapError instanceof Error ? mapError.message : "Failed to map unresolved ID"
      });
    } finally {
      setIsResolving(false);
    }
  }

  function handleCreate(unresolvedId: string) {
    setActiveAction("create");
    setActiveUnresolvedId(unresolvedId);
    setCreateForm({
      student_id: "",
      name: "",
      branch: ""
    });
  }

  async function handleCreateConfirm() {
    if (!activeUnresolvedId) {
      return;
    }

    const studentId = createForm.student_id.trim();
    const name = createForm.name.trim();
    const branch = createForm.branch.trim();

    if (!studentId || !name || !branch) {
      return;
    }

    setFeedback(null);
    setIsResolving(true);

    try {
      await requestJson(`/api/unresolved/${activeUnresolvedId}/create`, "POST", {
        student_id: studentId,
        data: {
          name,
          branch
        }
      });

      await queryClient.invalidateQueries({ queryKey: ["unresolved", season.id] });
      await queryClient.invalidateQueries({ queryKey: ["students", season.id] });

      closeModal();

      setFeedback({
        type: "success",
        message: `Created student ${studentId} and resolved unresolved ID`
      });
    } catch (createError) {
      setFeedback({
        type: "error",
        message: createError instanceof Error ? createError.message : "Failed to create student from unresolved ID"
      });
    } finally {
      setIsResolving(false);
    }
  }

  return (
    <div data-testid="unresolved-page" className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Unresolved IDs</h1>
        <p className="mt-1 text-slate-600">Resolve student IDs that could not be automatically matched</p>
      </div>

      {feedback && (
        <div
          className={
            feedback.type === "success"
              ? "rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
              : "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          }
        >
          {feedback.message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-red-900">Error loading unresolved IDs</p>
            <p className="text-sm text-red-800">{error instanceof Error ? error.message : "Unknown error"}</p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : unresolved.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="text-slate-600">No unresolved IDs</p>
          <p className="text-sm text-slate-500 mt-1">All uploaded student IDs have been resolved</p>
        </div>
      ) : (
        <div data-testid="unresolved-list" className="space-y-3">
          {unresolved.map((item) => (
            <UnresolvedRow
              key={item.unresolved_id}
              unresolved={item}
              onMap={handleMap}
              onCreate={handleCreate}
              onIgnore={handleIgnore}
              isResolving={isResolving}
            />
          ))}
        </div>
      )}

      {activeAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {activeAction === "map" ? "Map to Existing Student" : "Create New Student"}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={isResolving}
                className="rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Close
              </button>
            </div>

            {activeAction === "map" ? (
              <div data-testid="unresolved-map-modal" className="space-y-4 p-4">
                <input
                  type="text"
                  value={mapSearch}
                  onChange={(event) => setMapSearch(event.target.value)}
                  placeholder="Search by student ID or name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                />

                <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
                  {filteredStudents.length === 0 ? (
                    <p className="p-4 text-sm text-slate-500">No matching students found</p>
                  ) : (
                    <ul className="divide-y divide-slate-200">
                      {filteredStudents.map((student) => (
                        <li key={student.student_id}>
                          <label
                            className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50"
                          >
                            <div>
                              <p className="text-sm font-medium text-slate-900">{student.student_id}</p>
                              <p className="text-xs text-slate-600">{String(student.data?.name ?? "-")}</p>
                            </div>
                            <input
                              type="radio"
                              name="target-student"
                              checked={selectedStudentId === student.student_id}
                              onChange={() => setSelectedStudentId(student.student_id)}
                            />
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isResolving}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    data-testid="unresolved-map-confirm"
                    type="button"
                    onClick={handleMapConfirm}
                    disabled={isResolving || !selectedStudentId.trim()}
                    className="rounded-lg border border-blue-300 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                  >
                    {isResolving ? "Resolving..." : "Confirm Map"}
                  </button>
                </div>
              </div>
            ) : (
              <div data-testid="unresolved-create-modal" className="space-y-4 p-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Student ID</label>
                  <input
                    type="text"
                    value={createForm.student_id}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, student_id: event.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
                  <input
                    type="text"
                    value={createForm.name}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Branch</label>
                  <input
                    type="text"
                    value={createForm.branch}
                    onChange={(event) => setCreateForm((prev) => ({ ...prev, branch: event.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={isResolving}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    data-testid="unresolved-create-confirm"
                    type="button"
                    onClick={handleCreateConfirm}
                    disabled={
                      isResolving ||
                      !createForm.student_id.trim() ||
                      !createForm.name.trim() ||
                      !createForm.branch.trim()
                    }
                    className="rounded-lg border border-emerald-300 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                  >
                    {isResolving ? "Resolving..." : "Confirm Create"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
