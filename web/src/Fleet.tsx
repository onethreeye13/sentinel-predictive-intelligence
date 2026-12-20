import { useEffect, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  TriangleAlert,
  Boxes,
  Play,
  Pause,
  RotateCcw,
  Search,
  ListFilter,
} from "lucide-react";
import {
  units,
  meta,
  eng,
  last,
  avg,
  num,
  risk,
  c,
  colors,
  Unit,
} from "./data";
import { Panel, Chart, Select, Spark } from "./ui";
import { Engine } from "./Engine";
export type Context = {
  u: Unit;
  model: string;
  pick: (id: number) => void;
  go: (p: number) => void;
};
export function UnitSelect({ u, pick }: Pick<Context, "u" | "pick">) {
  return (
    <Select
      label="Engine"
      value={u.id}
      options={units.map((s) => [s.id, eng(s.id)])}
      change={(v) => pick(+v)}
    />
  );
}
export function Badge({ v }: { v: number }) {
  return (
    <span className={"badge " + risk(v)}>
      <i />
      {risk(v)}
    </span>
  );
}
function Metrics({ model }: { model: string }) {
  const predictions = units.map((b) => last(b.pred[model]));
  const counts = Object.keys(colors).map(
    (k) => predictions.filter((v) => risk(v) === k).length,
  );
  const alerts = units.filter((b) => last(b.scores)[3] >= 0.99).length;
  const cards = [
    {
      label: "Monitored engines",
      value: units.length,
      icon: Boxes,
      color: c[0],
      help: "Official test fleet",
      series: units.map((b) => b.cycles),
    },
    {
      label: "Mean remaining life",
      value: num(avg(predictions)),
      icon: Clock3,
      color: c[3],
      help: "Cycles per engine",
      series: predictions,
    },
    {
      label: "Priority engines",
      value: counts[2],
      icon: TriangleAlert,
      color: c[4],
      help: "30 cycles or less",
      series: predictions.filter((v) => v <= 30),
    },
    {
      label: "Anomaly alerts",
      value: alerts,
      icon: Activity,
      color: c[2],
      help: "Autoencoder ≥ P99",
      series: units.map((b) => last(b.scores)[7]),
    },
  ];
  return (
    <div className="metrics">
      {cards.map(({ label, value, icon: Icon, color, help, series }) => (
        <section key={label} className="panel metric">
          <div className="row">
            <Icon size={17} color={color} />
            {label}
          </div>
          <strong>{value}</strong>
          <small>{help}</small>
          <div
            className="tinybars"
            title={
              label +
              " · " +
              (label === "Monitored engines"
                ? "Cycle counts"
                : label === "Anomaly alerts"
                  ? "Reconstruction errors"
                  : "RUL") +
              " by engine group in ID order"
            }
          >
            {Array.from({ length: 16 }, (_, i) => {
              const v = series.filter(
                (_, j) => Math.floor((j * 16) / series.length) === i,
              );
              return (
                <i
                  key={i}
                  style={{
                    background: color,
                    height: v.length
                      ? Math.max(
                          3,
                          (98 * avg(v)) / (Math.max(...series) || 1),
                        ) + "%"
                      : "0%",
                    opacity: 0.32 + (0.6 * i) / 15,
                  }}
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
function Replay(props: Context) {
  const { u, model, go } = props;
  const [step, S] = useState(u.cycles),
    [playing, P] = useState(false),
    [interval, I] = useState(true);
  useEffect(() => {
    if (!playing) return;
    if (step >= u.cycles) {
      P(false);
      return;
    }
    const id = setTimeout(() => S(step + 1), 90);
    return () => clearTimeout(id);
  }, [playing, step, u]);
  const pred = u.pred[model].slice(0, step),
    v = last(pred),
    q = meta.models[model].test.radius;
  return (
    <div className="grid replay">
      <Panel title="Remaining useful life" extra={<UnitSelect {...props} />}>
        <Chart
          lines={[{ name: model + " prediction", values: pred }]}
          radius={interval ? q : undefined}
          height={203}
          domain={u.cycles}
          floor={0}
          ceil={Math.ceil((meta.config.cap + (interval ? q : 0)) / 20) * 20}
        />
        <div className="transport">
          <button
            className="primary"
            onClick={() => {
              if (step === u.cycles) S(1);
              P(!playing);
            }}
          >
            {playing ? (
              <Pause size={14} fill="currentColor" />
            ) : (
              <Play size={14} fill="currentColor" />
            )}
            {playing ? "Pause" : step === u.cycles ? "Replay" : "Play"}
          </button>
          <button
            className="plain"
            aria-label="Reset to first cycle"
            onClick={() => {
              P(false);
              S(1);
            }}
          >
            <RotateCcw size={15} />
          </button>
          <input
            aria-label="Replay cycle"
            type="range"
            min="1"
            max={u.cycles}
            value={step}
            onChange={(e) => {
              P(false);
              S(+e.target.value);
            }}
          />
          <span>
            Cycle <b>{step}</b> / {u.cycles}
          </span>
        </div>
        <div className="spread replayfoot">
          <span>
            {step < meta.config.window
              ? "Warm-up · first reading padded"
              : "Historical replay · precomputed"}
          </span>
          <label>
            <input
              type="checkbox"
              checked={interval}
              onChange={() => I(!interval)}
            />{" "}
            Interval
          </label>
        </div>
      </Panel>
      <Panel
        cls="detail"
        title={
          <span className="row">
            {eng(u.id)} <Badge v={v} />
          </span>
        }
        extra={
          <button
            aria-label="Inspect sensors"
            title="Inspect sensors"
            className="plain"
            onClick={() => go(1)}
          >
            <ArrowUpRight size={18} />
          </button>
        }
      >
        <div className="blueprint">
          <Engine />
          <div className="figure">
            TURBOFAN &nbsp; / &nbsp; {meta.config.subset}
          </div>
        </div>
        <div className="detailnums">
          <div>
            Predicted RUL
            <strong>
              {num(v)} <small>cycles</small>
            </strong>
          </div>
          <div>
            90% interval
            <strong>
              {num(Math.max(0, v - q), 0)} – {num(v + q, 0)}
            </strong>
          </div>
        </div>
        <div className="spread subline">
          <span>Sensor 11 · observed</span>
          <b>{u.raw[step - 1][meta.sensors.indexOf("s11")] ?? "—"}</b>
        </div>
      </Panel>
    </div>
  );
}
function FleetTable(props: Context) {
  const { model, u, pick } = props;
  const [filter, F] = useState("All statuses"),
    [search, Q] = useState(""),
    [page, P] = useState(0),
    [sort, T] = useState("RUL ↑");
  const score = (s: Unit) => last(s.pred[model]);
  const group = units
    .filter(
      (b) =>
        (filter === "All statuses" || risk(score(b)) === filter) &&
        eng(b.id).toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "Engine ID"
        ? a.id - b.id
        : sort === "RUL ↑"
          ? score(a) - score(b)
          : score(b) - score(a),
    );
  const pages = Math.max(1, Math.ceil(group.length / 8)),
    pageNo = Math.min(pages - 1, page);
  return (
    <Panel
      title={
        <>
          Engine registry <span className="count">{group.length}</span>
        </>
      }
      extra={
        <div className="row wrap">
          <div className="search">
            <Search size={14} />
            <input
              type="search"
              aria-label="Search engines"
              placeholder="Search engine"
              value={search}
              onChange={(e) => {
                Q(e.target.value);
                P(0);
              }}
            />
          </div>
          <Select
            label="Filter status"
            value={filter}
            options={["All statuses", "Priority", "Watch", "Stable"]}
            change={(v) => {
              F(v);
              P(0);
            }}
          />
          <ListFilter size={15} />
          <Select
            label="Sort engines"
            value={sort}
            options={["RUL ↑", "RUL ↓", "Engine ID"]}
            change={(v) => {
              T(v);
              P(0);
            }}
          />
        </div>
      }
    >
      <div className="scroll flush">
        <table>
          <thead>
            <tr>
              {[
                "Engine ID",
                "Cycles",
                "Predicted RUL",
                "RUL history",
                "AE percentile",
                "Status",
                "",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {group.slice(pageNo * 8, pageNo * 8 + 8).map((b) => {
              const a = b.pred[model],
                v = last(a);
              return (
                <tr
                  className={"click " + (b === u ? "picked" : "")}
                  key={b.id}
                  onClick={() => {
                    pick(b.id);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <td>
                    <button className="plain engineId">{eng(b.id)}</button>
                  </td>
                  <td>{b.cycles}</td>
                  <td>{num(v)} cycles</td>
                  <td>
                    <Spark values={a} color={colors[risk(v)]} />
                  </td>
                  <td>{num(last(b.scores)[3] * 100)}%</td>
                  <td>
                    <Badge v={v} />
                  </td>
                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!group.length && (
          <p className="empty">
            No matching engines. Change the filter or search.
          </p>
        )}
      </div>
      <div className="spread pager">
        <span>
          Final observations · Priority ≤ 30 · Watch ≤ 60 · Stable &gt; 60
        </span>
        <div className="row">
          <button
            aria-label="Previous page"
            disabled={!pageNo}
            onClick={() => P(pageNo - 1)}
          >
            <ChevronLeft size={15} />
          </button>
          {pageNo + 1} / {pages}
          <button
            aria-label="Next page"
            disabled={pageNo + 1 >= pages}
            onClick={() => P(pageNo + 1)}
          >
            <ChevronRight size={15} />
          </button>
        </div>
      </div>
    </Panel>
  );
}
export default function Fleet(props: Context) {
  return (
    <>
      <Metrics model={props.model} />
      <Replay key={props.u.id} {...props} />
      <FleetTable {...props} />
      <Panel title="Fleet risk distribution">
        <div className="stack">
          {Object.entries(colors).map(([k, v]) => {
            const n = units.filter(
              (b) => risk(last(b.pred[props.model])) === k,
            ).length;
            return (
              <div
                key={k}
                style={{ width: (100 * n) / units.length + "%", background: v }}
              >
                {k} · {n}
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}
