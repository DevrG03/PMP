import { FileSpreadsheet } from "lucide-react";

import { StatusBadge } from "@/components/ui/StatusBadge";

type UploadPreviewProps = {
  fileName?: string;
  rowCount?: number;
  columns?: string[];
  sampleRows?: Array<Record<string, string | number | null>>;
  isProcessing?: boolean;
};

export function UploadPreview({
  fileName,
  rowCount = 0,
  columns = [],
  sampleRows = [],
  isProcessing = false
}: UploadPreviewProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FileSpreadsheet className="h-6 w-6 text-accent" aria-hidden="true" />
          <div>
            <h2 className="text-base font-semibold text-brand">Upload Preview</h2>
            <p className="text-sm text-slate-600">{fileName ?? "No file selected yet"}</p>
          </div>
        </div>
        <StatusBadge status={isProcessing ? "processing" : fileName ? "success" : "idle"} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-lg bg-slate-100 p-3">
          <p className="text-xs uppercase tracking-wide text-slate-500">Rows</p>
          <p className="text-lg font-semibold text-brand">{rowCount}</p>
        </div>
        <div className="rounded-lg bg-slate-100 p-3">
          <p className="text-xs uppercase tracking-wide text-slate-500">Columns</p>
          <p className="text-lg font-semibold text-brand">{columns.length}</p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-slate-100">
            <tr>
              {columns.length > 0 ? (
                columns.map((column) => (
                  <th key={column} className="px-3 py-2 font-semibold text-brand">
                    {column}
                  </th>
                ))
              ) : (
                <th className="px-3 py-2 font-semibold text-brand">Preview</th>
              )}
            </tr>
          </thead>
          <tbody>
            {sampleRows.length > 0 ? (
              sampleRows.slice(0, 5).map((row, rowIndex) => (
                <tr key={`row-${rowIndex}`} className="border-t border-slate-200">
                  {columns.map((column) => (
                    <td key={`${rowIndex}-${column}`} className="px-3 py-2 text-slate-700">
                      {String(row[column] ?? "")}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-3 py-5 text-sm text-slate-500">Rows will appear here after upload parsing.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
