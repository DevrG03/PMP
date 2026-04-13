"use client";

import { useActiveSeason } from "@/hooks/useActiveSeason";
import { useTrackSheet } from "@/hooks/useTrackSheet";
import { useState } from "react";
import { FileUp, Download } from "lucide-react";

type ExportType = "students" | "companies" | "applications";

export default function ExportsPage() {
  const { season } = useActiveSeason();
  const { students, companies } = useTrackSheet(season.id);

  const [exportType, setExportType] = useState<ExportType>("students");
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportOptions: Array<{ value: ExportType; label: string; description: string }> = [
    {
      value: "students",
      label: "Student Data",
      description: "Export all student records with their current status"
    },
    {
      value: "companies",
      label: "Company Data",
      description: "Export all company information and details"
    },
    {
      value: "applications",
      label: "Application Data",
      description: "Export all student-company applications"
    }
  ];

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/exports?type=${exportType}&season_id=${season.id}`,
        {
          credentials: "include"
        }
      );

      if (!response.ok) {
        throw new Error("Failed to export data");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${exportType}_${season.id}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold text-slate-900">Exports</h1>
        <p className="mt-1 text-slate-600">Export data to CSV format for analysis</p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 p-4">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-3">
            Select Data to Export
          </label>

          <div className="space-y-2">
            {exportOptions.map((option) => (
              <label
                key={option.value}
                className="flex items-start gap-3 p-4 border border-slate-200 rounded-lg cursor-pointer hover:border-brand hover:bg-brand/5 transition-all"
              >
                <input
                  type="radio"
                  name="exportType"
                  value={option.value}
                  checked={exportType === option.value}
                  onChange={(e) => setExportType(e.target.value as ExportType)}
                  className="mt-1 rounded-full border-slate-300 text-brand focus:ring-brand"
                />
                <div>
                  <p className="font-medium text-slate-900">{option.label}</p>
                  <p className="text-sm text-slate-600">{option.description}</p>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Preview Info */}
        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm font-medium text-slate-900 mb-2">Export Preview</p>
          <ul className="text-sm text-slate-600 space-y-1">
            {exportType === "students" && (
              <>
                <li>• Total Records: {students.length}</li>
                <li>• Format: CSV with student ID, status, and standing offer</li>
                <li>• File: students_{season.id}.csv</li>
              </>
            )}
            {exportType === "companies" && (
              <>
                <li>• Total Records: {companies.length}</li>
                <li>• Format: CSV with company info, CTC, category, and status</li>
                <li>• File: companies_{season.id}.csv</li>
              </>
            )}
            {exportType === "applications" && (
              <>
                <li>• Total Records: Calculated during export</li>
                <li>• Format: CSV with application details and status</li>
                <li>• File: applications_{season.id}.csv</li>
              </>
            )}
          </ul>
        </div>

        <button
          onClick={handleExport}
          disabled={isExporting}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-brand px-6 py-3 font-medium text-white hover:bg-brand/90 disabled:opacity-50 transition-all"
        >
          <Download className="h-5 w-5" />
          {isExporting ? "Exporting..." : "Export as CSV"}
        </button>
      </div>

      {/* Information */}
      <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
        <h3 className="font-medium text-blue-900 mb-2">About Exports</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Exports are in CSV format for compatibility with Excel and other tools</li>
          <li>• All timestamps are in UTC</li>
          <li>• Data reflects the current state in the database</li>
          <li>• For large datasets, exports may take a few moments</li>
        </ul>
      </div>
    </div>
  );
}
