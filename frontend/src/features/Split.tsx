import { useState, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

/** Both panes stay mounted while resizing, including the read-only Monaco model. */
export function Split({
  children,
  repair = false,
}: {
  children: [ReactNode, ReactNode];
  repair?: boolean;
}) {
  const initial = repair ? 34 : 60;
  const min = repair ? 30 : 44,
    max = repair ? 52 : 66;
  const [width, set] = useState(initial);
  const resize = (value: number) =>
    set(Math.max(min, Math.min(max, Math.round(value))));
  return (
    <div
      className={repair ? "wb-repair" : "wb-grid"}
      style={{ "--pane": `${width}%` } as React.CSSProperties}
    >
      {children[0]}
      <div
        className="split-handle"
        role="separator"
        tabIndex={0}
        aria-label={repair ? "Defect explorer width" : "Event list width"}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={width}
        aria-valuetext={`${width} percent`}
        title="Drag or use arrow keys · double-click to reset"
        onDoubleClick={() => set(initial)}
        onKeyDown={(e) => {
          const next = (
            {
              ArrowLeft: width - 2,
              ArrowRight: width + 2,
              Home: min,
              End: max,
              Enter: initial,
            } as Record<string, number>
          )[e.key];
          if (next !== undefined) {
            e.preventDefault();
            resize(next);
          }
        }}
        onPointerDown={(e) => {
          if (e.button === 0) e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const box = e.currentTarget.parentElement!.getBoundingClientRect();
          resize((100 * (e.clientX - box.left)) / box.width);
        }}
      >
        <GripVertical size={16} aria-hidden="true" />
      </div>
      {children[1]}
    </div>
  );
}
