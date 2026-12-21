import comparisons from "./comparisons.json";
import { useState } from "react";
import { Download } from "lucide-react";
import {
  data,
  eng,
  units,
  meta,
  keys,
  num,
  avg,
  last,
  sd,
  c,
  modelName,
  modelCsv,
  methods,
  csv,
} from "./data";
import { Context, UnitSelect } from "./Fleet";
import { Field, Histogram, Panel, Select, Chart, Note, Scatter } from "./ui";
const sensors = meta.sensors;
const sensorOpts = sensors.map(
  (s, i) => [i, s.toUpperCase()] as [number, string],
);
const corr = (a: number[], b: number[]) => {
  const m = avg(a),
    n = avg(b),
    d = sd(a) * sd(b);
  return d ? avg(a.map((v, i) => (v - m) * (b[i] - n))) / d : NaN;
};
function Heat({
  rows,
  cols,
  labels,
}: {
  rows: number[][];
  cols: string[];
  labels: string[];
}) {
  const max = Math.max(
    0.00001,
    ...rows.flat().filter(Number.isFinite).map(Math.abs),
  );
  return (
    <div className="scroll">
      <table className="heat">
        <thead>
          <tr>
            <th />
            {cols.map((n) => (
              <th key={n}>{n}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th>{labels[i]}</th>
              {r.map((v, j) => (
                <td
                  key={j}
                  style={{
                    background: Number.isFinite(v)
                      ? "rgba(" +
                        (v >= 0 ? "60,129,255," : "30,176,161,") +
                        (0.48 * Math.abs(v)) / max +
                        ")"
                      : "",
                  }}
                  title={labels[i] + " / " + cols[j] + " · " + v}
                >
                  {Number.isFinite(v) ? num(v, 2) : "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Sensors(props: Context) {
  const { u } = props,
    [s, S] = useState(6),
    [second, T] = useState(2),
    [other, O] = useState(0),
    [windowSize, W] = useState(10),
    [op, A] = useState(0);
  const a = u.raw.map((r) => r[s]),
    cols = sensors.map((_, i) => u.raw.map((row) => row[i])),
    win = a.map((_, i) => a.slice(Math.max(0, i - windowSize + 1), i + 1));
  const b = units.find((b) => b.id === other);
  return (
    <>
      <div className="row wrap">
        <UnitSelect {...props} />
        <Field label="Sensor">
          <Select
            value={s}
            options={sensorOpts}
            label="Sensor"
            change={(v) => S(+v)}
          />
        </Field>
        <Field label="Rolling cycles">
          <Select
            value={windowSize}
            options={[5, 10, 20, 30]}
            label="Rolling cycles"
            change={(v) => W(+v)}
          />
        </Field>
        <Field label="Compare engine">
          <Select
            label="Compare engine"
            value={other}
            options={[
              [0, "Off"],
              ...units
                .filter((x) => x !== u)
                .map((x) => [x.id, eng(x.id)] as [number, string]),
            ]}
            change={(v) => O(+v)}
          />
        </Field>
        <button
          onClick={() =>
            csv(eng(u.id) + "-sensors", [
              ["cycle", "op1", "op2", "op3", ...sensors],
              ...u.raw.map((x, i) => [i + 1, ...u.ops[i], ...x]),
            ])
          }
        >
          <Download /> Sensor CSV
        </button>
      </div>
      <Panel
        title="Observed sensor readings"
        extra={<span className="muted">Original units · cycle</span>}
      >
        <Chart
          lines={[
            { name: eng(u.id) + " / " + sensors[s], values: a },
            { name: "Rolling mean", values: win.map(avg) },
            ...(b ? [{ name: eng(b.id), values: b.raw.map((r) => r[s]) }] : []),
          ]}
        />
      </Panel>
      <div className="grid">
        <Panel title="Rolling standard deviation">
          <Chart
            height={185}
            lines={[{ name: "Population SD", values: win.map(sd) }]}
          />
        </Panel>
        <Panel title="Reading distribution">
          <Histogram values={a} />
        </Panel>
      </div>
      <div className="grid">
        <Panel
          title="Channel comparison"
          extra={
            <Select
              label="Second sensor"
              options={sensorOpts}
              value={second}
              change={(v) => T(+v)}
            />
          }
        >
          <Chart
            lines={[s, second].map((i) => ({
              name: sensors[i] + " · z",
              values: u.z.map((r) => r[i]),
            }))}
            shade={false}
          />
        </Panel>
        <Panel
          title="Operating settings"
          extra={
            <Select
              label="Setting"
              value={op}
              options={[
                [0, "Setting 1"],
                [1, "Setting 2"],
                [2, "Setting 3"],
              ]}
              change={(v) => A(+v)}
            />
          }
        >
          <Chart
            lines={[
              {
                name: "Observed",
                values: u.ops.map((r) => r[op]),
                color: c[1],
              },
            ]}
          />
        </Panel>
      </div>
      <Panel
        title="Sensor correlation"
        extra={<span className="muted">Pearson r · {eng(u.id)}</span>}
      >
        <Heat
          rows={cols.map((a) => cols.map((b) => corr(a, b)))}
          cols={sensors}
          labels={sensors}
        />
        <Note>
          Blue means positive association, teal negative. A constant signal has
          undefined correlation. Predictive relevance and physical causes
          require separate evidence.
        </Note>
      </Panel>
      <Panel title="Principal component trajectory">
        <Scatter pairs={u.pca} path />
        <Note>
          Training-fitted PC1 (horizontal) and PC2 (vertical) capture{" "}
          {num(100 * avg(meta.variance) * 2)}% of fit-set variance together.
          Teal marks the last third of the observed path.
        </Note>
      </Panel>
    </>
  );
}
export function Anomaly(props: Context) {
  const { u } = props,
    [method, M] = useState(3),
    [threshold, T] = useState(99);
  const ranks = u.scores.map((r) => 100 * r[method]),
    ref = meta.reference;
  const z = last(u.z).map((v, i) => Math.abs((v - ref.mean[i]) / ref.std[i]));
  return (
    <>
      <div className="row wrap">
        <UnitSelect {...props} />
        <Select
          label="Detection method"
          value={method}
          options={methods.map((m, i) => [i, m])}
          change={(v) => M(+v)}
        />
        <label className="row">
          Threshold{" "}
          <input
            aria-label="Anomaly threshold"
            type="range"
            min={90}
            max={100}
            step=".1"
            value={threshold}
            onChange={(e) => T(+e.target.value)}
          />{" "}
          P{threshold}
        </label>
      </div>
      <Panel
        title="Reference percentile"
        extra={
          <span className="tag">
            {ranks.filter((v) => v >= threshold).length} / {u.cycles} cycles
            flagged
          </span>
        }
      >
        <Chart
          floor={0}
          ceil={100}
          lines={[
            { name: methods[method], values: ranks },
            {
              name: "Threshold",
              values: ranks.map(() => threshold),
              color: c[4],
              dash: true,
            },
          ]}
        />
        <Note>
          Percentile among the first 30 cycles of each fit engine. These alerts
          measure unusual readings, not verified faults. There are no
          point-level fault labels.
        </Note>
      </Panel>
      <div className="grid">
        <Panel
          title={method > 1 ? "Reconstruction error" : "Raw detector score"}
        >
          <Chart
            lines={[
              {
                name: method > 1 ? "Mean squared error" : methods[method],
                values: u.scores.map((r) => r[method + 4]),
                color: c[2],
              },
            ]}
          />
        </Panel>
        <Panel title="Detector comparison">
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>Latest</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {methods.map((m, i) => (
                <tr key={m}>
                  <td>{m}</td>
                  <td>{num(last(u.scores)[i] * 100, 2)}%</td>
                  <td>
                    {u.scores.filter((r) => r[i] * 100 >= threshold).length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
      <Panel title="Sensor alerts · last observation">
        <Bars vals={z} />
        <Note>
          Absolute z-scores relative to the early-cycle reference. Values beyond
          3 indicate larger deviations from that reference.
        </Note>
      </Panel>
    </>
  );
}
function Bars({ vals }: { vals: number[] }) {
  const v = Math.max(...vals.map(Math.abs), 1e-6);
  return (
    <div className="bars">
      {vals
        .map((x, i) => ({ x, i }))
        .sort((a, b) => Math.abs(b.x) - Math.abs(a.x))
        .map(({ x, i }) => (
          <div key={i}>
            <span>{sensors[i]}</span>
            <div>
              <b
                style={{
                  width: (100 * Math.abs(x)) / v + "%",
                  background: x < 0 ? c[1] : c[0],
                }}
              />
            </div>
            <b>{num(x, 2)}</b>
          </div>
        ))}
    </div>
  );
}
export function Explain(props: Context) {
  const { u } = props;
  return (
    <>
      <div className="row">
        <UnitSelect {...props} />
        <span className="muted">
          Final observed window · {meta.config.window} cycles
        </span>
      </div>
      <div className="grid">
        <Panel title={meta.selected + " · sensor occlusion"}>
          <Bars vals={u.occlusion} />
          <Note>
            Prediction minus prediction after replacing the entire channel by
            its training mean. Blue raises the estimate, teal lowers it. Units
            are cycles.
          </Note>
        </Panel>
        <Panel title="Fleet sensitivity">
          <Bars
            vals={sensors.map((_, i) =>
              avg(units.map((b) => Math.abs(b.occlusion[i]))),
            )}
          />
          <Note>
            Mean absolute effect of occlusion across all test endpoints.
            Correlated features can mask each other.
          </Note>
        </Panel>
      </div>
      {u.ig.length > 0 && (
        <Panel
          title={meta.ig_model + " · integrated gradients"}
          extra={
            <button
              onClick={() =>
                csv(eng(u.id) + "-attribution", [
                  ["cycle", ...sensors],
                  ...u.ig.map((r, i) => [u.cycles - u.ig.length + i + 1, ...r]),
                ])
              }
            >
              <Download /> CSV
            </button>
          }
        >
          <Note>
            Rows run from the earliest window cycle to the latest. Signed
            contributions to the unclipped neural output use 40 integration
            steps from a standardized zero baseline. These are model
            sensitivities, not causal diagnoses.
          </Note>
          <Heat
            cols={sensors}
            labels={u.ig.map((_, i) => "C" + (u.cycles - u.ig.length + i + 1))}
            rows={u.ig}
          />
        </Panel>
      )}
    </>
  );
}
export function Prediction(props: Context) {
  const { u, model } = props,
    m = meta.models[model],
    t = m.test,
    q = t.radius,
    p = last(u.pred[model]),
    [compare, C] = useState(model === "GRU" ? "MLP" : "GRU");
  const pts = units.map((b) => [b.target, last(b.pred[model])]),
    errors = pts.map(([y, v]) => v - y);
  return (
    <>
      <div className="row wrap">
        <UnitSelect {...props} />
        <span>Compare with</span>
        <Select
          label="Compare model"
          options={keys}
          value={compare}
          change={C}
        />
      </div>
      <Panel
        title={eng(u.id) + " · retrospective comparison"}
        extra={
          <span className="tag">Endpoint error {num(p - u.target)} cycles</span>
        }
      >
        <Chart
          lines={[
            { name: model, values: u.pred[model] },
            { name: compare, values: u.pred[compare] },
            {
              name: "Benchmark RUL",
              values: u.raw.map((_, i) => u.target + u.cycles - i - 1),
              dash: true,
            },
          ]}
          floor={0}
        />
        <Note>
          Benchmark RUL is reconstructed from the final target for retrospective
          evaluation only. Values above the training cap of {meta.config.cap}{" "}
          cycles are kept intact. Predictions before cycle {meta.config.window}{" "}
          use left padding.
        </Note>
      </Panel>
      <div className="grid">
        <Panel title="Predicted vs. actual">
          <Scatter pairs={pts} identity />
          <Note>
            Actual RUL on x, predicted RUL on y. Each dot is one official test
            endpoint. The diagonal is exact agreement.
          </Note>
        </Panel>
        <Panel title="Residual distribution">
          <Histogram values={errors} />
          <Note>
            Prediction minus truth · {units.length} engines. Positive errors
            overestimate life.
          </Note>
        </Panel>
      </div>
      <div className="grid">
        <Panel title="Error by actual RUL">
          <table>
            <thead>
              <tr>
                <th>Cycles</th>
                <th>Count</th>
                <th>MAE</th>
                <th>Bias</th>
              </tr>
            </thead>
            <tbody>
              {[0, 31, 61, 91, 121].map((a, i) => {
                const b = [30, 60, 90, 120, Infinity][i],
                  sel = errors.filter(
                    (_, j) => pts[j][0] >= a && pts[j][0] <= b,
                  );
                return (
                  <tr key={a}>
                    <td>
                      {a}
                      {isFinite(b) ? " – " + b : "+"}
                    </td>
                    <td>{sel.length}</td>
                    <td>{sel.length ? num(avg(sel.map(Math.abs))) : "—"}</td>
                    <td>{sel.length ? num(avg(sel)) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title="Interval calibration">
          <div className="big">
            {num(t.coverage * 100, 0)}% <small>empirical coverage</small>
          </div>
          <Note>
            90% nominal level · mean width {num(t.width)} cycles. Radius{" "}
            {num(q)} from held-out calibration engines. Coverage refers to test
            endpoints. It is not a failure probability.
          </Note>
          <Note>
            Width vs. absolute error · Pearson r ={" "}
            {num(
              corr(
                pts.map(([, p]) => q + Math.min(q, p)),
                errors.map(Math.abs),
              ),
              3,
            )}
            . Width varies only through truncation at zero.
          </Note>
        </Panel>
      </div>
      <Panel
        title="Engine-level errors"
        extra={
          <button
            onClick={() =>
              csv("residuals", [
                [
                  "engine",
                  "actual",
                  "prediction",
                  "residual",
                  "lower",
                  "upper",
                ],
                ...pts.map(([a, b], i) => [
                  i + 1,
                  a,
                  b,
                  b - a,
                  Math.max(0, b - q),
                  b + q,
                ]),
              ])
            }
          >
            <Download /> Residuals
          </button>
        }
      >
        <div className="scroll limit">
          <table>
            <thead>
              <tr>
                <th>Engine</th>
                <th>Actual</th>
                <th>Predicted</th>
                <th>Error</th>
                <th>90% interval</th>
              </tr>
            </thead>
            <tbody>
              {pts.map(([a, b], i) => (
                <tr key={i}>
                  <td>{eng(i + 1)}</td>
                  <td>{a}</td>
                  <td>{num(b)}</td>
                  <td>{num(b - a)}</td>
                  <td>
                    {num(Math.max(0, b - q))} – {num(b + q)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}
export function Research({ model }: { model: string }) {
  const [sort, S] = useState("Validation RMSE");
  const names = [...keys].sort((a, b) => {
    const score = (k: string) => {
      const m = meta.models[k];
      return sort === "Validation RMSE"
        ? m.validation.rmse
        : sort === "Test RMSE"
          ? m.test.rmse
          : m.test.nasa;
    };
    return score(a) - score(b);
  });
  const hist = meta.models[model].history;
  return (
    <>
      <Panel
        title="Model comparison"
        extra={
          <div className="row wrap">
            <Select
              label="Rank by"
              value={sort}
              options={["Validation RMSE", "Test RMSE", "NASA score"]}
              change={S}
            />
            <button onClick={modelCsv}>
              <Download /> CSV
            </button>
          </div>
        }
      >
        <Note>
          Selected on validation RMSE · {meta.selected}. All remaining scores
          use one uncapped official target per test engine. NASA score penalizes
          overestimates more heavily. Lower is better.
        </Note>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Model",
                  "Val RMSE",
                  "Test RMSE",
                  "MAE",
                  "R²",
                  "NASA ↓",
                  "Coverage",
                  "Width",
                  "Fit sec",
                  "ms / window",
                  "Params",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((k) => {
                const m = meta.models[k],
                  t = m.test;
                return (
                  <tr key={k} className={k === meta.selected ? "picked" : ""}>
                    <td>{modelName(k)}</td>
                    <td>{num(m.validation.rmse, 2)}</td>
                    <td>{num(t.rmse, 2)}</td>
                    <td>{num(t.mae, 2)}</td>
                    <td>{num(t.r2, 3)}</td>
                    <td>{num(t.nasa, 1)}</td>
                    <td>{num(t.coverage * 100, 0)}%</td>
                    <td>{num(t.width)}</td>
                    <td>{num(m.seconds, 2)}</td>
                    <td>{num(m.ms, 4)}</td>
                    <td>{m.params ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Note>
          Wall time on this CPU run. Tree structures are not counted as dense
          parameters. Amortized inference includes window features, excluding
          raw data preparation.
        </Note>
      </Panel>
      <div className="grid">
        <Panel title={modelName(model) + " · fit history"}>
          {hist.length ? (
            <>
              <Chart
                xName="Epoch"
                lines={[
                  { name: "Train RMSE", values: hist.map((r) => r.fit) },
                  { name: "Validation RMSE", values: hist.map((r) => r.valid) },
                ]}
              />
              <Note>
                Training uses capped targets. Validation uses uncapped labels
                and clipped predictions. Best epoch{" "}
                {hist.reduce((x, y) => (x.valid < y.valid ? x : y)).epoch}.
              </Note>
            </>
          ) : (
            <Note>
              This baseline has no neural epoch history. Select a neural model
              above to inspect its measured loss curve.
            </Note>
          )}
        </Panel>
        <Panel title="Frozen configuration">
          <pre>{JSON.stringify(meta.config, null, 2)}</pre>
        </Panel>
      </div>
      <Panel
        title="Four-subset comparison"
        extra={<span className="tag">Official endpoint RMSE</span>}
      >
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Subset</th>
                <th>Selected on validation</th>
                {["Mean", "Ridge", "XGBoost", "MLP", "CNN"].map((k) => (
                  <th key={k}>{modelName(k)}</th>
                ))}
                <th>Selected coverage</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(comparisons).map(([name, r]) => {
                const d: Record<string, { rmse: number; coverage: number }> =
                  r.metrics;
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{r.selected}</td>
                    {["Mean", "Ridge", "XGBoost", "MLP", "CNN"].map((k) => (
                      <td key={k}>{num(d[k].rmse, 2)}</td>
                    ))}
                    <td>{num(100 * d[r.selected].coverage)}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Note>
          Archived runs · models refit within each subset. Multiple operating
          regimes and long uncapped targets make FD002 and FD004 difficult.
          Nominal 90% intervals under-cover on both. The table compares the five
          shared models. FD001 selection considered all eight.
        </Note>
      </Panel>
      {data.ablation.length > 0 && (
        <Panel title="MLP ablations · validation only">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Change</th>
                  <th>Windows</th>
                  <th>Epochs</th>
                  <th>RMSE</th>
                  <th>MAE</th>
                </tr>
              </thead>
              <tbody>
                {data.ablation.map((a, i) => (
                  <tr key={i}>
                    <td>
                      {Object.entries(a.change)
                        .map(([k, v]) => k + " = " + v)
                        .join() || "Reference"}
                    </td>
                    <td>{a.n}</td>
                    <td>{a.epochs}</td>
                    <td>{num(a.rmse, 2)}</td>
                    <td>{num(a.mae, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Note>
            Common validation endpoints from cycle 45. This separate sensitivity
            study did not alter the frozen benchmark.
          </Note>
        </Panel>
      )}
    </>
  );
}
