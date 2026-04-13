"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTrackSheet } from "@/hooks/useTrackSheet";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { AlertCircle, BarChart3, Users, Building2, FileUp } from "lucide-react";

import type { ActivityLog, UnresolvedId } from "@/types";

function formatDistanceToNow(date: Date, options?: { addSuffix?: boolean }): string {
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + " years" + (options?.addSuffix ? " ago" : "");
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + " months" + (options?.addSuffix ? " ago" : "");
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + " days" + (options?.addSuffix ? " ago" : "");
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + " hours" + (options?.addSuffix ? " ago" : "");
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + " minutes" + (options?.addSuffix ? " ago" : "");
  return Math.floor(seconds) + " seconds" + (options?.addSuffix ? " ago" : "");
}

async function fetchRecentActivity(seasonId: string, limit: number = 10): Promise<ActivityLog[]> {
  const response = await fetch(`/api/activity-log?season_id=${seasonId}&limit=${limit}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch recent activity");
  }

  const data = (await response.json()) as { success: boolean; data: ActivityLog[] };
  return data.data;
}

async function fetchUnresolved(seasonId: string): Promise<UnresolvedId[]> {
  const response = await fetch(`/api/unresolved-ids?season_id=${seasonId}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch unresolved IDs");
  }

  const data = (await response.json()) as { success: boolean; data: UnresolvedId[] };
  return data.data;
}

const ACTION_TYPE_LABELS: Record<string, string> = {
  MASTER_UPLOAD: "Master File Uploaded",
  CSV_UPLOAD_COMMITTED: "CSV Upload Committed",
  STATUS_OVERRIDE: "Status Changed",
  STUDENT_CREATED: "Student Created",
  STUDENT_EDITED: "Student Edited",
  COMPANY_CREATED: "Company Created",
  ROUND_CREATED: "Round Created",
  UNRESOLVED_RESOLVED: "Unresolved ID Resolved",
  SEASON_ACTIVATED: "Season Activated",
  SEASON_CONCLUDED: "Season Concluded",
  ACCOUNT_CREATED: "Account Created"
};

export default function DashboardPage() {
  const { user } = useCurrentUser();
  const { season } = useActiveSeason();
  const { students, companies } = useTrackSheet(season.id);

  const recentActivityQuery = useQuery({
    queryKey: ["recentActivity", season.id, 10],
    queryFn: () => fetchRecentActivity(season.id, 10)
  });

  const unresolvedQuery = useQuery({
    queryKey: ["unresolvedIds", season.id],
    queryFn: () => fetchUnresolved(season.id)
  });

  const totalStudents = students.length;
  const placedStudents = students.filter((s) => s.placement_status === "PLACED").length;
  const activeCompanies = companies.filter((c) => c.status === "ACTIVE").length;
  const placedPercentage = totalStudents > 0 ? Math.round((placedStudents / totalStudents) * 100) : 0;
  const unresolvedCount = unresolvedQuery.data?.length ?? 0;

  const navigateCards = [
    {
      title: "Track Sheet",
      description: "View and manage student placements",
      href: "/track-sheet",
      icon: BarChart3,
      roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM"]
    },
    {
      title: "Students",
      description: "Manage student records",
      href: "/students",
      icon: Users,
      roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]
    },
    {
      title: "Companies",
      description: "Manage company information",
      href: "/companies",
      icon: Building2,
      roles: ["CONVENER", "DEPUTY_CONVENER", "ASSIGNMENT_TEAM", "CR"]
    },
    {
      title: "Exports",
      description: "Export data to CSV",
      href: "/exports",
      icon: FileUp,
      roles: ["CONVENER", "DEPUTY_CONVENER"]
    }
  ];

  const userRole = user?.role ?? "GENERAL";
  const visibleCards = navigateCards.filter((card) => card.roles.includes(userRole));

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Welcome, {user?.email || "User"}</h1>
        <p className="mt-2 text-slate-600">
          {season.label} • {season.isPublished ? "Published" : "Draft"}
        </p>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm font-medium text-slate-600">Total Students</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{totalStudents}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm font-medium text-slate-600">Placed</p>
          <p className="mt-2 text-3xl font-bold text-green-600">{placedStudents}</p>
          <p className="mt-1 text-xs text-slate-500">{placedPercentage}%</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm font-medium text-slate-600">Active Companies</p>
          <p className="mt-2 text-3xl font-bold text-slate-900">{activeCompanies}</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6">
          <p className="text-sm font-medium text-slate-600">Unresolved IDs</p>
          {unresolvedQuery.isLoading ? (
            <p className="mt-2 text-sm text-slate-500">Loading...</p>
          ) : unresolvedQuery.error ? (
            <div className="mt-2 flex items-center gap-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              <span>Failed to load</span>
            </div>
          ) : (
            <p className="mt-2 text-3xl font-bold text-amber-600">{unresolvedCount}</p>
          )}
        </div>
      </div>

      {/* Navigation Cards */}
      <div>
        <h2 className="mb-4 text-xl font-semibold text-slate-900">Quick Actions</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className="group rounded-lg border border-slate-200 bg-white p-6 hover:border-brand hover:shadow-md transition-all"
              >
                <Icon className="h-8 w-8 text-brand mb-3 group-hover:scale-110 transition-transform" />
                <h3 className="font-semibold text-slate-900">{card.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{card.description}</p>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="mb-4 font-semibold text-slate-900">Recent Activity</h2>
        {recentActivityQuery.error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-red-900">Error loading recent activity</p>
              <p className="text-sm text-red-800">Please try again.</p>
            </div>
          </div>
        ) : recentActivityQuery.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : (recentActivityQuery.data?.length ?? 0) === 0 ? (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center">
            <p className="text-slate-600">No recent activity yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recentActivityQuery.data?.map((log) => (
              <div key={log.log_id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {ACTION_TYPE_LABELS[log.action_type] || log.action_type}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-600">{log.description}</p>
                    <p className="mt-1 text-xs text-slate-500">{log.actor_email || log.actor_uid}</p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <p>{formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}</p>
                    <p>{new Date(log.created_at).toLocaleTimeString()}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
