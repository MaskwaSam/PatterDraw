import { chromium, expect, test, type Page } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

async function ready(page: Page) {
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  await expect(page.getByTestId("scene-hydration-input-guard")).toHaveCount(0);
  await expect(page.locator(".busy-overlay")).toHaveCount(0);
}

async function verifyOfflineEditor(folder: string) {
  // Use a throwaway full Chromium profile. The shell build has no extension
  // support. Trigger the toolbar action over CDP, including on a second click.
  const installedChrome = process.env.PATTERDRAW_TEST_CHROME === "1";
  const context = await chromium.launchPersistentContext("", {
    channel: installedChrome ? "chrome" : "chromium",
    ignoreDefaultArgs: ["--disable-extensions"],
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: [
      ...(installedChrome ? [] : ["--disable-extensions-except=" + folder, "--load-extension=" + folder]),
      "--enable-unsafe-extension-debugging",
      "--proxy-server=http://127.0.0.1:9",
      "--proxy-bypass-list=<-loopback>",
    ],
  });
  try {
    const devtools = await context.browser()!.newBrowserCDPSession();
    if (installedChrome) await devtools.send("Extensions.loadUnpacked", { path: folder });
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 20_000 });
    const id = new URL(worker.url()).host;
    // Changing the public key would orphan an existing teacher's local
    // storage. This ID must be identical in every temporary install folder.
    expect(id).toBe("jcfbmajdgeclchekmaflpkfjdmhnnfmf");
    const origin = "chrome-extension://" + id;
    expect(worker.url()).toBe(origin + "/background.js");
    await expect.poll(() => worker.evaluate("chrome.action.onClicked.hasListeners()")).toBe(true);
    const original = context.pages()[0];
    const lesson = "http://127.0.0.1:8298/";
    await original.route(lesson, (route) => route.fulfill({ contentType: "text/html", body: "<p>Lesson</p>" }));
    await original.goto(lesson);
    await context.setOffline(true);
    const errors: string[] = [];
    context.on("request", (request) => {
      if (/^https?:/i.test(request.url())) errors.push("Web request: " + request.url());
    });
    context.on("page", (page) => {
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text().slice(0, 300));
      });
    });
    const { targetInfos } = await devtools.send("Target.getTargets", { filter: [{ type: "tab" }] });
    expect(targetInfos).toHaveLength(1);
    const click = () => devtools.send("Extensions.triggerAction", { id, targetId: targetInfos[0].targetId });
    const opening = context.waitForEvent("page", { timeout: 20_000 });
    // Repeated clicks while tabs.create has returned but the extension
    // document has not committed must not create competing autosave writers.
    for (let i = 0; i < 7; i++) await click();
    const board = await opening;
    await ready(board);
    expect(context.pages()).toHaveLength(2);
    expect(board.url()).toBe(origin + "/index.html");
    await expect(board.locator("#patterdraw-offline-app-shell-status")).toHaveCount(0);
    await board.getByRole("button", { name: "Settings", exact: true }).click();
    const settings = board.getByRole("dialog", { name: "Settings" });
    await expect(settings).toContainText("You’re using the offline extension");
    await expect(settings.getByRole("button", { name: "Download extension" })).toHaveCount(0);
    await original.bringToFront();
    await click();
    // Inspect the extension's own tab ID. Headless document visibility can
    // report every page as visible even when a different tab is active.
    await expect.poll(() => worker.evaluate(
      "Promise.all([chrome.runtime.getContexts({contextTypes:['TAB']}),chrome.tabs.query({active:true})])" +
      ".then(([editors,active]) => editors.length === 1 && active.some(tab => tab.id === editors[0].tabId))",
    )).toBe(true);
    expect(context.pages()).toHaveLength(2);
    await expect(settings).toBeVisible();
    await board.keyboard.press("Escape");
    await expect(settings).toHaveCount(0);

    // First use of local dynamic imports, workers, fonts and the GeoGon frame
    // must succeed under MV3's stricter policy with the network offline.
    await board.getByRole("button", { name: "Insert", exact: true }).click();
    await board.getByRole("menuitem", { name: "Equation", exact: true }).click();
    await board.locator("#latex-source").fill("x^2 + 1");
    const preview = board.locator('.equation-preview img[alt^="Preview of"]');
    await expect.poll(async () => ({
      errors,
      rendered: await preview.evaluateAll((images) => images.some((image) => (image as HTMLImageElement).naturalWidth > 0)),
    })).toEqual({ errors: [], rendered: true });
    await board.getByRole("button", { name: "Insert equation", exact: true }).click();
    await expect(board.getByRole("dialog", { name: "Insert equation", exact: true })).toHaveCount(0);
    const [image] = await Promise.all([
      board.waitForEvent("download", { timeout: 30_000 }),
      board.getByRole("button", { name: "Export all", exact: true }).click(),
    ]);
    expect((await readFile(await image.path())).subarray(1, 4).toString()).toBe("PNG");
    await ready(board);

    await board.getByRole("button", { name: "Insert", exact: true }).click();
    await board.getByRole("menuitem", { name: "Diagram", exact: true }).click();
    const diagram = board.getByRole("dialog", { name: "Insert Mermaid diagram" });
    await diagram.getByLabel("Mermaid source").fill("flowchart LR\nA-->B");
    await diagram.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(diagram.getByRole("img", { name: "Preview of the Mermaid diagram" })).toBeVisible();
    await diagram.getByRole("button", { name: "Close Mermaid editor" }).click();

    await board.locator(".App-toolbar__extra-tools-trigger").click();
    await board.getByTestId("toolbar-math-tools").click();
    await board.getByRole("switch", { name: "Experimental features", exact: true }).check();
    await board.getByTestId("math-tool-geogon").click();
    await expect(board.getByTestId("geogon-insert")).toBeEnabled({ timeout: 60_000 });
    await expect(board.frameLocator("iframe.geogon-frame").getByRole("button", { name: "Add", exact: true })).toBeVisible();
    await board.getByRole("button", { name: "Close 3D GeoGon", exact: true }).click();

    const pdf = await PDFDocument.create();
    pdf.addPage([300, 200]);
    const pdfBytes = Buffer.from(await pdf.save());
    await board.getByLabel("Open project file").setInputFiles({
      name: "worksheet.pdf", mimeType: "application/pdf", buffer: pdfBytes,
    });
    await expect(board.locator("#pdf-page-rail .pdf-page-item")).toHaveCount(1);
    await ready(board);
    await board.getByRole("textbox", { name: "Project title" }).fill("Offline class");
    const [saved] = await Promise.all([
      board.waitForEvent("download"), board.getByRole("button", { name: "Save", exact: true }).click(),
    ]);
    const project = unzipSync(await readFile(await saved.path()));
    expect(Object.values(project).some((bytes) => pdfBytes.equals(bytes))).toBe(true);
    await expect(board.getByText("Saved locally", { exact: true })).toBeVisible();
    await board.reload();
    await ready(board);
    await expect(board.getByRole("textbox", { name: "Project title" })).toHaveValue("Offline class");
    await expect(board.locator(".app-shell")).toHaveClass(/is-board-mode/);
    await board.getByRole("button", { name: "PDF", exact: true }).click();
    await expect(board.locator("#pdf-page-rail .pdf-page-item")).toHaveCount(1);
    await ready(board);
    await board.getByRole("button", { name: "More export options", exact: true }).click();
    const [native] = await Promise.all([
      board.waitForEvent("download"), board.getByRole("button", { name: /^Excalidraw file/ }).click(),
    ]);
    const drawing = JSON.parse(await readFile(await native.path(), "utf8"));
    expect(drawing.type).toBe("excalidraw");
    expect(drawing.elements).toMatchObject([{ type: "image", locked: true }]);
    expect(Object.keys(drawing.files)).toHaveLength(1);
    await ready(board);
    await board.getByRole("button", { name: "More export options", exact: true }).click();
    const [annotated] = await Promise.all([
      board.waitForEvent("download", { timeout: 30_000 }),
      board.getByRole("button", { name: /Annotated PDF — expand pages/ }).click(),
    ]);
    expect((await PDFDocument.load(await readFile(await annotated.path()))).getPageCount()).toBe(1);
    // Chromium 147 crashes when DevTools discards an attached page. Run the
    // real Memory Saver cycle in stable Chrome, with a model test in all CI.
    if (installedChrome) await test.step("restore a discarded editor without a second autosave writer", async () => {
      await original.bringToFront();
      const contexts = "chrome.runtime.getContexts({contextTypes:['TAB'],documentUrls:[chrome.runtime.getURL('index.html')]})";
      const editorId = await worker.evaluate<number>(contexts + ".then(([tab]) => tab.tabId)");
      const discarded = await worker.evaluate<{ id: number; discarded: boolean }>(
        "chrome.tabs.discard(" + editorId + ").then(({id,discarded}) => ({id,discarded}))",
      );
      expect(discarded.discarded).toBe(true);
      await expect.poll(() => worker.evaluate(contexts)).toEqual([]);
      for (let i = 0; i < 4; i++) await click();
      await expect.poll(() => worker.evaluate(
        "Promise.all([" + contexts + ",chrome.tabs.query({})]).then(([live,tabs]) => ({" +
        "live:live.length, total:tabs.length, active:tabs.find(tab=>tab.active)?.id, " +
        "discarded:tabs.some(tab=>tab.discarded)}))",
      ), { timeout: 10_000 }).toEqual({ live: 1, total: 2, active: discarded.id, discarded: false });
      await expect.poll(() => context.pages().filter((page) => page.url() === origin + "/index.html").length).toBe(1);
      const restored = context.pages().find((page) => page.url() === origin + "/index.html")!;
      await ready(restored);
      await expect(restored.getByRole("textbox", { name: "Project title" })).toHaveValue("Offline class");
      await expect(original.getByText("Lesson", { exact: true })).toBeAttached();
    });
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
}

test("Settings downloads an on-demand local ZIP that opens and reuses the full offline editor", async ({ page, request }) => {
  const archives: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".zip")) archives.push(request.url());
  });
  await page.goto("./");
  await ready(page);
  await expect(page.locator("#patterdraw-offline-app-shell-status")).toContainText("Offline classroom tools are ready");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const button = settings.getByRole("button", { name: "Download extension", exact: true });
  await expect(button).toBeVisible();
  expect(archives).toEqual([]);
  const url = new URL("./assets/patterdraw-chrome.zip", page.url()).href;
  const [download, response] = await Promise.all([
    page.waitForEvent("download"),
    page.waitForResponse(url),
    button.click(),
  ]);
  expect(archives).toEqual([url]);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/zip");
  expect(download.suggestedFilename()).toBe("PatterDraw-Chrome.zip");
  await expect(settings.getByText("Load unpacked", { exact: true })).toBeVisible();
  const bytes = await readFile(await download.path());
  // The ZIP exceeds Chromium's inspector body cache. Compare it with the
  // served artifact independently of the one browser request asserted above.
  const expected = await request.get(url, { maxRedirects: 0 });
  expect(expected.status()).toBe(200);
  expect(bytes.equals(await expected.body())).toBe(true);
  await expected.dispose();
  const files = unzipSync(bytes);
  const manifest = JSON.parse(strFromU8(files["manifest.json"]));
  expect(manifest.manifest_version).toBe(3);
  // The bundled PDF.js renderer uses Map.getOrInsertComputed and Math.sumPrecise.
  expect(manifest.minimum_chrome_version).toBe("147");
  for (const key of ["permissions", "host_permissions", "content_scripts", "web_accessible_resources"]) {
    expect(manifest).not.toHaveProperty(key);
  }
  expect(files["service-worker.js"]).toBeUndefined();
  expect(Object.keys(files).some((name) => /\.(?:zip|bin|map)$/.test(name))).toBe(false);
  const folder = await mkdtemp(path.join(os.tmpdir(), "patterdraw-chrome-"));
  try {
    for (const [name, data] of Object.entries(files)) {
      const absolute = path.resolve(folder, name);
      if (!absolute.startsWith(folder + path.sep)) throw new Error("Unexpected archive path");
      await mkdir(path.dirname(absolute), { recursive: true });
      await writeFile(absolute, data);
    }
    await verifyOfflineEditor(folder);
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
});
