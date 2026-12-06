import { test, expect } from "@playwright/test";

async function fresh(page) {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.addInitScript(() => localStorage.setItem("easyflowy.lang", localStorage.getItem("easyflowy.lang") || "en"));
  await page.reload();
}

async function createDiagram(page, name, type = "Process flow") {
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: new RegExp(`^${type}`) }).click();
  await dialog.getByRole("button", { name: "Create diagram" }).click();
  await expect(dialog).toBeHidden();
}

test("a first visit opens the new-diagram dialog and creates a process flow", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Order intake");
  await expect(page.locator(".ef-pal-title")).toHaveText("Process flow shapes");
  await expect(page.locator(".ef-empty")).toBeVisible();
  await expect(page.getByLabel("Open diagram")).toHaveValue(/.+/);
});

test("shapes, text and a connection are kept after a reload", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Order intake");
  await page.locator(".ef-pal-item", { hasText: "Start / end" }).click();
  await page.locator(".ef-inspector input").first().fill("Order arrives");
  await page.locator(".ef-pal-item", { hasText: "Process step" }).click();
  await page.locator(".ef-inspector input").first().fill("Check stock");
  const step = page.locator(".ef-node", { hasText: "Check stock" });
  await step.dragTo(page.locator(".ef-viewport"), { targetPosition: { x: 420, y: 360 } });
  await page.getByRole("button", { name: "Connect to…" }).click();
  await page.locator(".ef-node", { hasText: "Order arrives" }).click();
  await page.locator(".ef-inspector input").first().fill("next");
  await expect(page.locator(".ef-lbl")).toHaveText("next");
  await expect(page.getByRole("status")).toHaveText("Saved in this browser");
  await page.reload();
  await expect(page.locator(".ef-node")).toHaveCount(2);
  await expect(page.locator(".ef-node", { hasText: "Order arrives" })).toBeVisible();
  await expect(page.locator(".ef-edge-layer g")).toHaveCount(1);
  await expect(page.locator(".ef-lbl")).toHaveText("next");
});

test("undo, redo and delete work from the keyboard", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Keys");
  await page.locator(".ef-pal-item", { hasText: "Process step" }).click();
  await expect(page.locator(".ef-node")).toHaveCount(1);
  await page.locator(".ef-node").click();
  await page.keyboard.press("Delete");
  await expect(page.locator(".ef-node")).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".ef-node")).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".ef-node")).toHaveCount(0);
});

test("the interface switches between English and Spanish", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Idioma");
  await page.getByRole("button", { name: "Switch to Spanish" }).click();
  await expect(page.locator(".ef-pal-title")).toHaveText("Formas: Flujo de proceso");
  await expect(page.locator(".ef-pal-item", { hasText: "Paso del proceso" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Exportar" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".ef-pal-title")).toHaveText("Formas: Flujo de proceso");
});

test("an exported diagram imports back", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Round trip", "Sales flow");
  await page.locator(".ef-pal-item", { hasText: "Lead source" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await (await download).path();
  await page.locator('input[type="file"]').setInputFiles(file);
  await expect(page.getByRole("status")).toHaveText("Imported “Round trip”.");
  await expect(page.getByLabel("Open diagram").locator("option")).toHaveCount(2);
  await expect(page.locator(".ef-node", { hasText: "Lead source" })).toHaveCount(1);
});

test("keys the editor acts on do not reach the page around it", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Embedded");
  await page.evaluate(() => {
    window.escapes = 0;
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") window.escapes += 1;
    });
  });
  await page.locator(".ef-pal-item", { hasText: "Process step" }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ef-inspector input").first()).not.toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ef-node.ef-sel")).toHaveCount(0);
  expect(await page.evaluate(() => window.escapes)).toBe(0);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.escapes)).toBe(1);
});

test("shapes clicked in the panel do not land on top of each other", async ({ page }) => {
  await fresh(page);
  await createDiagram(page, "Spread");
  for (const name of ["Start / end", "Process step", "Decision"]) await page.locator(".ef-pal-item", { hasText: name }).click();
  const boxes = await page.locator(".ef-node").evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
  expect(boxes).toHaveLength(3);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      expect(overlap).toBe(false);
    }
});
