"use client";

import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";

import { StudentDrawer } from "@/components/track-sheet/StudentDrawer";
import { StatusOverrideModal } from "@/components/students/StatusOverrideModal";
import type { Student, StudentPlacementStatus } from "@/types";

type TrackSheetTableProps = {
  students: Student[];
  loading: boolean;
  searchQuery: string;
  statusFilter: StudentPlacementStatus[];
  onStatusOverride?: (studentId: string, data: { status: string; reason: string }) => Promise<void>;
};

export function TrackSheetTable({
  students,
  loading,
  searchQuery,
  statusFilter,
  onStatusOverride
}: TrackSheetTableProps) {
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [statusOverrideStudent, setStatusOverrideStudent] = useState<string | null>(null);
  const [isOverriding, setIsOverriding] = useState(false);

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      const matchesSearch =
        !searchQuery ||
        student.student_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        JSON.stringify(student.data)
          .toLowerCase()
          .includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter.length === 0 || statusFilter.includes(student.placement_status);

      return matchesSearch && matchesStatus;
    });
  }, [students, searchQuery, statusFilter]);

  const handleStatusOverride = async (data: { status: string; reason: string }) => {
    if (!statusOverrideStudent || !onStatusOverride) return;

    setIsOverriding(true);
    try {
      await onStatusOverride(statusOverrideStudent, data);
      setStatusOverrideStudent(null);
    } finally {
      setIsOverriding(false);
    }
  };

  const getStatusColor = (status: StudentPlacementStatus) => {
    switch (status) {
      case "PLACED":
        return "bg-green-100 text-green-800";
      case "REJECTED":
        return "bg-red-100 text-red-800";
      case "SELECTED":
        return "bg-blue-100 text-blue-800";
      case "SHORTLISTED":
        return "bg-purple-100 text-purple-800";
      case "REGISTERED":
        return "bg-yellow-100 text-yellow-800";
      default:
        return "bg-slate-100 text-slate-800";
    }
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 overflow-hidden">
        <div className="space-y-2 p-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 bg-slate-200 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (filteredStudents.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-12 text-center">
        <p className="text-slate-600">No students found</p>
        {searchQuery || statusFilter.length > 0 ? (
          <p className="text-xs text-slate-500 mt-1">Try adjusting your search or filters</p>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                  Student ID
                </th>
                <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                  Companies Applied
                </th>
                <th scope="col" className="px-4 py-3 text-left font-semibold text-slate-700">
                  Offer
                </th>
                <th scope="col" className="px-4 py-3 text-right font-semibold text-slate-700">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredStudents.map((student) => (
                <tr key={student.student_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">{student.student_id}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(student.placement_status)}`}
                    >
                      {student.placement_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {student.companies_applied.length > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs">
                        {student.companies_applied.length}
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {student.standing_offer ? (
                      <span className="text-xs font-medium">
                        ₹{student.standing_offer.effective_ctc_lpa} LPA
                      </span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(student)}
                      className="inline-flex items-center gap-1 px-3 py-1 text-sm font-medium text-brand hover:bg-brand/10 rounded"
                    >
                      View
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <StudentDrawer
        isOpen={!!selectedStudent}
        student={selectedStudent}
        onClose={() => setSelectedStudent(null)}
        onStatusChange={() => setStatusOverrideStudent(selectedStudent?.student_id ?? null)}
      />

      {statusOverrideStudent && (
        <StatusOverrideModal
          isOpen={true}
          studentId={statusOverrideStudent}
          currentStatus={
            students.find((s) => s.student_id === statusOverrideStudent)?.placement_status || ""
          }
          onClose={() => setStatusOverrideStudent(null)}
          onSubmit={handleStatusOverride}
        />
      )}
    </>
  );
}
