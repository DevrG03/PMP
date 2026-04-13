import { test, expect } from "@playwright/test";

test.describe("Shortlist Upload Smoke", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("rejects unauthenticated preview requests", async ({ request }) => {
    const response = await request.post("/api/uploads/preview", {
      data: {
        season_id: "season-test",
        company_id: "company-test",
        round_id: "round-1",
        upload_type: "SHORTLIST",
        file_name: "shortlist.csv",
        csv_text: "student_id\n22BCE001"
      }
    });

    expect([401, 403]).toContain(response.status());
    const body = await response.json();
    expect(body.success).toBe(false);
  });

  test("renders login page with required controls", async ({ page }) => {
    await page.goto("/login");

    await expect(page.getByRole("heading", { name: "Login" })).toBeVisible();
    await expect(page.locator("#email")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("redirects unauthenticated company page access to login with next param", async ({ page }) => {
    await page.goto("/companies/company-test");

    await expect(page).toHaveURL(/\/login\?next=/);
    const currentUrl = new URL(page.url());
    expect(currentUrl.searchParams.get("next")).toBeTruthy();
  });
});

test.describe("Shortlist Upload Authenticated Access", () => {
  test.use({ storageState: "playwright/.auth/user.json" });

  test("allows authenticated company page access and shows upload section or not-found state", async ({ page }) => {
    await page.goto("/companies/company-test");

    await expect(page).not.toHaveURL(/\/login(\?|$)/);

    const uploadSection = page.locator('[data-testid="company-upload-section"]');
    const companyNotFoundState = page.getByText("Company not found", { exact: true });

    await expect(uploadSection.or(companyNotFoundState)).toBeVisible();
  });
});
