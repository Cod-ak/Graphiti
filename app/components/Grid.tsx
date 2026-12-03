"use client";

import React, { useRef, useState } from "react";

interface GridProps {
  grid: number[][];
  onPaintCells: (cells: Array<[number, number]>, isStart: boolean) => void;
  onStrokeEnd: () => void;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "", "Tue", "", "Thu", "", "Sat"];

const SHADE_CLASSES: Record<number, string> = {
  0: "bg-[#161b22] border-[rgba(255,255,255,0.05)]",
  1: "bg-[#0e4429] border-[rgba(255,255,255,0.1)]",
  2: "bg-[#006d32] border-[rgba(255,255,255,0.15)]",
  3: "bg-[#26a641] border-[rgba(255,255,255,0.2)]",
  4: "bg-[#39d353] border-[rgba(255,255,255,0.25)] shadow-[0_0_8px_rgba(57,211,83,0.3)]",
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function bresenhamLine(r0: number, c0: number, r1: number, c1: number): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  let row = r0;
  let col = c0;
  const dr = Math.abs(r1 - r0);
  const dc = Math.abs(c1 - c0);
  const sr = r0 < r1 ? 1 : -1;
  const sc = c0 < c1 ? 1 : -1;
  let err = dc - dr;

  while (true) {
    points.push([row, col]);
    if (row === r1 && col === c1) break;
    const e2 = 2 * err;
    if (e2 > -dr) {
      err -= dr;
      col += sc;
    }
    if (e2 < dc) {
      err += dc;
      row += sr;
    }
  }
  return points;
}

export default function Grid({
  grid,
  onPaintCells,
  onStrokeEnd,
}: GridProps) {
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);
  const matrixRef = useRef<HTMLDivElement>(null);
  const strokeRef = useRef<{
    pointerId: number;
    lastRow: number;
    lastCol: number;
    rect: DOMRect;
  } | null>(null);

  const cellFromClient = (clientX: number, clientY: number, rect?: DOMRect | null) => {
    const r = rect ?? matrixRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return null;
    if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) {
      return null;
    }
    const col = clamp(Math.floor(((clientX - r.left) / r.width) * 52), 0, 51);
    const row = clamp(Math.floor(((clientY - r.top) / r.height) * 7), 0, 6);
    return { row, col };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || strokeRef.current) return;
    const el = matrixRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cell = cellFromClient(e.clientX, e.clientY, rect);
    if (!cell) return;

    try {
      el.setPointerCapture(e.pointerId);
    } catch {}

    strokeRef.current = {
      pointerId: e.pointerId,
      lastRow: cell.row,
      lastCol: cell.col,
      rect,
    };
    setHoveredCell(cell);
    onPaintCells([[cell.row, cell.col]], true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = strokeRef.current;
    if (active) {
      if (e.pointerId !== active.pointerId) return;
      // Clamp to grid bounds while dragging so edge strokes stay smooth
      const col = clamp(Math.floor(((e.clientX - active.rect.left) / active.rect.width) * 52), 0, 51);
      const row = clamp(Math.floor(((e.clientY - active.rect.top) / active.rect.height) * 7), 0, 6);
      setHoveredCell({ row, col });
      if (row !== active.lastRow || col !== active.lastCol) {
        const line = bresenhamLine(active.lastRow, active.lastCol, row, col);
        active.lastRow = row;
        active.lastCol = col;
        onPaintCells(line, false);
      }
      return;
    }

    if (e.pointerType !== "mouse") return;
    const cell = cellFromClient(e.clientX, e.clientY);
    setHoveredCell(cell);
  };

  const endStroke = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = strokeRef.current;
    if (!active || e.pointerId !== active.pointerId) return;
    strokeRef.current = null;
    if (e.pointerType !== "mouse") setHoveredCell(null);
    onStrokeEnd();
  };

  return (
    <div
      className="inline-block p-4 bg-[#161b22] border border-[#30363d] rounded-xl shadow-2xl overflow-x-auto max-w-full"
      onPointerLeave={() => {
        if (!strokeRef.current) setHoveredCell(null);
      }}
    >
      {/* Month Labels */}
      <div className="flex text-[11px] text-[#8b949e] mb-1 pl-8 font-mono">
        {MONTHS.map((m, idx) => (
          <span key={idx} className="w-[49px] text-left">
            {m}
          </span>
        ))}
      </div>

      <div className="flex gap-2">
        {/* Day of Week Labels */}
        <div className="flex flex-col justify-between text-[10px] text-[#8b949e] font-mono py-[2px] pr-1 w-6">
          {DAYS.map((d, idx) => (
            <span key={idx} className="h-[12px] leading-[12px]">
              {d}
            </span>
          ))}
        </div>

        {/* 7 x 52 Matrix Grid */}
        <div
          ref={matrixRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          onLostPointerCapture={endStroke}
          className="grid grid-flow-col grid-rows-7 gap-[3px] touch-none select-none cursor-crosshair"
        >
          {Array.from({ length: 52 }).map((_, col) =>
            Array.from({ length: 7 }).map((_, row) => {
              const level = grid[row]?.[col] ?? 0;
              const isHovered = hoveredCell?.row === row && hoveredCell?.col === col;
              return (
                <div
                  key={`${row}-${col}`}
                  className={`w-[12px] h-[12px] rounded-[2.5px] border ${
                    SHADE_CLASSES[level]
                  } ${isHovered ? "scale-125 z-10 !border-white ring-2 ring-white/30" : ""}`}
                />
              );
            })
          )}
        </div>
      </div>

      {/* Footer Info */}
      <div className="flex justify-between items-center mt-3 pt-2 border-t border-[#30363d]/50 text-[11px] text-[#8b949e] font-mono">
        <div>
          {hoveredCell ? (
            <span>
              Week <strong className="text-white">{hoveredCell.col + 1}</strong>,{" "}
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][hoveredCell.row]} • Shade Level:{" "}
              <strong className="text-[#39d353]">{grid[hoveredCell.row]?.[hoveredCell.col] ?? 0}</strong>
            </span>
          ) : (
            <span>Click or drag over grid to draw</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((lvl) => (
            <div
              key={lvl}
              className={`w-[10px] h-[10px] rounded-[2px] border ${SHADE_CLASSES[lvl]}`}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
