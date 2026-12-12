import { useRef, useState, type RefObject } from "react";
import type { GeneratedMathToolInsertion } from "../lib/math-tools/types";

export interface MathToolViewport {
  zoom: number;
  target?: {
    x: number; y: number; width: number; height: number;
    naturalWidth: number; naturalHeight: number;
    angle: number; flipX: number; flipY: number;
  };
}

export interface MathToolCommit {
  update: boolean;
  position?: { clientX: number; clientY: number; width: number };
}

export interface MathPreviewArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PreviewProps {
  tool: GeneratedMathToolInsertion | null;
  title: string;
  area: MathPreviewArea | null;
  updating: boolean;
  viewport: MathToolViewport;
  previewRef: RefObject<HTMLDivElement>;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// The draft is a local DOM overlay. It never enters Excalidraw, the undo
// stack, a saved project or an autosave until the explicit commit.
export function MathToolPreview({ tool, title, area, updating, viewport, previewRef }: PreviewProps) {
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  // A half-typed expression has no image. Retain the placement until the
  // expression is valid again or the teacher leaves this tool.
  if (!tool) return null;
  const target = updating ? viewport.target : undefined;
  const batch = "pieces" in tool;
  const pieces = batch ? tool.pieces : [{ asset: tool.asset, offsetX: 0, offsetY: 0 }];
  const xMin = Math.min(...pieces.map((piece) => piece.offsetX));
  const yMin = Math.min(...pieces.map((piece) => piece.offsetY));
  const width = Math.max(...pieces.map((piece) => piece.offsetX + piece.asset.width)) - xMin;
  const height = Math.max(...pieces.map((piece) => piece.offsetY + piece.asset.height)) - yMin;
  const content = batch ? (
    <div className="math-preview-pieces" role="img" aria-label={`${title} preview, ${pieces.length} pieces`}>
      {pieces.map(({ asset, offsetX, offsetY }, index) => (
        <img key={index} src={asset.dataUrl} draggable={false} alt="" style={{
          left: `${100 * (offsetX - xMin) / width}%`, top: `${100 * (offsetY - yMin) / height}%`,
          width: `${100 * asset.width / width}%`, height: `${100 * asset.height / height}%`,
        }} />
      ))}
    </div>
  ) : <img src={tool.asset.dataUrl} alt={`${title} preview`} draggable={false} />;

  // Updating keeps the existing image's scale, rotation and reflections,
  // even if the draft must move away from the panel or fit inside it.
  const naturalWidth = target ? target.width * width / target.naturalWidth : width * viewport.zoom;
  const naturalHeight = target ? target.height * height / target.naturalHeight : height * viewport.zoom;
  const transform = target ? `rotate(${target.angle}rad) scale(${target.flipX}, ${target.flipY})` : "";
  const cos = Math.abs(Math.cos(target?.angle ?? 0));
  const sin = Math.abs(Math.sin(target?.angle ?? 0));
  const boxWidth = naturalWidth * cos + naturalHeight * sin;
  const boxHeight = naturalHeight * cos + naturalWidth * sin;
  if (!area) {
    return (
      <div className="math-inline-preview" data-testid="math-tool-inline-preview">
        <div style={{
          width: `min(${100 * naturalWidth / boxWidth}%, ${100 * naturalWidth / boxHeight}cqh)`,
          aspectRatio: `${naturalWidth} / ${naturalHeight}`,
          transform,
        }}>{content}</div>
      </div>
    );
  }
  const canPlace = !updating && !batch && tool.metadata.calibration === "logical-units";
  const fitsTarget = target && target.x - boxWidth / 2 >= area.left - 1
    && target.x + boxWidth / 2 <= area.left + area.width + 1
    && target.y - boxHeight / 2 >= area.top - 1
    && target.y + boxHeight / 2 <= area.top + area.height + 1;
  const availableWidth = !fitsTarget && !batch && tool.metadata.calibration === "logical-units" && tool.metadata.kind !== "number-line"
    ? Math.max(260, area.width * 0.59) : area.width;
  const fit = Math.min(1, availableWidth / boxWidth, area.height / boxHeight);
  const w = boxWidth * fit;
  const h = boxHeight * fit;
  const centre = (x: number, y: number) => ({
    x: clamp(x, area.left + w / 2, area.left + area.width - w / 2),
    y: clamp(y, area.top + h / 2, area.top + area.height - h / 2),
  });
  const preferred = (fitsTarget ? target : position) ?? { x: area.left + area.width - w / 2, y: area.top + area.height / 2 };
  const { x, y } = centre(preferred.x, preferred.y);
  // Conceal the original under the temporary draft, including on resize
  // when its old position would show through beside the panel.
  return (
    <>
      {target ? (
        <div className="math-preview-mask" style={{
          left: area.left - 16, top: area.top - 16, width: area.width + 32, height: area.height + 32,
        }}>
          <div style={{
            left: target.x - area.left + 16, top: target.y - area.top + 16, width: target.width, height: target.height,
            transform: `translate(-50%, -50%) ${transform}`,
          }} />
        </div>
      ) : null}
      <div
        ref={previewRef}
        className="math-board-preview"
        data-testid="math-tool-board-preview"
        data-placement={canPlace ? "movable" : "preview"}
        style={{
          left: x, top: y, width: naturalWidth * fit, height: naturalHeight * fit,
          transform: `translate(-50%, -50%) ${transform}`,
        }}
        tabIndex={canPlace ? 0 : undefined}
        role={canPlace ? "group" : undefined}
        aria-label={canPlace ? `Position ${title} preview. Drag or use the arrow keys.` : undefined}
        onPointerDown={(event) => {
          if (!canPlace || event.button !== 0 || !event.isPrimary) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
        }}
        onPointerMove={(event) => {
          if (drag.current?.id !== event.pointerId) return;
          setPosition(centre(event.clientX - drag.current.x, event.clientY - drag.current.y));
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={(event) => {
          if (!canPlace) return;
          const step = event.shiftKey ? 20 : 4;
          const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
          const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
          if (!dx && !dy) return;
          event.preventDefault();
          event.stopPropagation();
          setPosition(centre(x + dx, y + dy));
        }}
      >
        {content}
      </div>
    </>
  );
}
