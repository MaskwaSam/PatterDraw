import { useLayoutEffect, useState } from "react";

const toolbarSelector =
  ".shapes-section, .App-top-bar .App-toolbar-container, .excalidraw--mobile .App-bottom-bar footer.App-toolbar";

export function useEditorToolbarBounds(editorHost: HTMLElement | null, enabled = true) {
  const [bounds, setBounds] = useState<{
    top: number;
    bottom: number;
    editorLeft: number;
    editorRight: number;
    toolbarRight: number;
    topInset: number;
    bottomInset: number;
    viewportWidth: number;
    viewportHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!enabled || !editorHost) return;

    let frame = 0;
    let observedToolbars = new Set<Element>();
    const update = () => {
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      const editor = editorHost.getBoundingClientRect();
      const editorTop = editor.height ? editor.top : 0;
      const editorBottom = editor.height ? editor.bottom : viewportHeight;
      let toolbarRight = 0;
      let top = editorTop;
      let bottom = editorBottom;
      const center = (editorTop + editorBottom) / 2;
      const toolbars = new Set(editorHost.querySelectorAll(toolbarSelector));

      for (const toolbar of toolbars) {
        if (!observedToolbars.has(toolbar)) resizeObserver.observe(toolbar);
        const rect = toolbar.getBoundingClientRect();
        if (!rect.width || !rect.height || getComputedStyle(toolbar).visibility !== "visible") continue;
        toolbarRight = Math.max(toolbarRight, rect.right);
        if ((rect.top + rect.bottom) / 2 < center) {
          top = Math.max(top, rect.bottom);
        } else {
          bottom = Math.min(bottom, rect.top);
        }
      }
      for (const toolbar of observedToolbars) {
        if (!toolbars.has(toolbar)) resizeObserver.unobserve(toolbar);
      }
      observedToolbars = toolbars;

      const next = {
        top: Math.max(0, top),
        bottom: Math.min(viewportHeight, bottom),
        editorLeft: editor.left,
        editorRight: editor.width ? Math.min(editor.right, viewportWidth) : viewportWidth,
        toolbarRight,
        topInset: top - editorTop,
        bottomInset: editorBottom - bottom,
        viewportWidth,
        viewportHeight,
      };
      setBounds((current) => current
        && current.top === next.top && current.bottom === next.bottom
        && current.editorLeft === editor.left && current.editorRight === next.editorRight && current.toolbarRight === toolbarRight
        && current.topInset === next.topInset && current.bottomInset === next.bottomInset
        && current.viewportWidth === viewportWidth && current.viewportHeight === viewportHeight
        ? current : next);
    };
    const resizeObserver = new ResizeObserver(update);
    const mutations = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    });

    resizeObserver.observe(editorHost);
    mutations.observe(editorHost, { attributes: true, attributeFilter: ["class"], childList: true, subtree: true });
    // Bottom interface can move the drawing toolbar without changing its size.
    const shell = editorHost.closest(".app-shell");
    if (shell) mutations.observe(shell, { attributes: true, attributeFilter: ["class"] });
    update();
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [editorHost, enabled]);

  return editorHost ? bounds : null;
}
