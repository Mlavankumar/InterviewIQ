"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export interface TrendPoint {
  date: string;
  score: number;
  label: string;
}

/**
 * Overall score over completed interviews.
 *
 * One series, so there is no legend — the line is named once in the heading and
 * labelled directly at its final point. Grid and axes stay recessive; the only
 * saturated ink on the plot is the data. An equivalent table is available for
 * screen readers and for anyone who cannot separate the marks by colour.
 */
export function TrendChart({
  points, className, height = 190,
}: { points: TrendPoint[]; className?: string; height?: number }) {
  const [hover, setHover] = React.useState<number | null>(null);
  const [showTable, setShowTable] = React.useState(false);
  const svgRef = React.useRef<SVGSVGElement>(null);

  // A single point has no trend to draw; the caller shows a stat tile instead.
  if (points.length < 2) return null;

  const W = 640;
  const H = height;
  const PAD = { top: 16, right: 44, bottom: 26, left: 32 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (Math.max(0, Math.min(100, v)) / 100) * plotH;

  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.score).toFixed(1)}`).join(" ");
  const area = `${path} L${x(points.length - 1).toFixed(1)},${(PAD.top + plotH).toFixed(1)} L${x(0).toFixed(1)},${(PAD.top + plotH).toFixed(1)} Z`;

  const last = points[points.length - 1];
  const first = points[0];
  const delta = last.score - first.score;

  const band = (v: number) => (v >= 75 ? "good" : v >= 50 ? "warn" : "bad");
  const lineColor = `rgb(var(--chart-${band(last.score)}))`;

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    // Nearest point, so the hit target is far larger than the 8px marker.
    let best = 0;
    let bestD = Infinity;
    points.forEach((_, i) => {
      const d = Math.abs(x(i) - px);
      if (d < bestD) { bestD = d; best = i; }
    });
    setHover(best);
  }

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <div className={className}>
      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full touch-none"
          style={{ height }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={`Overall score across ${points.length} completed interviews, from ${first.score} to ${last.score} out of 100.`}
        >
          {/* Recessive gridlines at the band boundaries that actually mean something. */}
          {[0, 50, 75, 100].map((v) => (
            <g key={v}>
              <line
                x1={PAD.left} x2={PAD.left + plotW} y1={y(v)} y2={y(v)}
                stroke="rgb(var(--chart-grid))" strokeWidth="1"
                strokeDasharray={v === 50 || v === 75 ? "3 4" : undefined}
              />
              <text
                x={PAD.left - 8} y={y(v) + 3.5} textAnchor="end"
                className="fill-content-tertiary text-[10px]"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {v}
              </text>
            </g>
          ))}

          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.14" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#trend-fill)" />
          <path d={path} fill="none" stroke={lineColor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Crosshair */}
          {hover !== null && (
            <line
              x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH}
              stroke="rgb(var(--chart-line))" strokeWidth="1" strokeDasharray="3 3" opacity="0.5"
            />
          )}

          {/* Markers: 9px across, with a 2px surface ring so they stay separable
              where the line doubles back on itself. */}
          {points.map((p, i) => (
            <circle
              key={i}
              cx={x(i)} cy={y(p.score)} r={hover === i ? 5.5 : 4.5}
              fill={`rgb(var(--chart-${band(p.score)}))`}
              stroke="rgb(var(--surface))" strokeWidth="2"
            />
          ))}

          {/* Direct label on the final point — no legend needed for one series. */}
          <text
            x={x(points.length - 1) + 10} y={y(last.score) + 4}
            className="fill-content text-[11px] font-semibold"
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            {last.score}
          </text>

          <text x={PAD.left} y={H - 7} className="fill-content-tertiary text-[10px]">{fmtDate(first.date)}</text>
          <text x={PAD.left + plotW} y={H - 7} textAnchor="end" className="fill-content-tertiary text-[10px]">
            {fmtDate(last.date)}
          </text>
        </svg>

        {hover !== null && (
          <div
            className="pointer-events-none absolute z-10 w-max max-w-[15rem] -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 shadow-lg"
            style={{ left: `${(x(hover) / W) * 100}%`, top: 4 }}
            role="status"
          >
            <p className="tabular text-base font-bold text-content">{points[hover].score}<span className="text-sm font-normal text-content-tertiary"> / 100</span></p>
            <p className="mt-0.5 text-sm text-content-secondary">{points[hover].label}</p>
            <p className="text-sm text-content-tertiary">{fmtDate(points[hover].date)}</p>
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="text-sm text-content-secondary">
          {delta === 0 ? (
            "No change since your first interview."
          ) : (
            <>
              <span className={cn("font-semibold", delta > 0 ? "text-chart-good" : "text-chart-bad")}>
                {delta > 0 ? "+" : ""}{delta}
              </span>{" "}
              since your first interview
            </>
          )}
        </p>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          aria-expanded={showTable}
          className="rounded-md px-2 py-1 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content"
        >
          {showTable ? "Hide table" : "View as table"}
        </button>
      </div>

      {showTable && (
        <div className="mt-3 overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-left text-base">
            <caption className="sr-only">Overall score for each completed interview</caption>
            <thead className="bg-surface-sunken/60 text-sm text-content-secondary">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">Date</th>
                <th scope="col" className="px-3 py-2 font-semibold">Interview</th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {points.map((p, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap px-3 py-2 text-content-secondary">{fmtDate(p.date)}</td>
                  <td className="px-3 py-2 text-content">{p.label}</td>
                  <td className="tabular px-3 py-2 text-right font-semibold text-content">{p.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
