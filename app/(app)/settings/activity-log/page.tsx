"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle } from "lucide-react";

import type { ActivityLog } from "@/types";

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

async function fetchActivityLog(seasonId: string, limit: number = 100): Promise<ActivityLog[]> {
  const response = await fetch(`/api/activity-log?season_id=${seasonId}&limit=${limit}`, {
    credentials: "include"
  });

  if (!response.ok) {
    throw new Error("Failed to fetch activity log");
  }

  const data = (await response.json()) as { success: boolean; data: ActivityLog[] };
  return data.data;
}

const ACTION_TYPE_LABELS: Record<string, string> = {
  MASTER_UPLOAD: "Master File Uploaded",
  UPLOAD_PREVIEWED: "Upload Preview Generated",
  UPLOAD_CANCELLED: "Upload Cancelled",
  CSV_UPLOAD_COMMITTED: "CSV Upload Committed",
  STATUS_OVERRIDE: "Status Changed",
  STUDENT_CREATED: "Student Created",
  STUDENT_EDITED: "Student Edited",
  COMPANY_CREATED: "Company Created",
  COMPANY_EDITED: "Company Updated",
  ROUND_CREATED: "Round Created",
  UNRESOLVED_RESOLVED: "Unresolved ID Resolved",
  SEASON_ACTIVATED: "Season Activated",
  SEASON_CONCLUDED: "Season Concluded",
  ACCOUNT_CREATED: "Account Created",
  ACCOUNT_DELETED: "Account Deleted"
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
  student: "Student",
  company: "Company",
  round: "Round",
  season: "Season",
  application: "Application",
  upload: "Upload",
  account: "Account",
  unresolved: "Unresolved ID"
};

export default function ActivityLogPage() {
  const { season } = useActiveSeason();
  const { data: logs = [], isLoading, error } = useQuery({
    queryKey: ["activityLog", season.id],
    queryFn: () => fetchActivityLog(season.id, 200)
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Activity Log</h1>
        <p className="mt-1 text-slate-600">View all actions and changes in this season</p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-red-900">Error loading activity log</p>
            <p className="text-sm text-red-800">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 bg-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
          <p className="text-slate-600">No activity recorded</p>
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div
              key={log.log_id}
              className="rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-300 transition-all"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="inline-flex items-center rounded-full bg-blue-100 px-3 py-0.5 text-xs font-medium text-blue-800">
                      {ACTION_TYPE_LABELS[log.action_type] || log.action_type}
                    </span>
                    <span className="text-xs text-slate-500">
                      {ENTITY_TYPE_LABELS[log.entity_type] || log.entity_type}
                    </span>
                  </div>

                  <p className="text-sm text-slate-900 font-medium">{log.description}</p>

                  <div className="mt-2 flex items-center gap-4 text-xs text-slate-600">
                    <span>{log.actor_email || log.actor_uid}</span>
                    <span>•</span>
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5">
                      {log.actor_role}
                    </span>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  <p className="text-xs text-slate-500">
                    {formatDistanceToNow(new Date(log.created_at), { addSuffix: true })}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </p>
                </div>
              </div>

              {log.metadata && Object.keys(log.metadata).length > 0 && (
                <div className="mt-3 rounded bg-slate-50 p-2">
                  <details className="text-xs">
                    <summary className="cursor-pointer font-medium text-slate-700 hover:text-slate-900">
                      Details
                    </summary>
                    <pre className="mt-2 overflow-x-auto text-slate-600">
                      {JSON.stringify(log.metadata, null, 2)}
                    </pre>
                  </details>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
