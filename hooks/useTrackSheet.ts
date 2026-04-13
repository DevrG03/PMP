"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import type { Student, Company, Round, Application } from "@/types";

const QUERY_KEYS = {
  students: (seasonId: string) => ["students", seasonId],
  companies: (seasonId: string) => ["companies", seasonId],
  company: (companyId: string) => ["company", companyId],
  rounds: (companyId: string) => ["rounds", companyId],
  applications: (companyId: string) => ["applications", companyId],
  activityLog: (seasonId: string) => ["activityLog", seasonId],
  unresolved: (seasonId: string) => ["unresolved", seasonId]
};

async function fetchStudents(seasonId: string) {
  const response = await fetch(`/api/students?season_id=${seasonId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch students");
  }

  const data = (await response.json()) as { success: boolean; data: Student[] };
  return data.data;
}

async function fetchCompanies(seasonId: string) {
  const response = await fetch(`/api/companies?season_id=${seasonId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch companies");
  }

  const data = (await response.json()) as { success: boolean; data: Company[] };
  return data.data;
}

async function fetchRounds(companyId: string) {
  const response = await fetch(`/api/rounds?company_id=${companyId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch rounds");
  }

  const data = (await response.json()) as { success: boolean; data: Round[] };
  return data.data;
}

async function overrideStudentStatus(
  studentId: string,
  statusUpdate: { status: string; reason: string; standing_offer?: unknown }
) {
  const response = await fetch(`/api/students/${studentId}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(statusUpdate),
    credentials: "include"
  });

  if (!response.ok) {
    const error = (await response.json()) as { error?: { message: string } };
    throw new Error(error.error?.message || "Failed to override status");
  }

  return response.json();
}

async function resolveUnresolvedId(resolveData: {
  unresolved_id: string;
  status: string;
  resolved_to_student_id?: string;
  resolution_reason?: string;
}) {
  const response = await fetch(`/api/unresolved-ids`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(resolveData),
    credentials: "include"
  });

  if (!response.ok) {
    const error = (await response.json()) as { error?: { message: string } };
    throw new Error(error.error?.message || "Failed to resolve");
  }

  return response.json();
}

export function useTrackSheet(seasonId: string) {
  const queryClient = useQueryClient();

  const studentsQuery = useQuery({
    queryKey: QUERY_KEYS.students(seasonId),
    queryFn: () => fetchStudents(seasonId),
    enabled: !!seasonId
  });

  const companiesQuery = useQuery({
    queryKey: QUERY_KEYS.companies(seasonId),
    queryFn: () => fetchCompanies(seasonId),
    enabled: !!seasonId
  });

  const statusOverrideMutation = useMutation({
    mutationFn: ({ studentId, data }: { studentId: string; data: Parameters<typeof overrideStudentStatus>[1] }) =>
      overrideStudentStatus(studentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.students(seasonId) });
    }
  });

  const resolveUnresolvedMutation = useMutation({
    mutationFn: resolveUnresolvedId,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.unresolved(seasonId) });
    }
  });

  return {
    students: studentsQuery.data ?? [],
    studentsLoading: studentsQuery.isLoading,
    studentsError: studentsQuery.error,
    companies: companiesQuery.data ?? [],
    companiesLoading: companiesQuery.isLoading,
    companiesError: companiesQuery.error,
    statusOverrideMutation,
    resolveUnresolvedMutation,
    refetchStudents: studentsQuery.refetch,
    refetchCompanies: companiesQuery.refetch
  };
}

export function useStudents(seasonId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.students(seasonId),
    queryFn: () => fetchStudents(seasonId),
    enabled: !!seasonId
  });
}

export function useCompanies(seasonId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.companies(seasonId),
    queryFn: () => fetchCompanies(seasonId),
    enabled: !!seasonId
  });
}

export function useRounds(companyId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.rounds(companyId),
    queryFn: () => fetchRounds(companyId),
    enabled: !!companyId
  });
}

export const queryKeys = QUERY_KEYS;
