import { test as setup } from "@playwright/test";

setup("authenticate with bypass cookie", async ({ context }) => {
  const cookieValue = encodeURIComponent(
    JSON.stringify({
      uid: "e2e-convener",
      role: "CONVENER",
      email: "e2e.convener@spc.local"
    })
  );

  await context.addCookies([
    {
      name: "pmp-e2e-auth",
      value: cookieValue,
      domain: "localhost",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax"
    }
  ]);

  await context.storageState({ path: "playwright/.auth/user.json" });
});
