import { FieldValue } from "firebase-admin/firestore";

import { parseCsvText, normalizeIdentifier, selectIdColumn, normalizeHeader } from "@/lib/csv/parser";
import { adminDb } from "@/lib/firebase/admin";

export type MasterImportValidation = {
  id_column: string;
  total_rows: number;
  valid_rows: number;
  duplicate_ids: string[];
  missing_id_rows: number[];
  parser_errors: string[];
};

export type MasterImportResult = MasterImportValidation & {
  created_count: number;
  skipped_count: number;
};

export type MasterImportInput = {
  season_id: string;
  csv_text: string;
  id_column?: string;
  source_file?: string;
  uploaded_by: string;
  commit: boolean;
};

export function validateMasterCsv(input: {
  csv_text: string;
  id_column?: string;
}): MasterImportValidation & {
  rows: Array<{ student_id: string; data: Record<string, string> }>;
} {
  const parsed = parseCsvText(input.csv_text);

  if (parsed.errors.length > 0) {
    return {
      id_column: input.id_column ? normalizeHeader(input.id_column) : "",
      total_rows: parsed.rows.length,
      valid_rows: 0,
      duplicate_ids: [],
      missing_id_rows: [],
      parser_errors: parsed.errors,
      rows: []
    };
  }

  const idColumn = selectIdColumn(parsed.headers, input.id_column);
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  const missingIdRows: number[] = [];
  const rows: Array<{ student_id: string; data: Record<string, string> }> = [];

  parsed.rows.forEach((row, index) => {
    const rawId = row[idColumn] ?? "";
    const normalizedId = normalizeIdentifier(rawId);

    if (!normalizedId) {
      missingIdRows.push(index + 2);
      return;
    }

    if (seen.has(normalizedId)) {
      duplicates.add(rawId.trim());
      return;
    }

    seen.add(normalizedId);
    rows.push({
      student_id: rawId.trim(),
      data: row
    });
  });

  return {
    id_column: idColumn,
    total_rows: parsed.rows.length,
    valid_rows: rows.length,
    duplicate_ids: Array.from(duplicates),
    missing_id_rows: missingIdRows,
    parser_errors: parsed.errors,
    rows
  };
}

export async function importMasterCsv(input: MasterImportInput): Promise<MasterImportResult> {
  const validated = validateMasterCsv({
    csv_text: input.csv_text,
    id_column: input.id_column
  });

  const preValidationSkippedCount = validated.total_rows - validated.valid_rows;

  if (validated.parser_errors.length > 0 || validated.missing_id_rows.length > 0) {
    return {
      ...validated,
      created_count: 0,
      skipped_count: validated.total_rows
    };
  }

  if (!input.commit) {
    return {
      ...validated,
      created_count: 0,
      skipped_count: preValidationSkippedCount
    };
  }

  const studentsCol = adminDb.collection("students");
  let createdCount = 0;
  let skippedCount = 0;

  await adminDb.runTransaction(async (tx) => {
    const refs = validated.rows.map((row) => studentsCol.doc(row.student_id));
    const existingDocs = refs.length > 0 ? await tx.getAll(...refs) : [];

    for (let index = 0; index < validated.rows.length; index += 1) {
      const row = validated.rows[index];
      const ref = refs[index];
      const existing = existingDocs[index];

      if (existing.exists) {
        skippedCount += 1;
        continue;
      }

      tx.set(ref, {
        student_id: row.student_id,
        season_id: input.season_id,
        data: row.data,
        source_file: input.source_file,
        placement_status: "UNPLACED",
        companies_applied: [],
        status_overrides: [],
        created_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp()
      });

      createdCount += 1;
    }
  });

  return {
    ...validated,
    created_count: createdCount,
    skipped_count: preValidationSkippedCount + skippedCount
  };
}
