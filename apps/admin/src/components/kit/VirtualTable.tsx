"use client";

import React, { useMemo, useRef, useState } from "react";

export interface ColumnDef<T> {
  key: string;
  header: string;
  width?: string;
  align?: "left" | "right";
  render: (row: T) => React.ReactNode;
}

/**
 * Windowed VirtualTable keeping DOM rows <= 60 regardless of row count.
 * Uses 48px default rows and a 44px minimum hit area.
 */
export function VirtualTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  rowHeightPx = 48,
  viewportHeightPx = 440,
}: {
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  rowHeightPx?: number;
  viewportHeightPx?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const height = Math.max(44, rowHeightPx);

  const overscan = 6;
  const visibleCount = Math.ceil(viewportHeightPx / height);
  const startIdx = Math.max(0, Math.floor(scrollTop / height) - overscan);
  const endIdx = Math.min(rows.length, startIdx + visibleCount + overscan * 2);

  const visibleRows = useMemo(
    () => rows.slice(startIdx, endIdx),
    [rows, startIdx, endIdx]
  );

  const totalHeight = rows.length * height;
  const topPad = startIdx * height;
  const bottomPad = Math.max(0, totalHeight - endIdx * height);

  return (
    <div
      ref={containerRef}
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      onKeyDown={(e) => {
        if (e.key === "j" || e.key === "ArrowDown") {
          e.preventDefault();
          setFocusedIdx((i) => Math.min(rows.length - 1, i + 1));
        } else if (e.key === "k" || e.key === "ArrowUp") {
          e.preventDefault();
          setFocusedIdx((i) => Math.max(0, i - 1));
        } else if (e.key === "Enter" && focusedIdx >= 0 && rows[focusedIdx]) {
          onRowClick?.(rows[focusedIdx]);
        }
      }}
      tabIndex={0}
      style={{ maxHeight: viewportHeightPx }}
      className="admin-sheet min-w-0 overflow-auto"
    >
      <table className="w-full border-collapse text-left text-xs">
        <thead className="sticky top-0 z-10 bg-s3 border-b border-line">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{ width: col.width }}
                className={`px-3 py-2.5 font-sans font-semibold text-tx2 whitespace-nowrap ${
                  col.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {topPad > 0 && (
            <tr aria-hidden="true">
              <td colSpan={columns.length} style={{ height: topPad }} />
            </tr>
          )}
          {visibleRows.map((row, offset) => {
            const absIdx = startIdx + offset;
            const isFocused = absIdx === focusedIdx;
            return (
              <tr
                key={rowKey(row)}
                onClick={() => onRowClick?.(row)}
                style={{ height }}
                className={`border-b border-line/60 transition-colors ${
                  onRowClick ? "cursor-pointer hover:bg-s3/60" : ""
                } ${isFocused ? "bg-s3" : ""}`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3 whitespace-nowrap ${
                      col.align === "right" ? "text-right tabular-nums" : "text-left"
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
          {bottomPad > 0 && (
            <tr aria-hidden="true">
              <td colSpan={columns.length} style={{ height: bottomPad }} />
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

