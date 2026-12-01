import { expect, test, type Locator, type Page } from "@playwright/test";

const desktopToolbar = ".editor-host .shapes-section";
const mobileToolbar = ".editor-host .App-top-bar .App-toolbar-container";
const mobileActions = ".editor-host .App-bottom-bar footer.App-toolbar";

async function openMathTools(page: Page) {
  await page.locator(".App-toolbar__extra-tools-trigger").click();
  await page.getByTestId("toolbar-math-tools").click();
  const dialog = page.getByRole("dialog", { name: "Math tools", exact: true });
  await dialog.getByRole("switch", { name: "Experimental features" }).check();
  return dialog;
}

async function expectClearance(panel: Locator, toolbar: Locator, toolbarAtBottom = false) {
  await expect(toolbar).toBeVisible();
  await expect(panel).toBeVisible();
  await expect.poll(async () => {
    const [panelBounds, toolbarBounds] = await Promise.all([panel.boundingBox(), toolbar.boundingBox()]);
    if (!panelBounds || !toolbarBounds) return -1;
    return toolbarAtBottom
      ? toolbarBounds.y - panelBounds.y - panelBounds.height
      : panelBounds.y - toolbarBounds.y - toolbarBounds.height;
  }).toBeGreaterThanOrEqual(4);
}

test("keeps active math panels clear of the desktop toolbar across layouts and resizing", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 580 });
  await page.goto("./");
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  await expect(page.getByTestId("scene-hydration-input-guard")).toHaveCount(0);
  await openMathTools(page);
  await page.getByTestId("math-tool-compass").click();
  const compass = page.getByRole("dialog", { name: "Compass construction" });
  await expectClearance(compass, page.locator(desktopToolbar));
  const rectangle = page.getByTestId("toolbar-rectangle");
  await page.locator("label").filter({ has: rectangle }).click();
  await expect(rectangle).toBeChecked();
  await expect(compass).toContainText("0 of 2 points selected");
  await page.mouse.click(340, 240);
  await expect(compass).toContainText("1 of 2 points selected");
  await compass.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await settings.getByRole("switch", { name: "Bottom interface", exact: true }).check();
  await settings.press("Escape");

  await rectangle.check({ force: true });
  await page.mouse.move(310, 170);
  await page.mouse.down();
  await page.mouse.move(450, 270, { steps: 6 });
  await page.mouse.up();
  const dialog = await openMathTools(page);
  await dialog.getByTestId("math-tool-graphs-tab").click();
  await dialog.getByTestId("math-tool-transformation-tool").click();
  const transform = page.getByRole("dialog", { name: "Transformation tool" });
  await expect(transform).toContainText("1 supported source object selected");
  await page.setViewportSize({ width: 1000, height: 350 });
  await expectClearance(transform, page.locator(desktopToolbar), true);
  await transform.getByRole("button", { name: "Insert", exact: true }).click();
  await expect(transform).toBeHidden();
});

test("keeps mobile angle options between the drawing and action bars", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 });
  await page.goto("./");
  await expect(page.locator(".excalidraw--mobile")).toBeVisible();
  await expect(page.getByTestId("scene-hydration-input-guard")).toHaveCount(0);
  const dialog = await openMathTools(page);
  await dialog.getByTestId("math-tool-angle-measurer").click();
  const angle = page.getByRole("dialog", { name: "Angle measurement" });
  await expectClearance(angle, page.locator(mobileToolbar));
  await expectClearance(angle, page.locator(mobileActions), true);
  await angle.getByLabel("Decimal places").selectOption("2");
  await angle.getByRole("button", { name: "Cancel" }).click();
  await expect(angle).toBeHidden();
});
