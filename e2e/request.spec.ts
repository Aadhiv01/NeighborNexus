import { expect, test, type APIRequestContext } from "@playwright/test";
import { MEMBER, PROVIDER, chooseDayWithSlots, toastRegion, pick } from "./helpers";

const API = "http://localhost:4100/api";

/** Switches "Ask me first" on or off for Maya Chen, the way her profile switch does. */
async function setApproval(request: APIRequestContext, on: boolean) {
  const login = await request.post(`${API}/auth`, { data: { email: "maya@example.com", password: "password123" } });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  const me = await (await request.get(`${API}/serviceprovider/profile`, { headers })).json();
  await request.put(`${API}/serviceprovider/profile/${me.userId}`, { headers, data: { requiresApproval: on } });
}

test.describe.serial("a provider who approves bookings", () => {
  test.beforeAll(async ({ request }) => setApproval(request, true));
  test.afterAll(async ({ request }) => setApproval(request, false));

  test("a member sends a request, sees it pending, and can withdraw it", async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: MEMBER });
    const page = await ctx.newPage();

    await page.goto("/services");
    await page.locator("a", { hasText: "Maya Chen" }).click();
    await chooseDayWithSlots(page, "book", 3, 2);
    await pick(page.locator('input[name="book-slot"]').first());
    // The button says Request, not Confirm, so nobody thinks it is already booked.
    await expect(page.getByRole("button", { name: /^Confirm/ })).toHaveCount(0);
    await page.getByRole("button", { name: /^Request/ }).click();
    await expect(page.getByText("Request sent", { exact: true })).toBeVisible();
    await expect(page.getByText(/approves each booking/)).toBeVisible();

    await page.goto("/bookings");
    const row = page.getByRole("listitem").filter({ hasText: "Emergency leak repair" }).first();
    await expect(row.getByText("Pending", { exact: true })).toBeVisible();
    await expect(row.getByText(/Waiting for .* to answer/)).toBeVisible();
    await expect(row.getByRole("button", { name: /Reschedule/ })).toHaveCount(0);

    await row.getByRole("button", { name: "Withdraw" }).click();
    await page.getByRole("button", { name: "Withdraw request" }).click();
    await expect(toastRegion(page)).toContainText("Request withdrawn");
    // It leaves the Upcoming list and shows under Past as canceled.
    await expect(page.getByText("Pending", { exact: true })).toHaveCount(0);
    await pick(page.getByRole("radio", { name: "Past" }));
    await expect(page.getByRole("listitem").filter({ hasText: "Emergency leak repair" }).first().getByText("Canceled", { exact: true })).toBeVisible();
    await ctx.close();
  });

  test("the provider accepts a request and the member is told and sees it booked", async ({ browser }) => {
    const memberCtx = await browser.newContext({ storageState: MEMBER });
    const providerCtx = await browser.newContext({ storageState: PROVIDER });
    const member = await memberCtx.newPage();
    const provider = await providerCtx.newPage();

    await member.goto("/services");
    await member.locator("a", { hasText: "Maya Chen" }).click();
    await chooseDayWithSlots(member, "book", 3, 2);
    await pick(member.locator('input[name="book-slot"]').first());
    await member.getByRole("button", { name: /^Request/ }).click();
    await expect(member.getByText("Request sent", { exact: true })).toBeVisible();

    await provider.goto("/dashboard/serviceprovider/bookings");
    await provider.getByRole("button", { name: /Accept request from/ }).first().click();
    await expect(toastRegion(provider)).toContainText("Request accepted");
    await expect(provider.getByRole("button", { name: /Accept request from/ })).toHaveCount(0);

    await member.goto("/bookings");
    const row = member.getByRole("listitem").filter({ hasText: "Emergency leak repair" }).first();
    await expect(row.getByText("Upcoming", { exact: true })).toBeVisible();
    await expect(row.getByText(/You can reschedule until/)).toBeVisible();
    await member.goto("/notifications");
    await expect(member.getByText("Request accepted")).toBeVisible();

    // Tidy up: the member cancels, which also frees the time for the next test.
    await member.goto("/bookings");
    await row.getByRole("button", { name: "Cancel", exact: true }).click();
    await member.getByRole("button", { name: "Cancel booking" }).click();
    await expect(toastRegion(member)).toContainText("Booking canceled");
    await memberCtx.close();
    await providerCtx.close();
  });

  test("the provider declines a request and the member is told", async ({ browser }) => {
    const memberCtx = await browser.newContext({ storageState: MEMBER });
    const providerCtx = await browser.newContext({ storageState: PROVIDER });
    const member = await memberCtx.newPage();
    const provider = await providerCtx.newPage();

    await member.goto("/services");
    await member.locator("a", { hasText: "Maya Chen" }).click();
    await chooseDayWithSlots(member, "book", 3, 2);
    await pick(member.locator('input[name="book-slot"]').first());
    await member.getByRole("button", { name: /^Request/ }).click();
    await expect(member.getByText("Request sent", { exact: true })).toBeVisible();

    await provider.goto("/dashboard/serviceprovider/bookings");
    await provider.getByRole("button", { name: /Decline request from/ }).first().click();
    await expect(provider.getByRole("alertdialog")).toContainText("they are told you can’t take it");
    await provider.getByRole("button", { name: "Decline request" }).click();
    await expect(toastRegion(provider)).toContainText("Request declined");

    await member.goto("/notifications");
    await expect(member.getByText("Request declined")).toBeVisible();
    await member.goto("/bookings");
    await expect(member.getByText("Pending", { exact: true })).toHaveCount(0);
    await memberCtx.close();
    await providerCtx.close();
  });
});
