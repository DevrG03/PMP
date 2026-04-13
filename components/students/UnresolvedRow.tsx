"use client";

import type { UnresolvedId } from "@/types";

type UnresolvedRowProps = {
  unresolved: UnresolvedId;
  onMap: (unresolvedId: string) => void;
  onCreate: (unresolvedId: string) => void;
  onIgnore: (unresolvedId: string) => void;
  isResolving: boolean;
};

export function UnresolvedRow({ unresolved, onMap, onCreate, onIgnore, isResolving }: UnresolvedRowProps) {
  return (
    <div data-testid="unresolved-row" className="rounded-lg border border-slate-200 p-4 hover:border-slate-300">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <p data-testid="unresolved-student-id" className="font-medium text-slate-900">{unresolved.student_id_raw}</p>
          <p className="text-xs text-slate-500">ID from upload: {unresolved.upload_type}</p>
        </div>
        <span className="inline-flex items-center rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
          {unresolved.status}
        </span>
      </div>

      {unresolved.row_data && Object.keys(unresolved.row_data).length > 0 && (
        <div className="mb-4 grid gap-2 rounded-lg bg-slate-50 p-3 text-xs">
          {Object.entries(unresolved.row_data).slice(0, 3).map(([key, value]) => (
            <div key={key} className="flex justify-between">
              <span className="text-slate-600">{key}:</span>
              <span className="font-mono text-slate-900">{String(value)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button
          data-testid="unresolved-map-btn"
          type="button"
          onClick={() => onMap(unresolved.unresolved_id)}
          disabled={isResolving}
          className="rounded-lg border border-blue-300 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
        >
          Map
        </button>
        <button
          data-testid="unresolved-create-btn"
          type="button"
          onClick={() => onCreate(unresolved.unresolved_id)}
          disabled={isResolving}
          className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
        >
          Create
        </button>
        <button
          data-testid="unresolved-ignore-btn"
          type="button"
          onClick={() => onIgnore(unresolved.unresolved_id)}
          disabled={isResolving}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Ignore
        </button>
      </div>
    </div>
  );
}
