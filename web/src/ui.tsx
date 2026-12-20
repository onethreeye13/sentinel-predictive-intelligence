import { useId, useState, useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { num, c, avg } from "./data";
export function Panel({
  title,
  extra,
  children,
  cls = "",
}: {
  title?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  cls?: string;
}) {
  return (
    <section className={"panel " + cls}>
      {(title || extra) && (
        <div className="ph">
          <h2>{title}</h2>
          {extra}
        </div>
      )}
      {children}
    </section>
  );
}
export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>;
}
export function Select({
  label,
  value,
  options,
  change,
}: {
  label: string;
  value: string | number;
  options: (string | number | [string | number, string])[];
  change: (v: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {options.map((o) =>
        Array.isArray(o) ? (
          <option value={o[0]} key={o[0]}>
            {o[1]}
          </option>
        ) : (
          <option key={o}>{o}</option>
        ),
      )}
    </select>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function NumberBox({
  value,
  change,
  min = 0,
  max = 1000000,
  step = 1,
}: {
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [v, set] = useState(String(value));
  useEffect(() => set(String(value)), [value]);
  return (
    <input
      type="number"
      min={min}
      max={max}
      step={step}
      value={v}
      onChange={(e) => {
        const t = e.target.value;
        set(t);
        if (t && +t >= min && +t <= max && (step !== 1 || Number.isInteger(+t)))
          change(+t);
      }}
      onBlur={() => set(String(value))}
    />
  );
}
export function Spark({
  values,
  color = c[0],
}: {
  values: number[];
  color?: string;
}) {
  const lo = Math.min(...values),
    span = Math.max(...values) - lo || 1;
  return (
    <svg className="spark" viewBox="0 0 110 29" aria-hidden>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.7"
        strokeLinejoin="round"
        points={values
          .map((v, i) =>
            [
              (i * 108) / (values.length - 1 || 1),
              26 - (23 * (v - lo)) / span,
            ].join(","),
          )
          .join(" ")}
      />
    </svg>
  );
}
type Line = { name: string; values: number[]; color?: string; dash?: boolean };
export function Chart({
  lines,
  height = 230,
  radius,
  domain,
  xName = "Cycle",
  origin = 1,
  floor,
  ceil,
  shade = true,
}: {
  lines: Line[];
  height?: number;
  radius?: number;
  domain?: number;
  xName?: string;
  origin?: number;
  floor?: number;
  ceil?: number;
  shade?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null),
    id = "a" + useId().replace(/\W/g, "");
  const [w, setW] = useState(580),
    [hover, H] = useState<number | null>(null);
  useEffect(() => {
    const o = new ResizeObserver((e) =>
      setW(Math.max(160, e[0].contentRect.width)),
    );
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  const a = lines[0].values,
    N = domain || Math.max(...lines.map((l) => l.values.length), 2),
    all = lines.flatMap((l) => l.values);
  const bottom = height - 26,
    pad = 51,
    r = w - 16,
    lo = floor ?? Math.min(...all),
    top = ceil ?? Math.max(...all),
    hi = top === lo ? top + 1 : top,
    span = hi - lo;
  const x = (i: number) => pad + ((r - pad) * i) / Math.max(N - 1, 1),
    y = (v: number) => bottom - ((bottom - 14) * (v - lo)) / span;
  const pts = (vs: number[], off = 0) =>
    vs.map((v, i) => x(i) + "," + y(Math.max(lo, Math.min(hi, v + off))));
  const color = lines[0].color || c[0];
  const k = hover === null ? null : Math.min(hover, N - 1);
  const nt = Math.min(w < 420 ? 3 : 5, N - 1);
  const pick = (i: number) => H(Math.max(0, Math.min(N - 1, i)));
  return (
    <div className="chart" ref={ref}>
      <div className="legend">
        {lines.map((l, i) => (
          <span key={i}>
            <i style={{ background: l.color || c[i] }} />
            {l.name}
          </span>
        ))}
        {radius !== undefined && (
          <span>
            <i className="band" />
            90% interval
          </span>
        )}
      </div>
      <svg
        role="img"
        aria-label={lines.map((l) => l.name).join(" and ") + " by " + xName}
        width="100%"
        height={height}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key.startsWith("Arrow")) {
            e.preventDefault();
            pick((k ?? 0) + (e.key === "ArrowLeft" ? -1 : 1));
          }
        }}
        onPointerMove={(e) =>
          pick(
            Math.round(
              ((e.clientX -
                e.currentTarget.getBoundingClientRect().left -
                pad) /
                (r - pad)) *
                (N - 1),
            ),
          )
        }
        onPointerLeave={() => H(null)}
        onBlur={() => H(null)}
      >
        <defs>
          <linearGradient id={id} x2="0" y2="1">
            <stop stopColor={color} stopOpacity=".24" />
            <stop offset="1" stopColor={color} stopOpacity=".01" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line
              x1={pad}
              x2={r}
              y1={14 + ((bottom - 14) * i) / 4}
              y2={14 + ((bottom - 14) * i) / 4}
              stroke="#323647"
              strokeDasharray="3 4"
            />
            <text
              x={pad - 11}
              y={18 + ((bottom - 14) * i) / 4}
              textAnchor="end"
            >
              {
                +(hi - (span * i) / 4).toFixed(
                  span < 0.01 ? 5 : span < 1 ? 3 : span < 10 ? 2 : 1,
                )
              }
            </text>
          </g>
        ))}
        {Array.from({ length: nt + 1 }, (_, j) =>
          Math.round((j * (N - 1)) / nt),
        ).map((i) => (
          <text key={i} x={x(i)} y={height - 4} textAnchor="middle">
            {i + origin}
          </text>
        ))}
        {radius !== undefined && (
          <polygon
            points={[...pts(a, radius), ...pts(a, -radius).reverse()].join(" ")}
            fill={color}
            opacity=".13"
          />
        )}
        {a.length > 0 && shade && (
          <polygon
            fill={"url(#" + id + ")"}
            points={[
              pad + "," + bottom,
              ...pts(a),
              x(a.length - 1) + "," + bottom,
            ].join(" ")}
          />
        )}
        {lines.map(({ values, color, dash }, i) => (
          <g key={i}>
            <polyline
              points={pts(values).join(" ")}
              fill="none"
              stroke={color || c[i]}
              strokeWidth={i ? 1.6 : 2.2}
              strokeDasharray={dash ? "5 4" : ""}
              strokeLinejoin="round"
            />
            {values.length > 0 && (
              <circle
                cx={x(values.length - 1)}
                cy={y(values[values.length - 1])}
                r="4"
                stroke="#141523"
                strokeWidth="1.5"
                fill={color || c[i]}
              />
            )}
          </g>
        ))}
        {k !== null && (
          <line
            x1={x(k)}
            x2={x(k)}
            y1={10}
            y2={bottom}
            stroke="#a5adc2"
            strokeDasharray="4 4"
          />
        )}
      </svg>
      {k !== null && (
        <div
          className="tooltip"
          style={{ left: Math.max(0, Math.min(x(k) + 8, w - 166)) }}
        >
          {xName} {k + origin}
          {lines.map((l, i) => (
            <div key={i} style={{ color: l.color || c[i] }}>
              {l.name}{" "}
              {l.values[k] === undefined
                ? "—"
                : num(l.values[k], span < 1 ? 5 : 2)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Scatter({
  pairs,
  identity = false,
  path = false,
}: {
  pairs: number[][];
  identity?: boolean;
  path?: boolean;
}) {
  let xs = pairs.map((v) => v[0]),
    ys = pairs.map((v) => v[1]);
  let x0 = identity ? 0 : Math.min(...xs),
    y0 = identity ? 0 : Math.min(...ys),
    x1 = identity ? Math.max(...xs, ...ys) : Math.max(...xs),
    y1 = identity ? x1 : Math.max(...ys);
  const X = (v: number) => 42 + (372 * (v - x0)) / (x1 - x0 || 1),
    Y = (v: number) => 200 - (180 * (v - y0)) / (y1 - y0 || 1);
  return (
    <svg
      className="scatter"
      viewBox="0 0 440 232"
      role="img"
      aria-label={
        identity ? "Actual versus predicted cycles" : "PCA trajectory"
      }
    >
      {[0, 0.25, 0.5, 0.75, 1].map((i) => (
        <g key={i}>
          <path
            d={`M42 ${200 - 180 * i}h372M${42 + 372 * i} 20v180`}
            stroke="#2a3043"
          />
          <text x={42 + 372 * i} y="221" textAnchor="middle">
            {num(x0 + i * (x1 - x0))}
          </text>
          <text x="34" y={204 - 180 * i} textAnchor="end">
            {num(y0 + i * (y1 - y0))}
          </text>
        </g>
      ))}
      {identity && (
        <path d="M42 200L414 20" stroke={c[1]} strokeDasharray="4 4" />
      )}
      {path && (
        <polyline
          fill="none"
          stroke="#8a80d2"
          opacity=".6"
          points={pairs.map(([a, b]) => [X(a), Y(b)].join(",")).join(" ")}
        />
      )}
      {pairs.map(([a, b], i) => (
        <circle
          key={i}
          cx={X(a)}
          cy={Y(b)}
          r={path ? 2.7 : 3.2}
          fill={path && i > pairs.length * 0.67 ? c[1] : c[0]}
          opacity=".85"
        >
          <title>
            {identity ? "Engine" : "Cycle"} {i + 1} · {num(a)}, {num(b)}
          </title>
        </circle>
      ))}
    </svg>
  );
}
export function Histogram({ values }: { values: number[] }) {
  const min = Math.min(...values),
    max = Math.max(...values),
    h = (max - min || 1) / 16;
  const bins = Array.from({ length: 16 }, () => 0);
  values.forEach((v) => bins[Math.min(15, Math.floor((v - min) / h))]++);
  return (
    <>
      <div className="hist">
        {bins.map((n, i) => (
          <div
            style={{ height: (100 * n) / Math.max(...bins) + "%" }}
            title={
              num(min + h * i, 2) +
              " – " +
              num(min + h * (i + 1), 2) +
              " · " +
              n
            }
            key={i}
          />
        ))}
      </div>
      <div className="spread muted">
        <span>{num(min, 2)}</span>Mean {num(avg(values), 2)}
        <span>{num(max, 2)}</span>
      </div>
    </>
  );
}
