import { useState } from "react";
import type { TimelinePoint } from "../types";

interface EngagementChartProps {
  timeline: TimelinePoint[];
  height?: number;
  showSecondary?: boolean;
}

export function EngagementChart({
  timeline,
  height = 240,
  showSecondary = true,
}: EngagementChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [visibleSeries, setVisibleSeries] = useState({
    composite: true,
    visual: showSecondary,
    audio: showSecondary,
    interaction: false,
  });

  if (timeline.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center border border-[#E2E8F0] bg-[#FFFFFF] text-sm text-[#64748B]">
        No timeline data recorded yet.
      </div>
    );
  }

  const width = 760;
  const padLeft = 40;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const getX = (index: number) =>
    timeline.length === 1
      ? padLeft + innerW / 2
      : padLeft + (index / (timeline.length - 1)) * innerW;

  const getY = (val: number) => padTop + innerH - (Math.min(100, Math.max(0, val)) / 100) * innerH;

  const buildPath = (key: "composite" | "visual" | "audio" | "interaction") =>
    timeline
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${getX(i).toFixed(1)} ${getY(pt[key]).toFixed(1)}`)
      .join(" ");

  const compositeArea =
    timeline.length > 1
      ? `${buildPath("composite")} L ${getX(timeline.length - 1).toFixed(1)} ${(
          padTop + innerH
        ).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : "";

  const activePoint = hoveredIdx !== null ? timeline[hoveredIdx] : null;
  const lowestIdx = timeline.reduce(
    (best, pt, idx, arr) => (pt.composite < arr[best].composite ? idx : best),
    0,
  );

  return (
    <div className="w-full">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: "composite" as const, label: "Composite", swatch: "#0F4C81" },
            { key: "visual" as const, label: "Visual", swatch: "#0284C7" },
            { key: "audio" as const, label: "Acoustic", swatch: "#059669" },
            { key: "interaction" as const, label: "Interaction", swatch: "#D97706" },
          ].map((item) => {
            const active = visibleSeries[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setVisibleSeries((prev) => ({ ...prev, [item.key]: !prev[item.key] }))
                }
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-[#CBD5E1] bg-[#FFFFFF] text-[#0F172A]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <span
                  className="inline-block h-2 w-2 shrink-0"
                  style={{ backgroundColor: active ? item.swatch : "#CBD5E1" }}
                  aria-hidden="true"
                />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="font-mono text-xs text-[#64748B] tabular-nums">
          {activePoint ? (
            <span>
              {activePoint.label} · {activePoint.phase} · Composite{" "}
              <strong className="font-semibold text-[#0F172A]">{activePoint.composite}</strong>
              {" / "}V {activePoint.visual} · A {activePoint.audio} · I {activePoint.interaction}
            </span>
          ) : (
            <span>
              Lowest window: {timeline[lowestIdx].label} ({timeline[lowestIdx].composite})
            </span>
          )}
        </div>
      </div>

      <div className="relative overflow-hidden border border-[#E2E8F0] bg-[#FFFFFF] p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label="Classroom engagement score over session timeline"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal reference lines */}
          {[0, 25, 50, 75, 100].map((tick) => (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={getY(tick)}
                y2={getY(tick)}
                stroke={tick === 50 ? "#CBD5E1" : "#F1F5F9"}
                strokeWidth="1"
                strokeDasharray={tick === 50 ? "4 4" : undefined}
              />
              <text
                x={padLeft - 8}
                y={getY(tick) + 4}
                textAnchor="end"
                className="fill-[#64748B] font-mono text-[10px]"
              >
                {tick}
              </text>
            </g>
          ))}

          {/* Attention dip threshold band */}
          {compositeArea && visibleSeries.composite && (
            <path d={compositeArea} fill="#0F4C81" fillOpacity="0.06" />
          )}

          {visibleSeries.visual && (
            <path
              d={buildPath("visual")}
              fill="none"
              stroke="#0284C7"
              strokeWidth="1.5"
              strokeDasharray="4 3"
              opacity="0.85"
            />
          )}
          {visibleSeries.audio && (
            <path
              d={buildPath("audio")}
              fill="none"
              stroke="#059669"
              strokeWidth="1.5"
              opacity="0.85"
            />
          )}
          {visibleSeries.interaction && (
            <path
              d={buildPath("interaction")}
              fill="none"
              stroke="#D97706"
              strokeWidth="1.5"
              strokeDasharray="2 2"
              opacity="0.85"
            />
          )}
          {visibleSeries.composite && (
            <path
              d={buildPath("composite")}
              fill="none"
              stroke="#0F4C81"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          )}

          {/* Hover vertical guide */}
          {hoveredIdx !== null && (
            <line
              x1={getX(hoveredIdx)}
              x2={getX(hoveredIdx)}
              y1={padTop}
              y2={padTop + innerH}
              stroke="#94A3B8"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
          )}

          {/* Data nodes + hit zones */}
          {timeline.map((pt, i) => {
            const x = getX(i);
            const y = getY(pt.composite);
            const isDip = i === lowestIdx && pt.composite < 60;
            const isHovered = hoveredIdx === i;
            const hitW = timeline.length > 1 ? innerW / (timeline.length - 1) : innerW;
            return (
              <g
                key={pt.label}
                onMouseEnter={() => setHoveredIdx(i)}
                className="cursor-crosshair"
              >
                <rect
                  x={x - hitW / 2}
                  y={padTop}
                  width={hitW}
                  height={innerH + padBottom}
                  fill="transparent"
                />
                {visibleSeries.composite && (
                  <circle
                    cx={x}
                    cy={y}
                    r={isHovered ? 5 : isDip ? 4.5 : 3}
                    fill={isDip ? "#D97706" : "#0F4C81"}
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                )}
                <text
                  x={x}
                  y={height - 14}
                  textAnchor="middle"
                  className={`font-mono text-[10px] ${
                    isHovered ? "fill-[#0F172A] font-semibold" : "fill-[#64748B]"
                  }`}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
