import { describe, expect, it } from "vitest";

import {
  computeStatusChanges,
  normalizeId,
  type StatusEngineInput,
  type StatusEngineResult
} from "../lib/status-engine";
import type { StudentPlacementStatus, ApplicationStatus } from "@/types/enums";

// ============================================================================
// TEST SUITE: normalizeId
// ============================================================================
describe("normalizeId", () => {
  it("should trim and lowercase valid student IDs", () => {
    expect(normalizeId("  22BCE001  ")).toBe("22bce001");
    expect(normalizeId("22BCE001")).toBe("22bce001");
    expect(normalizeId("STUDENT001")).toBe("student001");
  });

  it("should return empty string for whitespace-only input", () => {
    expect(normalizeId("   ")).toBe("");
    expect(normalizeId("\t\n")).toBe("");
  });

  it("should handle special characters", () => {
    expect(normalizeId("  S-001  ")).toBe("s-001");
    expect(normalizeId("ROLL_2024")).toBe("roll_2024");
  });

  it("should handle empty string", () => {
    expect(normalizeId("")).toBe("");
  });
});

// ============================================================================
// TEST SUITE: REGISTRATION flow
// ============================================================================
describe("computeStatusChanges - REGISTRATION", () => {
  it("should classify unresolved when student ID is empty/whitespace", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [
        { row_number: 1, student_id_raw: "" },
        { row_number: 2, student_id_raw: "   " },
        { row_number: 3, student_id_raw: "\t" }
      ],
      students_by_normalized_id: {},
      applications_by_student_id: {}
    });

    expect(result.counts.total_rows).toBe(3);
    expect(result.counts.unresolved).toBe(3);
    expect(result.unresolved).toHaveLength(3);
    result.unresolved.forEach((row) => {
      expect(row.reason).toBe("INVALID_STUDENT_ID");
    });
  });

  it("should classify unresolved when student not found", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "UNKNOWN_ID" }],
      students_by_normalized_id: {},
      applications_by_student_id: {}
    });

    expect(result.counts.unresolved).toBe(1);
    expect(result.unresolved[0]).toMatchObject({
      row_number: 1,
      student_id_raw: "UNKNOWN_ID",
      reason: "STUDENT_NOT_FOUND"
    });
  });

  it("should reject registration when disciplinary ban does not include the company", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: [],
          disciplinary_ban_remaining_companies: 1,
          disciplinary_ban_history: ["c2"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]).toMatchObject({
      row_number: 1,
      student_id_raw: "S1",
      student_id: "S1",
      reason: "DISCIPLINARY_BAN"
    });
  });

  it("should block registration for PLACED (terminal status) students", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "22BCE002" }],
      students_by_normalized_id: {
        "22bce002": {
          student_id: "22BCE002",
          placement_status: "PLACED",
          companies_applied: ["c0"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]).toMatchObject({
      row_number: 1,
      reason: "PLACED_TERMINAL"
    });
    expect(result.counts.matched).toBe(0);
  });

  it("should register UNPLACED student to REGISTERED", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "22BCE001" }],
      students_by_normalized_id: {
        "22bce001": {
          student_id: "22BCE001",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]).toMatchObject({
      row_number: 1,
      student_id: "22BCE001",
      student_status_before: "UNPLACED",
      student_status_after: "REGISTERED",
      will_upsert_application: true,
      add_company_to_student: true
    });
    expect(result.matched[0]?.application_after.status).toBe("REGISTERED");
    expect(result.matched[0]?.application_after.current_round).toBe(1);
  });

  it("should promote SHORTLISTED student to REGISTERED (status remains higher)", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]?.student_status_after).toBe("SHORTLISTED");
  });

  it("should maintain current_round when registering existing application", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 3
        }
      }
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]?.application_after.current_round).toBe(3);
  });

  it("should handle case-insensitive student ID normalization", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "  22bce001  " }],
      students_by_normalized_id: {
        "22bce001": {
          student_id: "22BCE001",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]?.student_id).toBe("22BCE001");
  });
});

// ============================================================================
// TEST SUITE: SHORTLIST flow
// ============================================================================
describe("computeStatusChanges - SHORTLIST", () => {
  it("should reject shortlist when application not found", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]).toMatchObject({
      row_number: 1,
      reason: "APPLICATION_NOT_FOUND"
    });
  });

  it("should reject shortlist when application is REJECTED", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REJECTED",
          current_round: 1
        }
      }
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("APPLICATION_REJECTED");
  });

  it("should promote to SHORTLISTED and set ROUND_X_CLEARED for round 1", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 1
        }
      }
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]).toMatchObject({
      student_status_before: "REGISTERED",
      student_status_after: "SHORTLISTED",
      will_upsert_application: true,
      add_company_to_student: false
    });
    expect(result.matched[0]?.application_after.status).toBe("ROUND_1_CLEARED");
    expect(result.matched[0]?.application_after.current_round).toBe(2);
  });

  it("should promote to SHORTLISTED and set ROUND_X_CLEARED for round 2", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "ROUND_1_CLEARED",
          current_round: 2
        }
      }
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]?.application_after.status).toBe("ROUND_2_CLEARED");
    expect(result.matched[0]?.application_after.current_round).toBe(3);
  });

  it("should handle shortlist without current_round defaults to 1", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 0
        }
      }
    });

    expect(result.matched[0]?.application_after.status).toBe("ROUND_1_CLEARED");
    expect(result.matched[0]?.application_after.current_round).toBe(2);
  });

  it("should block PLACED students from shortlist", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "PLACED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 1
        }
      }
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("PLACED_TERMINAL");
  });
});

// ============================================================================
// TEST SUITE: SELECTION flow
// ============================================================================
describe("computeStatusChanges - SELECTION", () => {
  it("should reject selection when application not found", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("APPLICATION_NOT_FOUND");
  });

  it("should reject selection when application is already SELECTED", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SELECTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "SELECTED",
          current_round: 2
        }
      }
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("APPLICATION_ALREADY_SELECTED");
  });

  it("should reject selection when application is REJECTED", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REJECTED",
          current_round: 1
        }
      }
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("APPLICATION_REJECTED");
  });

  it("should promote to SELECTED from ROUND_N_CLEARED", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "ROUND_2_CLEARED",
          current_round: 3
        }
      }
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]).toMatchObject({
      student_status_before: "SHORTLISTED",
      student_status_after: "SELECTED",
      will_upsert_application: true,
      add_company_to_student: false
    });
    expect(result.matched[0]?.application_after.status).toBe("SELECTED");
    expect(result.matched[0]?.application_after.current_round).toBe(3);
  });

  it("should maintain round number during selection", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "ROUND_1_CLEARED",
          current_round: 2
        }
      }
    });

    expect(result.matched[0]?.application_after.current_round).toBe(2);
  });

  it("should default to round 1 if current_round is 0", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "ROUND_1_CLEARED",
          current_round: 0
        }
      }
    });

    expect(result.matched[0]?.application_after.current_round).toBe(1);
  });

  it("should block PLACED students from selection", () => {
    const result = computeStatusChanges({
      upload_type: "SELECTION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "PLACED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "ROUND_1_CLEARED",
          current_round: 2
        }
      }
    });

    expect(result.counts.will_reject).toBe(1);
    expect(result.will_reject[0]?.reason).toBe("PLACED_TERMINAL");
  });
});

// ============================================================================
// TEST SUITE: Batch processing and complex scenarios
// ============================================================================
describe("computeStatusChanges - Batch processing", () => {
  it("should process mixed valid and invalid rows", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [
        { row_number: 1, student_id_raw: "S1" },
        { row_number: 2, student_id_raw: "" },
        { row_number: 3, student_id_raw: "S2" },
        { row_number: 4, student_id_raw: "UNKNOWN" }
      ],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        },
        s2: {
          student_id: "S2",
          placement_status: "PLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.total_rows).toBe(4);
    expect(result.counts.matched).toBe(1);
    expect(result.counts.unresolved).toBe(2);
    expect(result.counts.will_reject).toBe(1);
  });

  it("should count correctly with multiple students", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [
        { row_number: 1, student_id_raw: "S1" },
        { row_number: 2, student_id_raw: "S2" },
        { row_number: 3, student_id_raw: "S3" }
      ],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        },
        s2: {
          student_id: "S2",
          placement_status: "UNPLACED",
          companies_applied: []
        },
        s3: {
          student_id: "S3",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.matched).toBe(3);
    expect(result.matched).toHaveLength(3);
  });

  it("should preserve row_number in results", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [
        { row_number: 10, student_id_raw: "S1" },
        { row_number: 20, student_id_raw: "S2" }
      ],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        },
        s2: {
          student_id: "S2",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.matched[0]?.row_number).toBe(10);
    expect(result.matched[1]?.row_number).toBe(20);
  });

  it("should handle empty input", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [],
      students_by_normalized_id: {},
      applications_by_student_id: {}
    });

    expect(result.counts.total_rows).toBe(0);
    expect(result.counts.matched).toBe(0);
    expect(result.counts.unresolved).toBe(0);
    expect(result.counts.will_reject).toBe(0);
    expect(result.matched).toHaveLength(0);
  });
});

// ============================================================================
// TEST SUITE: Status promotion edge cases
// ============================================================================
describe("computeStatusChanges - Status rank promotion", () => {
  it("should not demote status (SELECTED > REGISTERED)", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SELECTED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.matched[0]?.student_status_after).toBe("SELECTED");
  });

  it("should not demote from PLACED", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "PLACED",
          companies_applied: ["c0"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.will_reject).toHaveLength(1);
  });

  it("should promote from UNPLACED to SELECTED through registration", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.matched[0]?.student_status_after).toBe("REGISTERED");
  });

  it("should track status transitions through multiple statuses", () => {
    // First registration
    let result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result.matched[0]?.student_status_after).toBe("REGISTERED");

    // Then shortlist
    result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c1"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 1
        }
      }
    });

    expect(result.matched[0]?.student_status_after).toBe("SHORTLISTED");
  });
});

// ============================================================================
// TEST SUITE: Cross-company scenarios
// ============================================================================
describe("computeStatusChanges - Cross-company scenarios", () => {
  it("should handle registration with multiple companies applied", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "REGISTERED",
          companies_applied: ["c0", "c1"]
        }
      },
      applications_by_student_id: {}
    });

    expect(result.counts.matched).toBe(1);
    expect(result.matched[0]?.add_company_to_student).toBe(true);
  });

  it("should handle shortlist when student applied to other companies", () => {
    const result = computeStatusChanges({
      upload_type: "SHORTLIST",
      company_id: "c2",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "SHORTLISTED",
          companies_applied: ["c0", "c1", "c2"]
        }
      },
      applications_by_student_id: {
        S1: {
          status: "REGISTERED",
          current_round: 1
        }
      }
    });

    expect(result.counts.matched).toBe(1);
  });
});

// ============================================================================
// TEST SUITE: Output structure validation
// ============================================================================
describe("computeStatusChanges - Output structure", () => {
  it("should return valid StatusEngineResult structure", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    expect(result).toHaveProperty("matched");
    expect(result).toHaveProperty("unresolved");
    expect(result).toHaveProperty("will_reject");
    expect(result).toHaveProperty("counts");
    expect(result.counts).toHaveProperty("total_rows");
    expect(result.counts).toHaveProperty("matched");
    expect(result.counts).toHaveProperty("unresolved");
    expect(result.counts).toHaveProperty("will_reject");
  });

  it("should structure matched changes correctly", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "UNPLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    const change = result.matched[0]!;
    expect(change).toHaveProperty("row_number");
    expect(change).toHaveProperty("student_id");
    expect(change).toHaveProperty("student_status_before");
    expect(change).toHaveProperty("student_status_after");
    expect(change).toHaveProperty("application_before");
    expect(change).toHaveProperty("application_after");
    expect(change).toHaveProperty("will_upsert_application");
    expect(change).toHaveProperty("add_company_to_student");
  });

  it("should structure unresolved rows correctly", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "   " }],
      students_by_normalized_id: {},
      applications_by_student_id: {}
    });

    const unresolved = result.unresolved[0]!;
    expect(unresolved).toHaveProperty("row_number");
    expect(unresolved).toHaveProperty("student_id_raw");
    expect(unresolved).toHaveProperty("reason");
    expect(["INVALID_STUDENT_ID", "STUDENT_NOT_FOUND"]).toContain(unresolved.reason);
  });

  it("should structure rejected rows correctly", () => {
    const result = computeStatusChanges({
      upload_type: "REGISTRATION",
      company_id: "c1",
      rows: [{ row_number: 1, student_id_raw: "S1" }],
      students_by_normalized_id: {
        s1: {
          student_id: "S1",
          placement_status: "PLACED",
          companies_applied: []
        }
      },
      applications_by_student_id: {}
    });

    const rejected = result.will_reject[0]!;
    expect(rejected).toHaveProperty("row_number");
    expect(rejected).toHaveProperty("student_id_raw");
    expect(rejected).toHaveProperty("reason");
    expect([
      "PLACED_TERMINAL",
      "APPLICATION_NOT_FOUND",
      "APPLICATION_REJECTED",
      "APPLICATION_ALREADY_SELECTED"
    ]).toContain(rejected.reason);
  });
});
