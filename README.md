# PatterDraw

PatterDraw is a separate, offline-first classroom whiteboard built on the official Excalidraw component. It opens as a full-width board, removes hosted collaboration and web-content surfaces, and lets the teacher turn slide controls on only when they are needed. Imported PDF pages become locked backgrounds with writable infinite space around them.

PatterDraw is an independent project and is not affiliated with, endorsed by, or maintained by Excalidraw.

This repository is intentionally independent from PolyPad. Nothing here patches `PolyPadV38` or `mod_polypad`.

![Editor design reference](design/editor-concept.png)

## Current vertical slice

- Locally bundled `@excalidraw/excalidraw@0.18.1` with collaboration, AI, embeds, external canvas links, public-library routing, telemetry, and remote runtime assets excluded or blocked.
- Board-first workspace with an accessible **Slides** toggle. The live editor stays mounted, so switching modes does not discard selections, history, or canvas position.
- **Clear board** in Board mode starts a fresh main canvas after confirmation and a required local recovery copy. Clearing includes off-screen and locked objects; slides require an extra acknowledgement. PDFs and the personal library stay untouched. Use **Undo** before leaving the board, or **Settings → Recovery history** after navigating/reloading. If recovery storage fails, nothing is cleared.
- Offline LaTeX equations rendered to movable Excalidraw image elements by a locally bundled MathJax 4.1.3. Select an equation and press **Equation** to edit its original LaTeX.
- Offline, no-AI Mermaid diagrams with explicit **Preview** and **Insert** actions. Flowchart, sequence, class, ER, and state diagrams become editable Excalidraw objects and can be reopened from a selected diagram.
- Default-off experimental **3D GeoGon** tool workspace, bundled and integrity-pinned locally. Enable experimental Math Tools, build in the controlled dialog, then choose **Insert into PatterDraw** to add a sanitized vector image. Copy/paste and dropped GeoGon PNG/SVG files remain supported. Inserted views are ordinary local images included in autosave and `.patterdraw` backups; live board embeds remain disabled.
- Browser autosave plus portable `.patterdraw` project files containing scene data and original PDF bytes. Existing `.canvasclassroom` files remain supported for import.
- **Settings → Chrome extension → Download extension** packages this editor for offline use from the Chrome toolbar.
- **Settings → Drawing → Board background** applies one of Excalidraw’s five paper colours to the board and its slides. Undo restores the previous colour. PDF backgrounds stay separate.
- **Settings → Class blocks** opens B1, B2, B3 or B4 in one click. Each class starts with a blank board. Open a PDF inside the selected block and return to its own board, annotations and last PDF page later. The highlighted button shows the active class, even if you rename the project.
- One project can hold up to 256 MiB of scene data and original PDFs. Recovery history has a separate 512 MiB allowance, and the Personal and Screenshot Libraries share 128 MiB. These limits use space as work is saved. Available disk space and the browser's quota can limit a save sooner.
- One-click **Export all** downloads every object on the current board as a shareable PNG, including off-screen and off-page content. Editable Excalidraw scene data is embedded when the receiving image workflow preserves PNG metadata.
- A device-wide, locally persisted Excalidraw library supports adding and reusing canvas objects plus importing and exporting standard `.excalidrawlib` files without enabling public-library browsing or publishing.
- A separate device-wide **Screenshot Library** captures exact canvas regions, copies PNGs when browser clipboard access permits, and keeps the newest 50 captures available for click or drag insertion without adding them to project files.
- **Canvas capture for OBS** adds a clean crop target to the current live canvas without a popup or synchronized renderer. Board and Slides can use either a 16:9 guide or all visible canvas, PDF uses the full canvas viewport, and fullscreen removes the surrounding PatterDraw chrome.
- An optional, device-local **Settings → Display → Bottom interface** moves project, workspace, file, zoom, history, and fullscreen controls to a responsive bottom dock. The native drawing palette sits just above it, and toggling the preference never replaces the live canvas.
- Tagged, detached slide windows with explicit ordering, one-shot freeform/16:9/4:3 drawing, native grouping, optional Morph transitions, fullscreen presentation, keyboard navigation, transient laser, and persistent live ink. Ordinary Excalidraw frames remain available for content ownership.
- One-workspace-per-page PDF import using a bundled PDF.js worker.
- PDF web links open in a new tab when clicked with the selection tool. Pen strokes, drags, and panning do not open links; drawn annotations keep selection priority. Link areas follow zoom and page rotation and are recovered from retained PDF bytes after reopening a project. Linked websites require their own network access; PatterDraw never loads them automatically.
- Toggleable **PDF** mode with real local page thumbnails, drag reordering, accessible move-up/down controls, mixed-document ordering, and Previous/Next navigation that follows the chosen output order.
- Two annotated-PDF exports:
  - **Expand pages** keeps the source scale and enlarges each output page to include off-page writing.
  - **Fit like OpenBoard** keeps the source paper size and scales the visible union to fit.
- Presentation PDF export with one ordered frame per page.
- PowerPoint (`.pptx`) export with one high-fidelity local image per ordered frame. Decks open in PowerPoint, Keynote, and Google Slides, while individual drawing objects remain editable only in the source `.patterdraw` project.
- Source tests for import safety, project round trips, LaTeX validation, full-board export sizing, slide ordering, PDF page ordering, reordered PDF export, PowerPoint deck structure, and expanded PDF bounds.

The Moodle activity is designed but not yet implemented. See [the Moodle boundary](moodle/mod_patterdraw/README.md) and [roadmap](docs/ROADMAP.md).

## Keep PatterDraw in Chrome

1. On the website, choose **Settings → Chrome extension → Download extension**. Unzip `PatterDraw-Chrome.zip` into a folder you’ll keep.
2. In desktop Chrome 147 or newer, open `chrome://extensions`, turn on **Developer mode**, and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Pin PatterDraw in Chrome’s Extensions menu. The toolbar icon opens a full editor tab or focuses the one already open. It works offline from the first launch and requests no site access.

The website and extension keep separate autosaves, recent projects, class blocks, preferences and libraries. Use **Save** to download a `.patterdraw` project and **Open** in the other copy to transfer it. Keep backups before removing or updating an extension. For a manual update, close the editor, replace the files in the same folder with the new download, and click **Reload** on the extension card.

Every `npm run build` creates `dist/assets/patterdraw-chrome.zip` from the finalized startup and feature assets plus an MV3 launcher, icons and license notices. The website requests this ZIP only when you click Download. The dev server serves the last build, so rebuild after source changes. The extension uses a packaged MathJax speech worker and relative imports for GeoGon. It skips the website’s service worker and duplicate continuity pack.

Keep the public `key` in `extension/manifest.json` stable. It gives unpacked copies the same Chrome ID and storage origin across build folders. This is a local installation, with manual updates. No private signing key or Web Store account is needed. Keep the manifest version in sync with `package.json`.

## Exchange editable drawings

Use **More export options → Excalidraw file** for a whole active board or **Excalidraw selection** for selected objects, their labels and included frame contents. Open the resulting `.excalidraw` file in Excalidraw or PatterDraw. In PDF mode the whole drawing contains the current page as a locked image and all its annotations, including work outside the page. The other pages and original PDF bytes are excluded. A selection of just the annotations omits the background.

New diagrams export as a complete selection. Timers and other classroom widgets include their labels and show the time at export. Only project calendar events are included. Reminders saved on this device stay private.

Use **Save** for a full lesson with original PDFs, explicit page and slide order, editable classroom tools and project metadata. Native drawings keep visual elements but omit PatterDraw-specific controls and metadata.

## Switch classes

1. Choose a block at the top of **Settings**. PatterDraw saves the lesson you leave in **Recent Projects** and opens the class on this browser and device. An untouched, unassigned blank board is skipped.
2. Use **Open** to load that class’s PDF. Switch between **Board** and **PDF** as you teach. Selecting the current block again just closes Settings. Opening a new PDF replaces the previous PDF in this class. If you annotated it, PatterDraw saves a copy in **Recovery history** first.
3. Choose another block when the period ends. If saving fails, the current workspace stays open. Download a backup before closing the tab.

Use **Save** in each class for a separate portable `.patterdraw` backup. Class shortcuts stay in this browser. Opening a project file creates or opens an independent lesson. **Settings → Recent Projects** lists inactive classes and other lessons. Removing a class there requires confirmation and resets only that shortcut.

## Teach with Math tools

Choose **Math** in the main toolbar or **More tools → Math tools**. The panel opens on the right. Its seven shortcuts open the function plotter, coordinate plane, number line, ruler, angle measurer, fraction kit and calculator. **All tools** returns to the catalogue. Turn on **Experimental features** there for 3D GeoGon, compass, transformations, probability and live classroom widgets.

1. Choose **Function plotter → Examples and notation → Parabola** to try `−x² + 4`. Adjust the function, viewing window, grid, axes and numbers while watching the preview. On a narrow screen the preview appears inside the panel.
2. Drag the graph to position it, or focus its preview and use the arrow keys. Shift moves in larger steps. Choose **Insert** to put the graph on the current board, slide or PDF page.
3. Select a single graph and choose **Math** again to change it. The preview keeps the graph's rotation and flips, even on a phone. **Update** keeps its centre and can be undone. **Cancel** or Escape leaves the saved drawing alone. Choose **All tools** to start a separate example.

You can also reopen a coordinate plane, number line, grid, unit circle or set square this way. Unlock the image and remove any crop before editing it. Manipulative kits insert separate pieces so students can rearrange them. On a number line, enter a fraction such as `1/3` directly as an endpoint or the major step.

The plotter accepts `2x`, `x^2`, `x²`, `π`, parentheses and the functions listed under **Examples and notation**. Trigonometry uses radians. Use `ln` for natural logs and `log` for base 10. Powers come before a leading minus, so `−x²` and `(−x)²` give different graphs.

For real cube roots, use `cbrt(x)` or `x^(1/3)`. Both pass through (−8, −2), (0, 0) and (8, 2). For other fractional powers, enter the exact fraction. For example, `x^(2/3)` equals 4 at −8. Rounding a fraction to a decimal can change its domain.

Plots are sampled drawings. Narrow the window to inspect very thin features, fast oscillations or a discontinuity. Previously saved graph images keep their original appearance until you choose **Update**, which uses the current plotting rules.

On a PDF, **Clear annotations** leaves the original document intact. The **Undo** button stays available for ten seconds. It restores the cleared work and keeps any new annotations you add in the meantime.

## Record a lesson with OBS

1. Open PatterDraw **Settings → Recording** and turn on **OBS capture area**. A light gray capture guide appears without a popup or second renderer. On Board and Slides, the drawing toolbar stays visible above the guide for teaching but remains outside the OBS crop.
2. Choose the final layout before cropping in OBS. Board and Slides show a 16:9 capture area below the drawing toolbar by default. Turn on **Record all visible canvas** to fill the guide with the entire clean canvas region instead. PDF always uses the complete canvas viewport and hides overlay tools. Use the bottom-right fullscreen control first if you want to maximize the clean capture and hide all surrounding PatterDraw chrome.
3. In OBS Studio on macOS 13 or newer, add **macOS Screen Capture**, choose **Window**, and select the browser window containing PatterDraw. Crop the source to the inside edge of the guide. Grant OBS **Screen Recording** permission if macOS asks.
4. Use **Settings → Recording → Show cursor in OBS** to include or hide the pointer over the canvas. Turn off **OBS capture area** when ordinary Excalidraw controls should return.

OBS **Browser Source** embeds an independent page rather than the active lesson. Use Window capture for the live PatterDraw canvas. See OBS's official [macOS Screen Capture](https://obsproject.com/kb/macos-screen-capture-source) and [macOS permissions](https://obsproject.com/kb/macos-permissions-guide) guides.

## Run locally

Development requires Node 22.13 or newer. Package metadata and release tooling
pin npm 11.12.1; install that npm version before `npm ci` so local dependency
resolution matches CI.

```bash
npm install --global npm@11.12.1 --ignore-scripts --no-audit --no-fund
npm --version # must print 11.12.1
npm ci
npm run dev
```

To make the development server available to other devices on the same trusted LAN:

```bash
npm run dev -- --host 0.0.0.0
```

Open the LAN URL printed by Vite from another device. PatterDraw does not provide authentication or TLS, so do not expose this development server to the public internet. For a durable LAN deployment, run `npm run build` and serve `dist/` from an ordinary local HTTP server.

Production verification:

```bash
npm ci
npx playwright install chromium firefox webkit
npm run check
npm run test:browser
npm run test:browser:production
npm audit --audit-level=high
```

To exercise a real Memory Saver discard and restore, run
`PATTERDRAW_TEST_CHROME=1 npm run test:browser:production -- --project=chromium chrome-extension.spec.ts`
with current desktop Chrome installed. The test loads the Settings download
in a temporary profile and checks that repeated toolbar clicks restore the
same tab and saved lesson offline. The default launcher tests also simulate
the discarded and closed tab cases without requiring installed Chrome.

The packaged browser gate includes a cold-cache Chromium budget with its page
target under 4x CPU throttling. A dedicated test-only server applies a shared
10 Mbps/40 ms network profile and records every cold-start GET response for the document,
modules, and service-worker install: the editor must be usable within 15
seconds, first contentful paint and DOMContentLoaded within 6 seconds, the load
event within 10 seconds, and the usable startup shell must remain at most 5 MiB.
Excluding the separately measured continuity pack, cold-start network bodies
must remain within 5 MiB/45 responses; non-HTML startup shell assets must not
transfer twice, and the mandatory worker reload of `index.html` must appear in
those same totals. Full PDF/equation/diagram/geometry continuity gets a separate
60-second completion gate, one pack no larger than 24 MiB, and a verified cache
no larger than 50 MiB including a reserved 32 KiB routing record; the continuity
closure itself is limited to 560 entries. This one-time background preparation
never widens the 15-second usable-editor gate.
The page renderer's JavaScript heap must remain within 128 MiB, and observed
long-task blocking must remain within 4 seconds. The separately bounded pack
and cache sizes do not claim to measure service-worker peak memory. Its JSON
metrics are attached to the Playwright result. A bounded
Firefox and WebKit workflow also inserts pages from multiple PDFs, clears and
restores source annotations, saves/reopens the project, and exports the
resulting PDF.

Final release packaging requires Node 22.13.x, npm 11.12.1, a clean worktree,
and a local `HEAD` that exactly matches both the local `origin/main` tracking
ref and a fresh read-only lookup of the actual remote `main`. CI uses Node 22.13.0 and
npm 11.12.1. Development-only package verification on another supported Node
version must explicitly record the preparation-only toolchain and unpushed
source overrides; its manifest is not a distributable classroom candidate. The
same exact preparation-only flags recorded by development packaging are
required for its verifier; they cannot be used to verify a final artifact. The
normal build omits source maps; set `PATTERDRAW_SOURCEMAPS=true` only for a local
diagnostic build that will not be published to students.

The Vite build uses a relative base so `dist/` can be served from a static subdirectory or packaged into Moodle. Use HTTP(S) for the website or load the unpacked Chrome extension. Opening `index.html` directly with `file://` is unsupported.
“Offline-first” means the app makes no external requests and keeps work on the
device. After the first successful packaged load, PatterDraw installs a
versioned, bounded service worker. The small startup shell and the one-time
feature-continuity preparation are separate: the editor stays usable while one
deterministic gzip pack prepares every compiled lazy chunk plus the local PDF
worker/fonts, MathJax, Mermaid, Excalidraw fonts, and GeoGon runtime. The pack,
its unpacked total, every entry boundary, SHA-256, MIME type, final URL, and
redirect state are checked before the release is called ready; a quota,
decompression, or integrity failure removes the incomplete candidate cache.
The compressed staging pack is fetched with `no-store` and is not retained as
a second HTTP-cache copy after its verified entries reach CacheStorage.

The first fully verified worker claims the already-open first lesson without a
reload or remount. A later release never calls `skipWaiting`: its worker remains
waiting, and the prior release pins controlled navigations to its own verified
HTML and keeps serving first-use lazy features until every client of that
release closes naturally. This prevents newer HTML from running against an
older controller/cache. If another deployment arrives while one verified
update is already waiting, its install stops before any cache or feature-pack
request; this retains exactly one active and one safe successor instead of
accumulating releases. After the old clients close, the waiting worker
activates and removes stale same-scope version caches; the browser can then
install the newest served release on its next update check. A first visit
still requires the host. PatterDraw visibly says which classroom tools it is
preparing, announces readiness only after the full cache is verified, and keeps
a dismissible retry warning visible if preparation is unsupported, blocked, or
incomplete.

HTML responses carry `X-PatterDraw-App-Shell: patterdraw-app-shell-v1`. If a
rollback serves an older image without that marker, the active worker retains
its registration and durably classifies the rollback document lineage as
network-only before returning it. Other already-open lesson lineages keep
first-use access to their verified PDF, equation, Mermaid, and GeoGon bytes,
while rollback and unknown lineages cannot receive overlapping cached assets
or resurrect cached HTML during a network error. A later successful marked
navigation is pinned to the coherent cached release and triggers an explicit
update check; its successor remains waiting until every old controlled lineage
closes, then removes only stale caches in the same scope. The bounded routing
record is release- and scope-validated, survives worker restarts, and is
reserved inside the 50 MiB cache limit. A browser that never reconnects cannot
discover a server rollback, so rollback acceptance must include one online
navigation on every classroom browser profile before testing an offline reopen.

## Deterministic release bundle

After the production checks pass, create a fresh build and package it into the
ignored `dist/release/` directory:

```bash
npm run check
npm run release:readiness
npm run release:package
npm run release:verify
```

`release:readiness` never fetches, pushes, or changes GitHub state. Final
candidates perform `git ls-remote` as a read-only freshness check and must match
both the local `origin/main` tracking ref and the current remote `main`. Explicit
unpushed-development preparation skips that network check and can never produce
a final artifact.
Packaging and verification resample that identity before and after the artifact
handoff; a concurrent tracking-ref change fails without replacing the prior
canonical release.

`npm run release:package` builds an immutable archive of the clean `HEAD`
commit after installing its lockfile-pinned dependencies inside that snapshot.
It verifies a complete candidate beside `dist/`, then swaps it into place while
retaining the previous tree until the handoff succeeds. This prevents stale,
concurrently edited source, or live dependency bytes from being attributed to
the commit. The immutable build independently verifies the pinned GeoGon source,
and release packaging and verification share an exclusive local lock so
concurrent commands cannot race the handoff. Final packaging requires a clean
git worktree. The release directory remains a complete deployable static root
and includes `release-manifest.json`, `provenance.json`, a CycloneDX
`sbom.cdx.json`, and `SHA256SUMS`. The SBOM identifies GeoGon 0.2.10 and its
bundled Three.js 0.185.1 runtime with their licenses, exact source provenance,
deterministic inventory hashes, and their formal dependency relationship.
Release verification checks those pinned hashes directly against the packaged
files and does not trust a mutable `public/geogon/` checkout. Payload paths
and metadata are sorted and timestamped from `SOURCE_DATE_EPOCH` or the HEAD
commit time; the checksum file covers every payload and metadata file except
itself. The manifest records `releaseMode: "final"` or `"development"` and
source maps are rejected because they are diagnostic-only artifacts.

For a local development check while source changes are uncommitted, make the
dirty state explicit in the recorded provenance:

```bash
npm run release:package -- --allow-dirty --allow-unpushed-development --allow-toolchain-mismatch-development
npm run release:verify -- --allow-dirty --allow-unpushed-development --allow-toolchain-mismatch-development
```

Use only the preparation reasons that apply, and pass the exact same list to
verification. Do not distribute a development bundle or any bundle whose
manifest records `source.dirty: true`.

## Student-safety boundary

- All runtime scripts, fonts, MathJax equation support, PDF support, and workers are bundled locally.
- The page CSP blocks external connections and external frames. The only reviewed iframe is the same-origin, version-pinned GeoGon tool dialog; it is never stored in a board or project.
- Imported scene links are removed, iframe/embeddable elements are rejected, and remote URL/HTML paste is blocked.
- LaTeX input is length- and complexity-limited, blocks links, HTML, external files, extension loading, external SVG paint values, and custom command definitions, and its generated SVG is reduced to explicit tag, attribute, node-count, and byte-size allowlists.
- Mermaid is wrapper-limited to five editable diagram families and rejects frontmatter, configuration directives, links, callbacks, HTML, custom CSS, remote resources, unsafe geometry, and SVG-image fallback. The heavy converter loads only when Preview is pressed; AI remains disabled.
- PDF files are loaded from local bytes. The importer never invokes PDF scripting APIs, and generated output is a new sanitized document containing the original page appearance plus annotation overlays.
- PDF link support reads only bounded HTTP(S) link annotations. A trusted user click opens an isolated tab with no opener or referrer; scripts, file links, forms, and other PDF actions remain disabled. Links are display-only and do not alter project schemas or artwork exports.
- The package security audit is kept at zero known vulnerabilities with explicit transitive overrides; do not remove those overrides without rerunning `npm audit` and browser tests.

Read [GITHUB_SCAN.md](GITHUB_SCAN.md) for the July 2026 upstream survey and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model and implementation boundaries.

## License

The PatterDraw application shell and source under `src/` are MIT licensed. The
locally bundled 3DGeoGon subapplication under `public/geogon/` is a distinct
component that remains GPL-3.0-or-later; its unminified source, license,
third-party notices, and pinned provenance ship beside its runtime files. A
future Moodle activity under `moodle/mod_patterdraw` will be GPL-3.0-or-later as
required for Moodle plugins. Third-party licenses are summarized in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); production builds copy the
application and notices into the release payload.

### Floating scientific calculator

Open **Math tools → TI-36X Pro calculator** to show or hide the local calculator above the board. Drag its title control, or focus that control and use arrow keys (Shift for larger steps), to move it. The close button hides the panel. Calculations and memory survive hide/show; the board stays usable around it. Keyboard shortcuts apply to the calculator only while it has focus. Presentation and OBS capture hide it; disabling Math tools closes it. Calculator state is separate from board/project exports and uses the local `patterdraw-ti36x-v1` storage key. The original scientific functions, display copying and solar-panel button recorder are retained.

The calculator is loaded on first use and runs locally inside a scoped Shadow DOM; see `src/vendor/ti36x/PROVENANCE.md` for source and adaptation details.

The calculator's lower-right corner resizes its keys and display; focus the handle and use arrow keys (Shift for larger steps) for keyboard resizing. Size is retained while the calculator is hidden. Click the display to copy as before, or drag it onto the drawing canvas to insert an image without clipboard permission. A preview marks valid canvas destinations; Escape cancels. Toolbar, calculator-panel and outside-canvas drops insert nothing. Inserted screen images use the normal board undo, autosave and project-export flow.
