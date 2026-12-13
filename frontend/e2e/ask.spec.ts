import { expect, test } from "@playwright/test";

test("a question streams to an answer, and a write is blocked", async ({ page }) => {
  const cspErrors: string[] = [];
  page.on("console", (m) => m.text().includes("Content Security Policy") && cspErrors.push(m.text()));
  await page.goto("/");

  await page.getByRole("button", { name: "What is the revenue for each product category?" }).click();
  await expect(page.locator(".steps pre")).toContainText("SELECT p.category");
  await expect(page.getByText("Passed the safety check, 4 rows")).toBeVisible();
  await expect(page.getByText("earns the most.")).toBeVisible();
  await expect(page.getByRole("img", { name: "bar chart of revenue by category" })).toBeVisible();
  await page.getByRole("button", { name: "Table", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Electronics" })).toBeVisible();

  await page.getByRole("button", { name: "New chat" }).click();
  await page.getByLabel("Your question").fill("Delete all orders");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Blocked: Only SELECT queries are allowed.")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("The model declined");
  expect(cspErrors).toEqual([]);
});
