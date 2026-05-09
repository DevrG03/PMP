import { test, expect } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Unresolved Resolution Security Smoke", () => {
  test("rejects unauthenticated unresolved list access", async ({ request }) => {
    const response = await request.get("/api/unresolved-ids?season_id=season-test");

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("rejects unauthenticated unresolved resolution updates", async ({ request }) => {
    const response = await request.patch("/api/unresolved-ids", {
      data: {
        unresolved_id: "unresolved-test",
        status: "IGNORED"
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("rejects unauthenticated unresolved map endpoint access", async ({ request }) => {
    const response = await request.post("/api/unresolved/unresolved-test/map", {
      data: {
        target_student_id: "student-test"
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("rejects unauthenticated unresolved create endpoint access", async ({ request }) => {
    const response = await request.post("/api/unresolved/unresolved-test/create", {
      data: {
        student_id: "student-test",
        data: {
          roll_number: "ROLL-TEST",
          full_name: "Test Student"
        }
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("redirects unauthenticated unresolved page access to login", async ({ page }) => {
    await page.goto("/students/unresolved");

    await expect(page).toHaveURL(/\/login(\?|$)/);
  });
});
