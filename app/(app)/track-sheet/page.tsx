"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useTrackSheet } from "@/hooks/useTrackSheet";
import { TrackSheetTable } from "@/components/track-sheet/TrackSheetTable";
import { TrackSheetFilters } from "@/components/track-sheet/TrackSheetFilters";
import { useState } from "react";

import type { StudentPlacementStatus } from "@/types/enums";

export default function TrackSheetPage() {
  const { season } = useActiveSeason();
  const { students, studentsLoading, statusOverrideMutation } = useTrackSheet(season.id);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StudentPlacementStatus[]>([]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Track Sheet</h1>
        <p className="mt-1 text-slate-600">Monitor and manage student placements across all companies</p>
      </div>

      <TrackSheetFilters
        onSearchChange={setSearchQuery}
        onStatusFilterChange={setStatusFilter}
        selectedStatuses={statusFilter}
      />

      <div>
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-medium text-slate-600">Total: {students.length} students</p>
        </div>

        <TrackSheetTable
          students={students}
          loading={studentsLoading}
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          onStatusOverride={async (studentId, data) => {
            await statusOverrideMutation.mutateAsync({
              studentId,
              data: {
                status: data.status,
                reason: data.reason
              }
            });
          }}
        />
      </div>
    </div>
  );
}
