import { NextRequest, NextResponse } from "next/server";

import { AuthError, errorResponse, withAuth } from "@/lib/auth-middleware";
import { listCompaniesBySeason } from "@/lib/db/companies";
import { listStudentsBySeason } from "@/lib/db/students";
import { adminDb } from "@/lib/firebase/admin";

function toCsvLine(values: Array<string | number | boolean | null | undefined>): string {
  return values
    .map((value) => {
      if (value === null || typeof value === "undefined") return "";
      const stringValue = String(value);
      if (stringValue.includes(",") || stringValue.includes('"') || stringValue.includes("\n")) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    })
    .join(",");
}

function csvResponse(fileName: string, csv: string) {
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename=${fileName}`
    }
  });
}

export async function GET(request: NextRequest) {
  try {
    await withAuth(request);

    const exportType = request.nextUrl.searchParams.get("type");
    const seasonId = request.nextUrl.searchParams.get("season_id");

    if (!exportType || !seasonId) {
      return errorResponse(400, "INVALID_REQUEST", "type and season_id are required");
    }

    if (exportType === "students") {
      const students = await listStudentsBySeason(seasonId);
      const csv = [
        toCsvLine(["student_id", "season_id", "placement_status"]),
        ...students.map((student) =>
          toCsvLine([student.student_id, student.season_id, student.placement_status])
        )
      ].join("\n");

      return csvResponse(`students_${seasonId}.csv`, csv);
    }

    if (exportType === "companies") {
      const companies = await listCompaniesBySeason(seasonId);
      const csv = [
        toCsvLine(["company_id", "name", "effective_ctc_lpa", "status"]),
        ...companies.map((company) =>
          toCsvLine([company.company_id, company.name, company.effective_ctc_lpa, company.status])
        )
      ].join("\n");

      return csvResponse(`companies_${seasonId}.csv`, csv);
    }

    if (exportType === "applications") {
      const snapshot = await adminDb.collection("applications").where("season_id", "==", seasonId).get();
      const csv = [
        toCsvLine(["app_id", "student_id", "company_id", "status", "current_round"]),
        ...snapshot.docs.map((doc) => {
          const data = doc.data();
          return toCsvLine([data.app_id ?? doc.id, data.student_id, data.company_id, data.status, data.current_round]);
        })
      ].join("\n");

      return csvResponse(`applications_${seasonId}.csv`, csv);
    }

    return errorResponse(400, "INVALID_REQUEST", "Unsupported export type");
  } catch (error) {
    if (error instanceof AuthError) {
      return errorResponse(error.status, error.code, error.message);
    }

    return errorResponse(500, "EXPORT_FAILED", "Unable to build export");
  }
}
