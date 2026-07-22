import { expect, test } from "@playwright/test";

const sampleRoute = "/runs/sample-checkout-conflict";

test.describe("Converge dashboard", () => {
  test("landing page explains the product and links to the sample", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Both branches are green. The merge is still wrong." })).toBeVisible();
    await expect(page.getByText("Converge uses agent intent to generate executable integration tests")).toBeVisible();
    await expect(page.getByText("Git merges code. Converge merges intent.")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
    await expect(page.getByRole("link", { name: /checkout conflict/i }).first()).toHaveAttribute("href", sampleRoute);
  });

  test("sample report presents provenance and summary evidence", async ({ page }) => {
    await page.goto(sampleRoute);
    await expect(page.getByText("Read-only sample").first()).toBeVisible();
    await expect(page.getByText("Verified semantic conflict").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "checkout-conflict" })).toBeVisible();
    await expect(page.getByText("agent/coupons").first()).toBeVisible();
    await expect(page.getByText("agent/tax-refactor").first()).toBeVisible();
    await expect(page.getByText("fixture · deterministic-fixture-v1")).toBeVisible();

    const summary = page.getByRole("region", { name: "Analysis summary" });
    await expect(summary.getByText("Git merge")).toBeVisible();
    await expect(summary.getByText("Branch A tests")).toBeVisible();
    await expect(summary.getByText("Branch B tests")).toBeVisible();
    await expect(summary.getByText("Merged tests")).toBeVisible();
    await expect(summary.getByText("Generated test")).toBeVisible();
    await expect(summary.getByText("Repair")).toBeVisible();
  });

  test("report traces both intents through their shared contract", async ({ page }) => {
    await page.goto(sampleRoute);
    await expect(page.getByRole("heading", { name: "Two correct changes in isolation" })).toBeVisible();
    await expect(page.getByText("Percentage discounts are applied before tax.").first()).toBeVisible();
    await expect(page.getByText("Refactoring tax calculation must not change observable checkout totals.").first()).toBeVisible();
    await expect(page.getByText("subtotalCents and taxableSubtotalCents are interchangeable in tested cases.").first()).toBeVisible();
    await expect(page.getByRole("img", { name: /converge at calculateCheckout/ })).toBeVisible();
  });

  test("behavioral matrix makes the verified transition explicit", async ({ page }) => {
    await page.goto(sampleRoute);
    const matrix = page.getByRole("table");
    await expect(matrix).toBeVisible();
    await expect(matrix.getByRole("columnheader", { name: "Branch A" })).toBeVisible();
    await expect(matrix.getByRole("columnheader", { name: "Merged" })).toBeVisible();

    const existing = matrix.getByRole("row", { name: /Existing suite/ });
    await expect(existing.getByText("Passed")).toHaveCount(5);

    const generated = matrix.getByRole("row", { name: /Coupon-before-tax/ });
    await expect(generated.getByText("Expected fail")).toHaveCount(2);
    await expect(generated.getByText("Assertion failed")).toBeVisible();
    await expect(generated.getByText("Expected 8400, got 8500")).toBeVisible();
  });

  test("counterexample and regression source show exact behavior", async ({ page }) => {
    await page.goto(sampleRoute);
    const counterexample = page.getByRole("heading", { name: "One dollar exposes the broken promise." }).locator("..");
    await expect(counterexample.getByText("$100.00")).toBeVisible();
    await expect(counterexample.getByText("SAVE20")).toBeVisible();
    await expect(counterexample.getByText("5%")).toBeVisible();
    await expect(page.getByText("$84.00")).toBeVisible();
    await expect(page.getByText("$85.00")).toBeVisible();
    await expect(page.getByText("$1.00")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Generated regression test" })).toBeVisible();
    await expect(page.getByText("assert.equal(result.totalCents, 8_400);")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy" }).first()).toBeVisible();
  });

  test("repair evidence includes verified tests and a downloadable diff", async ({ page }) => {
    await page.goto(sampleRoute);
    await expect(page.getByRole("heading", { name: "Repair verification" })).toBeVisible();
    await expect(page.getByText("Tax now uses the discounted taxable subtotal")).toBeVisible();
    await expect(page.getByText("context.taxableSubtotalCents")).toBeVisible();
    await expect(page.getByRole("link", { name: /Download patch/ })).toHaveAttribute("href", `/api/runs/sample-checkout-conflict/patch`);
    const patchResponse = await page.request.get("/api/runs/sample-checkout-conflict/patch");
    expect(patchResponse.status()).toBe(200);
    expect(await patchResponse.text()).toContain("context.taxableSubtotalCents");
  });

  test("read-only mode disables execution controls", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Read-only sample").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Run the checkout conflict demo" })).toBeDisabled();
    await expect(page.getByText("this hosted dashboard cannot inspect repositories on your computer")).toBeVisible();
    const response = await page.request.post("/api/demo");
    expect(response.status()).toBe(403);
  });

  test("invalid run identifiers do not disclose local paths", async ({ page }) => {
    await page.goto("/runs/%2e%2e%2f%2e%2e%2fetc%2fpasswd");
    await expect(page.getByRole("heading", { name: "Run not found." })).toBeVisible();
    await expect(page.locator("body")).not.toContainText("/Users/");
    const patchResponse = await page.request.get("/api/runs/%2e%2e%2fetc%2fpasswd/patch");
    expect(patchResponse.status()).toBe(404);
  });

  test("report remains usable at mobile width", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(sampleRoute);
    await expect(page.getByRole("heading", { name: "checkout-conflict" })).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await expect(page.getByRole("heading", { name: "One dollar exposes the broken promise." })).toBeVisible();
  });
});
