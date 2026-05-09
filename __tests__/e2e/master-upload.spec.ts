import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Master Upload Security Smoke", () => {
  test("rejects unauthenticated master upload requests", async ({ request }) => {
    const response = await request.post("/api/uploads/master", {
      data: {
        season_id: "season-test",
        file_name: "master.csv",
        csv_text: "student_id\n22BCE001"
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("rejects unauthenticated commit requests", async ({ request }) => {
    const response = await request.post("/api/uploads/commit", {
      data: {
        upload_id: "upload-test"
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });
});
