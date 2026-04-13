"use client";

import { Search, Filter } from "lucide-react";
import { useState } from "react";

import type { StudentPlacementStatus } from "@/types/enums";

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

type TrackSheetFiltersProps = {
  onSearchChange: (query: string) => void;
  onStatusFilterChange: (statuses: StudentPlacementStatus[]) => void;
  selectedStatuses: StudentPlacementStatus[];
};

export function TrackSheetFilters({
  onSearchChange,
  onStatusFilterChange,
  selectedStatuses
}: TrackSheetFiltersProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showStatusFilter, setShowStatusFilter] = useState(false);

  const handleStatusToggle = (status: StudentPlacementStatus) => {
    if (selectedStatuses.includes(status)) {
      onStatusFilterChange(selectedStatuses.filter((s) => s !== status));
    } else {
      onStatusFilterChange([...selectedStatuses, status]);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    onSearchChange("");
    onStatusFilterChange([]);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search by student ID..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              onSearchChange(e.target.value);
            }}
            className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2 text-sm placeholder-slate-400 focus:border-brand focus:ring-1 focus:ring-brand"
          />
        </div>

        {/* Status Filter */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowStatusFilter(!showStatusFilter)}
            className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Filter className="h-4 w-4" />
            <span>Status</span>
            {selectedStatuses.length > 0 && (
              <span className="ml-1 rounded-full bg-brand px-2 py-0.5 text-xs text-white">
                {selectedStatuses.length}
              </span>
            )}
          </button>

          {showStatusFilter && (
            <div className="absolute right-0 z-10 mt-2 w-56 rounded-lg border border-slate-200 bg-white shadow-lg">
              <div className="max-h-64 overflow-y-auto p-3 space-y-2">
                {PLACEMENT_STATUSES.map((status) => (
                  <label key={status} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedStatuses.includes(status)}
                      onChange={() => handleStatusToggle(status)}
                      className="rounded border-slate-300 text-brand focus:ring-brand"
                    />
                    <span className="text-sm text-slate-700">{status}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Reset Button */}
        {(searchQuery || selectedStatuses.length > 0) && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            Reset Filters
          </button>
        )}
      </div>
    </div>
  );
}
