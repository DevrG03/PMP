"use client";

import { DragEvent, useRef } from "react";
import { FileUp, Loader2 } from "lucide-react";

type UploadZoneProps = {
  onFilesSelected: (files: File[]) => void;
  isProcessing?: boolean;
  acceptedTypes?: string;
  title?: string;
};

export function UploadZone({
  onFilesSelected,
  isProcessing = false,
  acceptedTypes = ".csv,.xlsx,.xls",
  title = "Upload Source File"
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  function handleFiles(files: FileList | null) {
    if (!files || files.length === 0 || isProcessing) {
      return;
    }

    onFilesSelected(Array.from(files));
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    handleFiles(event.dataTransfer.files);
  }

  function onDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
  }

  return (
    <section data-testid="upload-zone" className="rounded-2xl border border-brand/20 bg-white/90 p-5 shadow-panel">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-brand">{title}</h2>
        {isProcessing ? (
          <span className="inline-flex items-center gap-2 text-sm font-medium text-brand" aria-live="polite">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Processing file
          </span>
        ) : null}
      </div>

      <label
        onDrop={onDrop}
        onDragOver={onDragOver}
        className="flex min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-accent/50 bg-accent/5 px-4 text-center transition hover:border-accent hover:bg-accent/10"
      >
        <FileUp className="h-8 w-8 text-accent" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-brand">Drop CSV/XLSX here or click to browse</p>
          <p className="mt-1 text-xs text-slate-600">Accepted formats: CSV, XLSX, XLS</p>
        </div>
        <input
          data-testid="upload-input"
          ref={inputRef}
          type="file"
          accept={acceptedTypes}
          className="sr-only"
          onChange={(event) => handleFiles(event.target.files)}
          disabled={isProcessing}
        />
      </label>
    </section>
  );
}
