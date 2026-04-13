"use client";

import { StatusBadge } from "@/components/ui/StatusBadge";

export type MapperField = {
  key: string;
  label: string;
  required?: boolean;
};

type ColumnMapperProps = {
  sourceColumns: string[];
  targetFields: MapperField[];
  mappings: Record<string, string>;
  onChange: (nextMappings: Record<string, string>) => void;
};

export function ColumnMapper({ sourceColumns, targetFields, mappings, onChange }: ColumnMapperProps) {
  function update(fieldKey: string, value: string) {
    onChange({
      ...mappings,
      [fieldKey]: value
    });
  }

  const requiredTotal = targetFields.filter((field) => field.required).length;
  const requiredMapped = targetFields.filter((field) => field.required && mappings[field.key]).length;
  const mappingDone = requiredTotal > 0 && requiredTotal === requiredMapped;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-brand">Column Mapping</h2>
          <p className="text-sm text-slate-600">Map uploaded columns to internal fields before import.</p>
        </div>
        <StatusBadge status={mappingDone ? "success" : "warning"} label={`${requiredMapped}/${requiredTotal} required`} />
      </div>

      <div className="grid gap-3">
        {targetFields.map((field) => (
          <label key={field.key} className="grid gap-1 rounded-xl border border-slate-200 p-3 sm:grid-cols-2 sm:items-center">
            <span className="text-sm font-medium text-brand">
              {field.label}
              {field.required ? <span className="ml-1 text-danger">*</span> : null}
            </span>

            <select
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none ring-brand/30 transition focus:ring-2"
              value={mappings[field.key] ?? ""}
              onChange={(event) => update(field.key, event.target.value)}
            >
              <option value="">Select source column</option>
              {sourceColumns.map((column) => (
                <option key={`${field.key}-${column}`} value={column}>
                  {column}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </section>
  );
}
