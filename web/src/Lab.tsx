import { useEffect, useState, useRef, useMemo } from "react";
import { Play, Pause, RotateCcw, Save, Download } from "lucide-react";
import { Network, base, Config, Log, sig } from "./math";
import { data, meta, num, last, c, csv, json } from "./data";
import { Panel, Note, Chart, Histogram, Field, Select, NumberBox } from "./ui";
type Run = { cfg: Config; history: Log[] };
function read(): Run[] {
  try {
    return JSON.parse(localStorage.getItem("sentinel-lab1") || "[]");
  } catch {
    return [];
  }
}
function Decision({ net, epoch }: { net: Network; epoch: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!,
      n = 320;
    ctx.clearRect(0, 0, n, n);
    const range = net.cfg.task === "Sensors" ? 4 : 2;
    function pos(v: number) {
      return n / 2 + ((n / 2) * v) / range;
    }
    if (net.binary) {
      for (let j = 0; j < n; j += 5)
        for (let i = 0; i < n; i += 5) {
          const p = sig(
            net.logit(
              ((i - n / 2) * range * 2) / n,
              ((n / 2 - j) * range * 2) / n,
            ),
          );
          ctx.fillStyle =
            "rgb(" + [28 + 94 * p, 117 - 50 * p, 123 + 94 * p].join(",") + ")";
          ctx.fillRect(i, j, 5, 5);
        }
    } else {
      ctx.strokeStyle = c[1];
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      net.points.forEach(({ x, y }, i) => {
        const v = net.logit(x, y);
        ctx.lineTo((i * n) / net.points.length, pos(-v));
      });
      ctx.stroke();
    }
    net.points.forEach(({ x, y, t, test }, i) => {
      ctx.fillStyle = net.binary ? (t ? "#d8c7ff" : "#74ffe4") : "#b6a2ff";
      ctx.beginPath();
      ctx.arc(
        net.binary ? pos(x) : (i * n) / net.points.length,
        pos(net.binary ? -y : -t),
        net.binary ? 3 : 2.2,
        0,
        2 * Math.PI,
      );
      ctx.fill();
      ctx.strokeStyle = test ? "white" : "#18182a";
      ctx.lineWidth = test ? 1.4 : 0.65;
      ctx.stroke();
    });
  }, [epoch, net]);
  return (
    <canvas
      aria-label={net.binary ? "Decision surface" : "Regression by sample"}
      className="decision"
      width={320}
      height={320}
      ref={ref}
    />
  );
}
function Architecture({
  net,
  selected,
  select,
}: {
  net: Network;
  selected: number;
  select: (v: number) => void;
}) {
  const dims = [net.layers[0].input, ...net.layers.map((l) => l.output)];
  const X = (i: number) => 25 + (350 * i) / (dims.length - 1),
    Y = (i: number, j: number) =>
      90 + (j - (dims[i] - 1) / 2) * Math.min(21, 145 / (dims[i] - 1 || 1));
  return (
    <svg
      viewBox="0 0 400 190"
      className="network"
      role="img"
      aria-label={"Architecture " + dims.join(" by ")}
    >
      {net.layers.map(({ input, output, w }, i) =>
        w
          .slice(0, input * output)
          .map((v, k) => (
            <line
              key={i + "-" + k}
              x1={X(i)}
              y1={Y(i, Math.floor(k / output))}
              x2={X(i + 1)}
              y2={Y(i + 1, k % output)}
              stroke={v > 0 ? c[0] : c[1]}
              strokeWidth={Math.min(2.5, 0.5 + Math.abs(v))}
              opacity={
                (i === selected ? 0.55 : 0.22) * Math.min(1, 0.25 + Math.abs(v))
              }
            />
          )),
      )}
      {dims.map((d, i) => (
        <g
          key={i}
          onClick={() => select(Math.max(0, i - 1))}
          style={{ cursor: "pointer" }}
        >
          {Array.from({ length: d }, (_, j) => (
            <circle
              key={j}
              cx={X(i)}
              cy={Y(i, j)}
              r={d > 12 ? 3.7 : 5.5}
              fill={i === selected + 1 ? c[0] : "#282442"}
              stroke={i === 0 ? c[1] : c[0]}
            />
          ))}
          <text x={X(i)} y={188} textAnchor="middle">
            {d}
          </text>
        </g>
      ))}
    </svg>
  );
}
export function Lab({ local }: { local: boolean }) {
  const [cfg, C] = useState(base),
    [running, R] = useState(false),
    [epoch, E] = useState(0),
    [version, V] = useState(0),
    [index, I] = useState(0),
    [runs, SaveRuns] = useState(read),
    [error, Err] = useState(""),
    [parity, Parity] = useState(""),
    [busy, B] = useState(false);
  const net = useMemo(
    () =>
      new Network(
        cfg,
        data.industrial.map((r) => {
          const a = r.slice();
          a[0] = r[meta.sensors.indexOf("s2")];
          a[6] = r[meta.sensors.indexOf("s11")];
          return a;
        }),
      ),
    [cfg, version],
  );
  function reset(next = cfg) {
    R(false);
    E(0);
    I(0);
    Err("");
    Parity("");
    C(next);
    V((v) => v + 1);
  }
  useEffect(() => {
    if (!running) return;
    let id = 0;
    function step() {
      try {
        if (net.history.length >= cfg.epochs) {
          R(false);
          return;
        }
        net.epoch();
        E(net.history.length);
        if (net.history.length >= cfg.epochs) R(false);
        else id = window.setTimeout(step, 28);
      } catch (e) {
        Err(String(e));
        R(false);
      }
    }
    id = window.setTimeout(step, 20);
    return () => clearTimeout(id);
  }, [running, net, cfg]);
  const h = net.history,
    latest = last(h),
    checks = data.checks.summary;
  function save(items: Run[]) {
    SaveRuns(items);
    try {
      localStorage.setItem("sentinel-lab1", JSON.stringify(items));
    } catch {
      Err("Browser storage unavailable. Export this session before closing.");
    }
  }
  const select = (k: keyof Config, label: string, opts: string[]) => (
    <Field label={label}>
      <Select
        label={label}
        value={String(cfg[k])}
        options={opts}
        change={(v) => reset({ ...cfg, [k]: v })}
      />
    </Field>
  );
  const number = (
    k: keyof Config,
    label: string,
    min: number,
    max: number,
    step = 1,
  ) => (
    <Field label={label}>
      <NumberBox
        value={Number(cfg[k])}
        min={min}
        max={max}
        step={step}
        change={(v) => reset({ ...cfg, [k]: v })}
      />
    </Field>
  );
  async function verify() {
    B(true);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seed: cfg.seed,
          width: cfg.width,
          layers: cfg.layers,
          act: cfg.act,
          opt: cfg.opt,
          lr: Math.min(0.1, cfg.lr),
          epochs: Math.min(cfg.epochs, 60),
          batch: Math.max(4, cfg.batch),
          l2: cfg.l2,
          init: cfg.init === "large" ? "xavier" : cfg.init,
        }),
      });
      if (!res.ok) throw Error("Could not run local comparison.");
      const a = await res.json();
      Parity(
        a.task +
          " · " +
          a.history.length +
          " epochs · maximum parameter gap " +
          Math.max(
            ...a.history.map((r: { max_abs: number }) => r.max_abs),
          ).toExponential(3),
      );
      json("xor-parity", a);
    } catch (e) {
      Parity(String(e));
    } finally {
      B(false);
    }
  }
  const logs = latest
    ? [
        ["Train loss", num(latest.loss, 5)],
        ["Validation", num(latest.valid, 5)],
        [
          net.binary ? "Accuracy" : "RMSE",
          num(latest.metric, net.binary ? 1 : 4) + (net.binary ? "%" : ""),
        ],
        ["Learning rate", latest.lr.toPrecision(3)],
      ]
    : [];
  return (
    <>
      <div className="labgrid">
        <Panel
          title="Network builder"
          extra={
            <button aria-label="Reset lab settings" onClick={() => reset(base)}>
              <RotateCcw />
            </button>
          }
        >
          <fieldset disabled={running}>
            <div className="fields">
              {select("task", "Dataset", [
                "Two moons",
                "XOR",
                "Circles",
                "Nonlinear",
                "Time series",
                "Sensors",
              ])}
              {select("features", "Inputs", ["x, y", "x only", "Polynomial"])}
              {number("layers", "Hidden layers", 1, 4)}
              {number("width", "Units per layer", 1, 16)}
              {select("act", "Activation", ["tanh", "relu", "sigmoid"])}
              {select("init", "Initialization", [
                "xavier",
                "he",
                "small",
                "large",
              ])}
              {select("opt", "Optimizer", ["adam", "sgd", "momentum"])}
              {number("lr", "Learning rate", 0.00001, 1, 0.001)}
              {number("epochs", "Epochs", 1, 400)}
              {number("batch", "Batch", 1, 128)}
              {number("l2", "L2 penalty", 0, 0.1, 0.0001)}
              {number("seed", "Seed", 0, 99999)}
              {select("schedule", "Schedule", ["Constant", "Step decay"])}
              <Field label="Try a preset">
                <Select
                  label="Preset"
                  value="Choose…"
                  options={[
                    "Choose…",
                    "Underfit",
                    "Overfit trial",
                    "Vanishing",
                    "Unstable",
                    "Regularized",
                  ]}
                  change={(v) => {
                    const presets: Record<string, Partial<Config>> = {
                      Underfit: { task: "XOR", width: 1, layers: 1 },
                      "Overfit trial": {
                        task: "Sensors",
                        width: 16,
                        layers: 4,
                        l2: 0,
                        epochs: 300,
                      },
                      Vanishing: {
                        act: "sigmoid",
                        layers: 4,
                        init: "small",
                        opt: "sgd",
                      },
                      Unstable: {
                        task: "Nonlinear",
                        act: "relu",
                        lr: 0.8,
                        init: "large",
                        opt: "sgd",
                      },
                      Regularized: {
                        task: "Sensors",
                        layers: 4,
                        width: 16,
                        l2: 0.01,
                        epochs: 300,
                      },
                    };
                    if (presets[v]) reset({ ...base, ...presets[v] });
                  }}
                />
              </Field>
            </div>
          </fieldset>
          <Note>
            Changes reset the current run. Save a run to compare it later.
            Presets are experiments, not guaranteed outcomes.
          </Note>
        </Panel>
        <div className="stackPanels">
          <Panel
            title={"Epoch " + epoch + " / " + cfg.epochs}
            extra={
              <div className="row wrap">
                <button
                  className="primary"
                  disabled={!!error.includes("diverged") || epoch >= cfg.epochs}
                  onClick={() => R(!running)}
                >
                  {running ? <Pause /> : <Play />}
                  {running ? "Pause" : epoch ? "Resume" : "Train"}
                </button>
                <button onClick={() => reset()}>
                  <RotateCcw /> Reset
                </button>
                <button
                  disabled={!epoch || running}
                  onClick={() =>
                    save([{ cfg, history: [...h] }, ...runs].slice(0, 8))
                  }
                >
                  <Save /> Save
                </button>
              </div>
            }
          >
            {error && <p role="alert">{error}</p>}
            <div className="netgrid">
              <div>
                <Architecture net={net} selected={index} select={I} />
                <Note>
                  {net.layers.reduce((t, l) => t + l.w.length, 0)} parameters ·
                  purple positive, teal negative
                </Note>
              </div>
              <div>
                <Decision net={net} epoch={epoch} />
              </div>
            </div>
            <Note>
              {net.binary
                ? "Decision surface · white rings mark validation examples."
                : "By sample index · dots are targets, teal is prediction. "}
              {cfg.task === "Sensors"
                ? "Training engines only · S2 and S11 window means, target scaled by cap."
                : cfg.task === "Time series"
                  ? "Two lags predict the next value, last 20% held out."
                  : ""}
            </Note>
            <div className="logstats">
              {logs.map(([k, v]) => (
                <div key={k}>
                  {k}
                  <b>{v}</b>
                </div>
              ))}
            </div>
          </Panel>
          <Panel
            title="Learning curve"
            extra={
              <button
                disabled={!epoch}
                onClick={() =>
                  csv("history", [
                    [
                      "epoch",
                      "loss",
                      "validation",
                      "metric",
                      "lr",
                      "update_norm",
                      ...net.layers.map((_, i) => "grad" + i),
                    ],
                    ...h.map((l) => [
                      l.epoch,
                      l.loss,
                      l.valid,
                      l.metric,
                      l.lr,
                      l.update,
                      ...l.grad,
                    ]),
                  ])
                }
              >
                <Download /> History
              </button>
            }
          >
            {latest ? (
              <Chart
                height={175}
                xName="Epoch"
                lines={[
                  { name: "Train", values: h.map((r) => r.loss) },
                  { name: "Validation", values: h.map((r) => r.valid) },
                ]}
              />
            ) : (
              <Note>
                Start training to measure loss and gradients. Computation runs
                in this browser using TypeScript.
              </Note>
            )}
          </Panel>
        </div>
      </div>
      {latest && (
        <>
          <div className="grid">
            <Panel title="Layer gradient norms">
              <Chart
                xName="Epoch"
                lines={net.layers.map((_, i) => ({
                  name: "Layer " + (i + 1),
                  values: h.map((v) => v.grad[i]),
                }))}
              />
              <Note>Last batch per epoch · L2 norm including biases.</Note>
            </Panel>
            <Panel title="Parameter updates">
              <Chart
                xName="Epoch"
                lines={[
                  { name: "Update norm", values: h.map((r) => r.update) },
                ]}
              />
              <Note>
                Square root of the sum of squared updates across batches. Full
                learning rate history in CSV.
              </Note>
            </Panel>
          </div>
          <div className="row">
            Inspect{" "}
            <Select
              label="Layer"
              value={index}
              options={net.layers.map((_, i) => [i, "Layer " + (i + 1)])}
              change={(v) => I(+v)}
            />
          </div>
          <div className="grid">
            <Panel title="Weight distribution">
              <Histogram
                values={net.layers[index].w.slice(0, -net.layers[index].output)}
              />
            </Panel>
            <Panel title="Activations · output uses logits or identity">
              <Histogram values={net.activations[index]} />
            </Panel>
          </div>
        </>
      )}
      <Panel
        title="Experiment shelf"
        extra={
          <button onClick={() => json("synapse-run", { cfg, history: h })}>
            <Download /> Run JSON
          </button>
        }
      >
        {runs.length ? (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {[
                      "Experiment",
                      "Hidden",
                      "Activation",
                      "Optimizer",
                      "Epochs",
                      "Validation",
                      "Seed",
                      "Actions",
                    ].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r, i) => (
                    <tr key={i}>
                      <td>
                        {i + 1} · {r.cfg.task}
                      </td>
                      <td>
                        {r.cfg.layers} × {r.cfg.width}
                      </td>
                      <td>{r.cfg.act}</td>
                      <td>{r.cfg.opt}</td>
                      <td>{r.history.length}</td>
                      <td>{num(last(r.history).valid, 5)}</td>
                      <td>{r.cfg.seed}</td>
                      <td>
                        <div className="row">
                          <button onClick={() => reset(r.cfg)}>Load</button>
                          <button onClick={() => json("run-" + (i + 1), r)}>
                            Export
                          </button>
                          <button
                            onClick={() => save(runs.filter((_, j) => i !== j))}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Chart
              xName="Epoch"
              lines={runs.map((r, i) => ({
                name: i + 1 + " · " + r.cfg.opt,
                values: r.history.map((t) => t.valid),
                color: c[i],
              }))}
            />
            <Note>
              Compare validation curves on the same dataset, seed and loss.
              Loading restores configuration to replay from epoch zero.
            </Note>
          </>
        ) : (
          <Note>
            Save up to eight paused or completed runs in this browser. Oldest
            runs roll off first.
          </Note>
        )}
      </Panel>
      <Panel
        title="NumPy × PyTorch"
        extra={
          <button onClick={() => json("gradient-checks", data.checks)}>
            <Download /> Checks
          </button>
        }
      >
        <Note>
          Recorded float64 validation · 3 → 4 → 3 → 1 · six activation/loss
          pairs. Maximum absolute gradient gaps were{" "}
          {checks.numeric.max_abs.toExponential(3)} against finite differences
          and {checks.autograd.max_abs.toExponential(3)} against autograd.
          Maximum parameter gap after matched optimizer steps was{" "}
          {checks.update_max.toExponential(3)}.
        </Note>
        {local ? (
          <>
            <button disabled={busy} onClick={verify}>
              {busy ? "Running…" : "Compare on local XOR"}
            </button>
            <Note>
              Separate matched Python experiment using 128 XOR points, constant
              rate ≤ 0.1, batch ≥ 4, at most 60 epochs, Xavier for the large
              preset. {parity}
            </Note>
          </>
        ) : (
          <Note>
            The local edition can rerun an independent NumPy and PyTorch
            comparison on XOR.
          </Note>
        )}
      </Panel>
    </>
  );
}
