import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { attachCalculatorScreenDrag, type CalculatorScreenDragSession } from "./calculator-screen-drag";
import { mountCalculator } from "../vendor/ti36x/runtime.js";
import { useEditorToolbarBounds } from "./useEditorToolbarBounds";

interface CalculatorPanelProps {
  editorHost: HTMLElement | null;
  visible: boolean;
  onClose: () => void;
  onReturnFocus: () => void;
  onBeginScreenDrag: () => CalculatorScreenDragSession | null;
}

/** The panel remains mounted after first use, so hiding never resets an entry. */
export default function CalculatorPanel({ editorHost, visible, onClose, onReturnFocus, onBeginScreenDrag }: CalculatorPanelProps) {
  const returnFocusRef = useRef(onReturnFocus);
  returnFocusRef.current = onReturnFocus;
  const beginDragRef = useRef(onBeginScreenDrag);
  beginDragRef.current = onBeginScreenDrag;
  const screenDragRef = useRef<ReturnType<typeof attachCalculatorScreenDrag> | null>(null);
  const [screenStatus, setScreenStatus] = useState("");
  const panelRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const calculatorRef = useRef<ReturnType<typeof mountCalculator> | null>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const resizeRef = useRef<{ x: number; y: number; width: number } | null>(null);
  const bounds = useEditorToolbarBounds(editorHost, visible);
  const viewportWidth = bounds?.viewportWidth ?? window.innerWidth;
  const minTop = (bounds?.top ?? 0) + 8;
  const bottom = (bounds?.bottom ?? window.innerHeight) - 8;
  const maxHeight = Math.max(0, bottom - minTop);
  const fitWidth = (width: number) =>
    Math.max(160, Math.min(width, 520, viewportWidth - 50, (maxHeight - 60) / 2.2));
  const [requestedWidth, setRequestedWidth] = useState(300);
  const calculatorWidth = fitWidth(requestedWidth);
  const [position, setPosition] = useState({ left: Math.max(8, viewportWidth - 350), top: 80 });
  const constrainPosition = useCallback((left: number, top: number) => {
    const panel = panelRef.current;
    return {
      left: Math.max(8, Math.min(left, viewportWidth - (panel?.offsetWidth || 332) - 8)),
      top: Math.max(minTop, Math.min(top, bottom - (panel?.offsetHeight || 80))),
    };
  }, [viewportWidth, minTop, bottom]);
  const move = (left: number, top: number) => setPosition(constrainPosition(left, top));

  useEffect(() => {
    if (!hostRef.current) return;
    const calculator = mountCalculator(hostRef.current);
    calculatorRef.current = calculator;
    const drag = attachCalculatorScreenDrag(calculator.screen, calculator.captureScreen,
      () => beginDragRef.current(), setScreenStatus);
    screenDragRef.current = drag;
    return () => { drag.destroy(); screenDragRef.current = null; calculatorRef.current = null; calculator.destroy(); };
  }, []);

  useLayoutEffect(() => {
    if (!visible) {
      screenDragRef.current?.cancel();
      dragRef.current = null; resizeRef.current = null;
      if (panelRef.current?.contains(document.activeElement)) returnFocusRef.current();
      return;
    }
    // Run after the mount effect, including StrictMode's mount/cleanup cycle.
    const frame = requestAnimationFrame(() => calculatorRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!visible || !panel || !bounds) return;
    const resize = () => {
      setPosition((current) => {
        const next = constrainPosition(current.left, current.top);
        return next.left === current.left && next.top === current.top ? current : next;
      });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(panel);
    resize();
    return () => observer.disconnect();
  }, [visible, bounds, constrainPosition]);

  return (
    <section ref={panelRef} className="calculator-panel" role="region" aria-label="TI-36X Pro calculator"
      data-testid="calculator-panel" data-calculator-input="true" hidden={!visible}
      style={{ left: position.left, top: position.top, maxHeight, width: calculatorWidth + 32, "--calculator-width": `${calculatorWidth}px` } as CSSProperties}
      onKeyDown={(event) => event.stopPropagation()} onKeyUp={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()} onCopy={(event) => event.stopPropagation()}
      onCut={(event) => event.stopPropagation()} onPaste={(event) => event.stopPropagation()}>
      <div className="calculator-panel-header">
        <button type="button" className="calculator-panel-move" aria-label="Move calculator"
          title="Drag to move. When focused, use arrow keys to move."
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            dragRef.current = { x: event.clientX, y: event.clientY, ...position };
          }}
          onPointerMove={(event) => {
            const drag = dragRef.current;
            if (drag) move(drag.left + event.clientX - drag.x, drag.top + event.clientY - drag.y);
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 40 : 10;
            const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
            if (delta) { event.preventDefault(); move(position.left + delta[0], position.top + delta[1]); }
          }}>⠿ TI-36X Pro</button>
        <button type="button" aria-label="Hide calculator" onClick={onClose}>×</button>
      </div>
      <div className="calculator-panel-body"><div ref={hostRef} data-calculator-input="true" /></div>
      <button type="button" className="calculator-panel-resize" aria-label="Resize calculator" aria-describedby="calculator-resize-description"
        title="Drag to resize. Arrow keys resize; Shift changes size faster."
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault(); event.currentTarget.focus();
          event.currentTarget.setPointerCapture(event.pointerId);
          resizeRef.current = { x: event.clientX, y: event.clientY, width: calculatorWidth };
        }}
        onPointerMove={(event) => {
          const resize = resizeRef.current;
          if (!resize) return;
          // Project diagonal movement onto the calculator's fixed body aspect.
          const delta = ((event.clientX - resize.x) + (event.clientY - resize.y) / 2.2) / 2;
          setRequestedWidth(fitWidth(resize.width + delta));
        }}
        onPointerUp={() => { resizeRef.current = null; }}
        onPointerCancel={() => { resizeRef.current = null; }}
        onKeyDown={(event) => {
          const direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
          if (!direction) return;
          event.preventDefault();
          setRequestedWidth(fitWidth(calculatorWidth + direction * (event.shiftKey ? 30 : 10)));
        }}>◢</button>
      <span className="sr-only" id="calculator-resize-description">Width {Math.round(calculatorWidth)} pixels. Drag diagonally or use arrow keys to resize. Shift changes size faster.</span>
      <span className="sr-only" role="status" aria-live="polite">{screenStatus}</span>
    </section>
  );
}
