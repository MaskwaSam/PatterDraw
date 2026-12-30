import { useRef, useState } from "react";
import { downloadBlob } from "../lib/download";

export function ChromeExtensionSettings() {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "failed">("idle");
  const instructions = useRef<HTMLDetailsElement>(null);
  const installed = window.location.protocol === "chrome-extension:";

  async function downloadExtension() {
    setStatus("loading");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 180_000);
    try {
      // Keep the installer out of the offline cache and off the network
      // until explicitly requested. A missing file may return the SPA HTML.
      const response = await fetch("./assets/patterdraw-chrome.zip", {
        mode: "same-origin",
        redirect: "error",
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Installer unavailable");
      // Chrome can fail to spool a large response directly to a Blob even
      // after a successful GET. Read the ZIP once and validate it in memory.
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) {
        throw new Error("Invalid installer");
      }
      downloadBlob(new Blob([bytes], { type: "application/zip" }), "PatterDraw-Chrome.zip");
      setStatus("ready");
      if (instructions.current) instructions.current.open = true;
    } catch {
      setStatus("failed");
    } finally {
      window.clearTimeout(timeout);
    }
  }

  return (
    <div className="settings-group" role="group" aria-labelledby="chrome-settings-label">
      <h3 id="chrome-settings-label">Chrome extension</h3>
      {installed ? (
        <p className="settings-recording-note">
          You’re using the offline extension. Use Save and Open to move projects between this copy and the website.
        </p>
      ) : (
        <>
          <button
            className="settings-help-link"
            type="button"
            aria-label="Download extension"
            aria-busy={status === "loading"}
            disabled={status === "loading"}
            onClick={() => void downloadExtension()}
          >
            <span>
              <strong>{status === "loading" ? "Preparing download…" : "Download extension"}</strong>
              <small>Open PatterDraw offline from Chrome’s toolbar.</small>
            </span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />
            </svg>
          </button>
          {status === "failed" && (
            <p className="settings-recording-note" role="alert">
              {import.meta.env.DEV
                ? "Extension unavailable. Run npm run build and try again."
                : "Couldn’t download the extension. Connect to the website and try again."}
            </p>
          )}
          <details ref={instructions} className="extension-install">
            <summary>{status === "ready" ? "Install the downloaded ZIP" : "How to install"}</summary>
            <ol>
              <li>Unzip the download into a folder you’ll keep.</li>
              <li>In desktop Chrome 147 or newer, open <code>chrome://extensions</code> and turn on Developer mode.</li>
              <li>Choose <strong>Load unpacked</strong>, select the folder with <code>manifest.json</code>, then pin PatterDraw.</li>
            </ol>
            <p>The website and extension save separately. Use Save and Open to move a .patterdraw project.</p>
            <p>Before updating, save your projects. Replace the files in the same folder and click Reload in Chrome. Removing the extension can erase its local data.</p>
          </details>
        </>
      )}
    </div>
  );
}
