import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";

async function ready(page: Page) {
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  await expect(page.getByTestId("scene-hydration-input-guard")).toHaveCount(0);
  await expect(page.locator(".busy-overlay")).toHaveCount(0);
}

async function settings(page: Page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function draw(page: Page, tool: "rectangle" | "ellipse", fraction: number) {
  await page.getByTestId("toolbar-" + tool).check({ force: true });
  const bounds = await page.locator(".editor-host").boundingBox();
  if (!bounds) throw new Error("No board bounds");
  const x = bounds.x + bounds.width * fraction;
  const y = bounds.y + bounds.height * 0.48;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 75, y + 60, { steps: 6 });
  await page.mouse.up();
  return { x, y };
}

async function editable(page: Page, selection = false) {
  await page.getByRole("button", { name: "More export options", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "More exports", exact: true });
  const action = dialog.getByRole("button", { name: selection ? /^Excalidraw selection/ : /^Excalidraw file/ });
  await expect(action).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), action.click()]);
  const name = download.suggestedFilename();
  expect(name).toMatch(selection ? /-selection\.excalidraw$/ : /\.excalidraw$/);
  const buffer = await readFile(await download.path());
  const drawing = JSON.parse(buffer.toString("utf8"));
  expect(drawing.type).toBe("excalidraw");
  expect(drawing.version).toBe(2);
  await ready(page);
  return { drawing, name, buffer, mimeType: "application/vnd.excalidraw+json" };
}

async function backup(page: Page) {
  const [file] = await Promise.all([
    page.waitForEvent("download", { timeout: 20_000 }),
    page.getByRole("button", { name: "Save", exact: true }).click(),
  ]);
  const archive = unzipSync(await readFile(await file.path()));
  const project = JSON.parse(strFromU8(archive["project.json"]));
  const scene = project.scenes[project.activeSceneId];
  return { project, scene, archive };
}

async function setDiagram(page: Page, update = false) {
  await page.getByRole("button", { name: "Insert", exact: true }).click();
  await page.getByRole("menuitem", { name: "Diagram", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: update ? "Edit Mermaid diagram" : "Insert Mermaid diagram" });
  await dialog.getByLabel("Mermaid source").fill(update
    ? "flowchart LR\n A[Expand] --> B[Factor]"
    : "flowchart LR\n A[Combine] --> B[Divide] --> C[Check]");
  await dialog.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.getByRole("img", { name: "Preview of the Mermaid diagram" })).toBeVisible();
  await dialog.getByRole("button", { name: update ? "Update diagram" : "Insert diagram", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await ready(page);
}

async function setEquation(page: Page, update = false) {
  await page.getByRole("button", { name: "Insert", exact: true }).click();
  await page.getByRole("menuitem", { name: "Equation", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: update ? "Edit equation" : "Insert equation" });
  await dialog.getByLabel("LaTeX", { exact: true }).fill(update ? "x^2 + 2" : "x^2 + 1");
  await dialog.getByRole("button", { name: update ? "Update equation" : "Insert equation", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

async function selectAll(page: Page) {
  await page.keyboard.press("Escape");
  await page.locator(".editor-host .excalidraw").click({ position: { x: 370, y: 200 } });
  await page.keyboard.press("ControlOrMeta+a");
}

test("a newly inserted equation exports without the previously selected diagram", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await setDiagram(page);
  await selectAll(page);
  const before = await editable(page, true);
  expect(before.drawing.elements).toHaveLength(8);
  await setEquation(page);
  const { drawing } = await editable(page, true);
  expect(drawing.elements.map((element: { type: string }) => element.type)).toEqual(["image"]);
  expect(Object.keys(drawing.files)).toEqual([drawing.elements[0].fileId]);
  expect((await editable(page)).drawing.elements).toHaveLength(9);
});

test("editing a grouped equation preserves the selected group", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await draw(page, "ellipse", 0.15);
  await setEquation(page);
  await selectAll(page);
  await page.keyboard.press("ControlOrMeta+g");
  const before = (await editable(page, true)).drawing;
  expect(before.elements).toHaveLength(2);
  const [group] = before.elements[0].groupIds;
  expect(group).toBeTruthy();
  expect(before.elements[1].groupIds).toEqual([group]);
  await setEquation(page, true);
  const { drawing } = await editable(page, true);
  expect(drawing.elements.map((element: { id: string }) => element.id))
    .toEqual(before.elements.map((element: { id: string }) => element.id));
  expect(drawing.elements[1].fileId).not.toBe(before.elements[1].fileId);
  expect(Object.keys(drawing.files)).toEqual([drawing.elements[1].fileId]);
});

test("immediate selection export keeps every node and connector after diagram insert and update", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await draw(page, "ellipse", 0.15);
  await setDiagram(page);
  const { drawing } = await editable(page, true);
  const elements = drawing.elements as Array<{ type: string; text?: string; customData?: unknown }>;
  expect(elements.filter((element) => element.type === "text").map((element) => element.text).sort())
    .toEqual(["Check", "Combine", "Divide"]);
  expect(elements.filter((element) => element.type === "arrow")).toHaveLength(2);
  expect(elements.filter((element) => element.type === "rectangle")).toHaveLength(3);
  expect(elements).toHaveLength(8);
  expect(elements.every((element) => !element.customData)).toBe(true);
  await setDiagram(page, true);
  const updated = (await editable(page, true)).drawing.elements as typeof elements;
  expect(updated.filter((element) => element.type === "text").map((element) => element.text).sort())
    .toEqual(["Expand", "Factor"]);
  expect(updated.filter((element) => element.type === "arrow")).toHaveLength(1);
  expect(updated.filter((element) => element.type === "rectangle")).toHaveLength(2);
  expect(updated).toHaveLength(5);
  expect((await editable(page)).drawing.elements).toHaveLength(6);
});

test("exports only selected objects or a whole editable board and opens it again", async ({ page, browser }) => {
  await page.goto("/");
  await ready(page);
  await draw(page, "rectangle", 0.34);
  await draw(page, "ellipse", 0.61);
  const selected = await editable(page, true);
  expect(selected.drawing.elements).toMatchObject([{ type: "ellipse" }]);

  const background = (await settings(page)).getByRole("combobox", { name: "Board background" });
  await expect(background).toHaveValue("#ffffff");
  await background.focus();
  await background.selectOption({ label: "Yellow" });
  await expect(background).toHaveValue("#fffce8");
  await expect(background).toBeFocused();
  await page.keyboard.press("Escape");
  const file = await editable(page);
  expect(file.drawing.appState.viewBackgroundColor).toBe("#fffce8");
  expect(file.drawing.elements).toMatchObject([{ type: "rectangle" }, { type: "ellipse" }]);
  expect(file.drawing.elements[1].id).toBe(selected.drawing.elements[0].id);

  const other = await browser.newPage();
  try {
    await other.goto(page.url());
    await ready(other);
    const { name, buffer, mimeType } = file;
    await other.getByLabel("Open project file").setInputFiles({ name, buffer, mimeType });
    await expect(other.getByRole("textbox", { name: "Project title" })).toHaveValue("Imported drawing");
    await ready(other);
    const reopened = await backup(other);
    expect(reopened.scene.appState.viewBackgroundColor).toBe("#fffce8");
    expect(reopened.scene.elements).toMatchObject(file.drawing.elements.map(
      ({ id, type, x, y }: { id: string; type: string; x: number; y: number }) => ({ id, type, x, y }),
    ));
    await other.getByRole("button", { name: "Slides", exact: true }).click();
    await expect((await settings(other)).getByLabel("Board background")).toHaveValue("#fffce8");
    await other.keyboard.press("Escape");
    await other.reload();
    await ready(other);
    await expect((await settings(other)).getByLabel("Board background")).toHaveValue("#fffce8");
  } finally {
    await other.close();
  }
});

test("background is undoable and does not leak to another class", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  await (await settings(page)).getByRole("button", { name: "B1", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Project title" })).toHaveValue("B1");
  await ready(page);
  await (await settings(page)).getByLabel("Board background").selectOption({ label: "Blue" });
  await page.keyboard.press("Escape");
  expect((await backup(page)).scene.appState.viewBackgroundColor).toBe("#f5faff");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect((await settings(page)).getByLabel("Board background")).toHaveValue("#ffffff");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  const menu = await settings(page);
  await expect(menu.getByLabel("Board background")).toHaveValue("#f5faff");
  await menu.getByRole("button", { name: "B2", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Project title" })).toHaveValue("B2");
  await ready(page);
  await expect((await settings(page)).getByLabel("Board background")).toHaveValue("#ffffff");
});

test("native PDF export keeps only the current locked image and its off-page annotations", async ({ page }) => {
  await page.goto("/");
  await ready(page);
  const pdf = await PDFDocument.create();
  pdf.addPage([150, 460]);
  pdf.addPage([250, 300]);
  const buffer = Buffer.from(await pdf.save());
  await page.getByLabel("Open project file").setInputFiles({
    name: "two-pages.pdf", mimeType: "application/pdf", buffer,
  });
  await expect(page.locator("#pdf-page-rail .pdf-page-item")).toHaveCount(2);
  await ready(page);
  await expect((await settings(page)).getByLabel("Board background")).toHaveCount(0);
  await page.keyboard.press("Escape");
  // The PDF rectangle tool stays armed after drawing. Select the annotation
  // explicitly, as a teacher would before exporting just their work.
  const { x, y } = await draw(page, "rectangle", 0.82);
  await page.getByTestId("toolbar-selection").check({ force: true });
  await page.mouse.click(x, y + 30);
  const annotation = await editable(page, true);
  expect(annotation.drawing.elements).toMatchObject([{ type: "rectangle" }]);
  expect(annotation.drawing.files).toEqual({});
  const { drawing, name } = await editable(page);
  expect(name).toMatch(/-page\.excalidraw$/);
  expect(drawing.elements).toMatchObject([{ type: "image", locked: true }, { type: "rectangle" }]);
  const [background, shape] = drawing.elements;
  expect(shape.x).toBeGreaterThan(background.x + background.width);
  expect(background).not.toHaveProperty("customData");
  expect(Object.keys(drawing.files)).toEqual([background.fileId]);
  const { project, scene, archive } = await backup(page);
  expect(project.pdfPageOrder).toHaveLength(2);
  expect(Object.values(archive).some((bytes) => buffer.equals(bytes))).toBe(true);
  expect(drawing.files[background.fileId].dataURL).toBe(scene.files[background.fileId].dataURL);
});

test("Settings only fetches a requested ZIP and lets the user retry an unavailable download", async ({ page }) => {
  let requests = 0;
  await page.route("**/assets/patterdraw-chrome.zip", async (route) => {
    requests++;
    if (requests === 1) return route.fulfill({ status: 200, contentType: "text/html", body: "<p>Missing file</p>" });
    return route.abort("internetdisconnected");
  });
  await page.goto("/");
  await ready(page);
  const dialog = await settings(page);
  const button = dialog.getByRole("button", { name: "Download extension", exact: true });
  await expect(button).toBeVisible();
  expect(requests).toBe(0);
  await button.click();
  await expect(dialog.getByRole("alert")).toContainText("Extension unavailable");
  await expect(button).toBeEnabled();
  await button.click();
  await expect.poll(() => requests).toBe(2);
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(button).toBeEnabled();
});

test("Settings downloads the ZIP when Chrome cannot spool a response directly to a Blob", async ({ page }) => {
  const archive = Buffer.from(zipSync({ "manifest.json": Buffer.from('{"manifest_version":3}') }));
  let requests = 0;
  await page.route("**/assets/patterdraw-chrome.zip", async (route) => {
    requests++;
    await route.fulfill({ status: 200, contentType: "application/zip", body: archive });
  });
  // A persistent Chrome profile can receive a valid 200 response and still
  // reject Response.blob(). Keep all other response readers functional.
  await page.addInitScript(() => {
    const original = Response.prototype.blob;
    Response.prototype.blob = function () {
      if (this.url.endsWith("/assets/patterdraw-chrome.zip")) {
        return Promise.reject(new TypeError("Failed to fetch"));
      }
      return original.call(this);
    };
  });
  await page.goto("/");
  await ready(page);
  const dialog = await settings(page);
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 15_000 }),
    dialog.getByRole("button", { name: "Download extension", exact: true }).click(),
  ]);
  expect(requests).toBe(1);
  expect(download.suggestedFilename()).toBe("PatterDraw-Chrome.zip");
  expect(await readFile(await download.path())).toEqual(archive);
  await expect(dialog.getByText("Load unpacked", { exact: true })).toBeVisible();
});
