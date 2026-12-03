"use client";

import { useEffect, useRef, useState } from "react";
import { rs } from "@/store/data";

type D = { week: string; v: number };

/** Single-series bar chart: one hue, 4px rounded tops on a zero baseline, hover/focus tooltip, table view. */
export default function ProfitChart({ data, title }: { data: D[]; title: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const ref = useRef<HTMLElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 230, L = 40, R = 8, T = 14, B = 28;
  const top = Math.ceil(Math.max(...data.map((d) => d.v)) / 2000) * 2000;
  const ticks = Array.from({ length: top / 2000 + 1 }, (_, i) => i * 2000);
  const band = (W - L - R) / data.length;
  const bw = Math.min(34, band * 0.5);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const x = (i: number) => L + band * i + band / 2;
  const every = band < 48 ? 2 : 1; // thin out week labels when bars are close

  const bar = (i: number, v: number) => {
    const x0 = x(i) - bw / 2, y0 = y(v), y1 = y(0), r = Math.min(4, (y1 - y0) / 2);
    return `M${x0},${y1}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${y1}Z`;
  };

  return (
    <figure className="d-chart" style={{ margin: 0 }} ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`${title}. Highest week ${rs(Math.max(...data.map((d) => d.v)))}.`} onMouseLeave={() => setHi(null)}>
        <g className="grid">{ticks.map((t) => <line key={t} x1={L} x2={W - R} y1={y(t)} y2={y(t)} />)}</g>
        <g className="axis">
          {ticks.map((t) => <text key={t} x={L - 8} y={y(t) + 4} textAnchor="end">{t === 0 ? "0" : `${t / 1000}k`}</text>)}
          {data.map((d, i) => ((data.length - 1 - i) % every === 0 ? <text key={d.week} x={x(i)} y={H - 8} textAnchor="middle">{d.week}</text> : null))}
        </g>
        {data.map((d, i) => (
          <g key={d.week}>
            <rect
              className="hit"
              x={L + band * i} y={T} width={band} height={H - T - B}
              tabIndex={0}
              aria-label={`Week of ${d.week}: ${rs(d.v)} profit`}
              onMouseEnter={() => setHi(i)} onFocus={() => setHi(i)} onBlur={() => setHi(null)}
            />
            <path className={`bar${i === data.length - 1 ? " bar--last" : ""}`} d={bar(i, d.v)} style={hi === i ? { fill: "var(--orange)" } : undefined} />
          </g>
        ))}
      </svg>
      {hi !== null && (
        <div className="d-tip" style={{ left: `${(x(hi) / W) * 100}%`, top: `${(y(data[hi].v) / H) * 100}%` }} role="status">
          Week of {data[hi].week} · <b>{rs(data[hi].v)}</b>
        </div>
      )}
      <details>
        <summary>Show as table</summary>
        <table className="d-table">
          <thead><tr><th>Week of</th><th className="num">Profit</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.week}><td>{d.week}</td><td className="num">{rs(d.v)}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
