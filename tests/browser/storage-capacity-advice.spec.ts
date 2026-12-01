import { expect, test } from "@playwright/test";

test("shared library capacity advice follows both tabs and updates after removing a capture", async ({ page, context }) => {
  await page.goto("./");
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((png) => png ? resolve(png) : reject(new Error("Could not create fixture PNG")));
    });
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("keyval-store");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("keyval", "readwrite");
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        const store = transaction.objectStore("keyval");
        store.put({
          version: 1,
          items: [{ id: "fixture-capture", createdAt: Date.UTC(2026, 5, 1), blob, width: 1, height: 1, sceneWidth: 1, sceneHeight: 1 }],
        }, "patterdraw:screenshot-library:v1");
        // Canonical captures are the only ones loaded into the UI. The legacy
        // key still occupies storage until this namespace's next commit.
        store.put(new Blob([new ArrayBuffer(103 * 1024 * 1024)]), "excalidraw-classroom:screenshot-library:v1");
      });
    } finally {
      db.close();
    }
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  const advice = page.getByTestId("library-capacity-advice");
  await expect(advice).toHaveCount(0);
  const library = page.getByRole("button", { name: "Library", exact: true });
  await library.click();
  await expect(page.locator(".layer-ui__library")).toBeVisible();
  await expect(advice).toContainText("shared 128 MiB limit");

  await page.getByRole("tab", { name: "Screenshot Library" }).click();
  const screenshots = page.getByRole("region", { name: "Screenshot Library", exact: true });
  await expect(screenshots).toBeVisible();
  await expect(advice).toBeVisible();
  const other = await context.newPage();
  await other.goto("./");
  await other.getByRole("button", { name: "Library", exact: true }).click();
  const otherAdvice = other.getByTestId("library-capacity-advice");
  await expect(otherAdvice).toBeVisible();
  await page.bringToFront();
  await screenshots.getByRole("button", { name: /^Delete screenshot captured/ }).click();
  await expect(screenshots).toContainText("No screenshots yet");
  await expect(advice).toHaveCount(0);
  await other.bringToFront();
  // Headless Chromium can keep both pages visible without dispatching a native focus event.
  await other.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(otherAdvice).toHaveCount(0);
});

test("recovery history can show byte-capacity advice using only its index", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator(".editor-host .excalidraw")).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("patterdraw-autosave-history-v1", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("history");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const manifestBytes = 1024;
      const sharedPdfs = Array.from({ length: 6 }, (_, index) => ({
        sha256: String(index).repeat(64),
        byteLength: (index < 5 ? 70 : 60) * 1024 * 1024,
      }));
      const timestamp = "2026-06-01T16:00:00.000Z";
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction("history", "readwrite");
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.objectStore("history").put({
          schemaVersion: 1,
          entries: ["copy1", "copy2"].map((snapshotId) => ({
            schemaVersion: 1,
            snapshotId,
            projectId: "fixture-project",
            title: "Fixture recovery copy",
            capturedAt: timestamp,
            projectUpdatedAt: timestamp,
            manifestSha256: "b".repeat(64),
            manifestBytes,
            logicalBytes: 410 * 1024 * 1024 + manifestBytes,
            pdfReferences: sharedPdfs,
          })),
        }, "index:v1");
      });
    } finally {
      db.close();
    }
  });

  await expect(page.getByTestId("recovery-capacity-advice")).toHaveCount(0);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("dialog", { name: "Settings", exact: true })
    .getByRole("button", { name: /Recovery history/ }).click();
  const history = page.getByRole("dialog", { name: "Recovery history", exact: true });
  await expect(history.getByTestId("recovery-capacity-advice")).toContainText("Download a project backup to keep a copy");
});
