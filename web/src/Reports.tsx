import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import {
  meta,
  keys,
  modelCsv,
  fleetCsv,
  data,
  download,
  json,
  doi,
  num,
  csv,
} from "./data";
import { Panel, Note } from "./ui";
export function Source() {
  return (
    <span>
      NASA PCoE ·{" "}
      <a href={doi} target="_blank" rel="noreferrer">
        C-MAPSS
      </a>{" "}
      ·{" "}
      <a
        href="https://creativecommons.org/licenses/by/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY 4.0
      </a>{" "}
      · selected and transformed readings
    </span>
  );
}
function report() {
  const h = meta.models[meta.selected].test,
    checks = data.checks.summary;
  const rows = keys
    .map((k) => {
      const m = meta.models[k],
        t = m.test;
      return (
        "<tr><td>" +
        k +
        "</td>" +
        [m.validation.rmse, t.rmse, t.mae, t.r2, t.nasa, t.coverage, t.width]
          .map((v) => "<td>" + num(v, 3) + "</td>")
          .join("") +
        "</tr>"
      );
    })
    .join("");
  const bars = keys
    .map(
      (k) =>
        "<div>" +
        k +
        '<div style="background:#7451d1;height:13px;width:' +
        Math.min(100, meta.models[k].test.rmse * 2) +
        '%"></div></div>',
    )
    .join("");
  download(
    "Sentinel-research.html",
    `<!doctype html><meta charset="utf-8"><title>Sentinel research report</title><style>body{font:16px/1.6 system-ui;max-width:950px;margin:4vw auto;color:#252344;padding:25px}td,th{border-bottom:1px solid #ddd;text-align:right;padding:7px}pre{background:#f5f3ff;padding:20px}h2{color:#6447be}tr{break-inside:avoid}</style>
 <h1>Sentinel · ${meta.config.subset}</h1>
 <p>Simulated turbofan trajectories from <a href="${doi}">NASA PCoE</a>, selected and transformed under CC BY 4.0. Research only. No operational use.</p>
 <h2>Protocol</h2><p>Fit / validation / calibration engines are disjoint. Channel selection, operating-regime normalization and PCA are fit on the fitting subset. Trailing windows use first-value padding during warm-up. Training targets cap at ${meta.config.cap} cycles. Mean, Ridge, forest, boosting and MLP use window statistics. LSTM, GRU and CNN consume ordered readings. Selection uses validation RMSE, with final evaluation on the uncapped official endpoints.</p>
 <h2>Results</h2><table><tr><th>Model</th><th>Val RMSE</th><th>RMSE</th><th>MAE</th><th>R²</th><th>NASA</th><th>Coverage</th><th>Width</th></tr>${rows}</table><h2>Test RMSE in cycles</h2>${bars}
 <h2>Validation traces · RMSE by epoch</h2><svg width="100%" viewBox="0 0 600 190">${keys
   .filter((k) => meta.models[k].history.length)
   .map((k, j) => {
     const color = ["#5846ca", "#058578", "#d18d23", "#cd3860"][j];
     return (
       '<text x="' +
       (18 + 138 * j) +
       '" y="18" fill="' +
       color +
       '">' +
       k +
       '</text><polyline fill="none" stroke-width="2" stroke="' +
       color +
       '" points="' +
       meta.models[k].history
         .map(
           (v) => 15 + v.epoch * 17 + "," + (165 - Math.min(135, v.valid * 2)),
         )
         .join(" ") +
       '"/>'
     );
   })
   .join(
     "",
   )}<path d="M15 32V165H580" stroke="#bbb" fill="none"/><text x="13" y="185">1</text><text x="470" y="185">32 epochs</text></svg><h2>Uncertainty</h2><p>${meta.selected} was selected on validation. One cut per calibration engine yields an absolute-residual radius of ${num(h.radius)} cycles at nominal 90%. Observed coverage was ${num(h.coverage * 100)}%. Mean width was ${num(h.width)} cycles. Differences in censoring limit generalization. Early padded predictions and anomaly scores have no separate accuracy guarantee.</p>
 <h2>Reproduction</h2><p>Use the repository with the pinned NASA archive. Run python -m sentinel.train, then python -m sentinel.evaluate, then python -m sentinel.check. Save this configuration to configs/fd001.json for this run.</p><pre>${JSON.stringify(meta.config, null, 2)}</pre>
 <h2>Mathematical checks</h2><p>Worst absolute difference vs centered differences ${checks.numeric.max_abs} and vs PyTorch ${checks.autograd.max_abs}. These checks concern the independent NumPy lab.</p>`,
    "text/html",
  );
}
export function Reports({ local }: { local: boolean }) {
  const [msg, M] = useState("");
  const actions: [string, () => void][] = [
    ["Research report · HTML", report],
    ["Test predictions · CSV", fleetCsv],
    ["Model metrics · CSV", modelCsv],
    ["Training configuration · JSON", () => json("config", meta.config)],
    ["Full benchmark · JSON", () => json("metrics", meta)],
    ["Numerical checks · JSON", () => json("checks", data.checks)],
    [
      "Input template · CSV",
      () =>
        csv("template", [
          [
            "unit",
            "cycle",
            "op1",
            "op2",
            "op3",
            ...Array.from({ length: 21 }, (_, i) => "s" + (i + 1)),
          ],
        ]),
    ],
  ];
  return (
    <>
      <Panel title="Research exports">
        <div className="exports">
          {actions.map(([label, f]) => (
            <button key={label} onClick={f}>
              <Download />
              {label}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="CSV inference · local edition">
        <Note>
          Supply cycle-sorted, compatible C-MAPSS readings with every template
          column. Start each engine at cycle 1. Predictions use the local
          checkpoint and never leave the local service. Maximum 8 MB and 50,000
          rows.
        </Note>
        {local ? (
          <>
            <input
              aria-label="Import CSV"
              type="file"
              accept=".csv"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                M("Checking input…");
                try {
                  const res = await fetch("/api/predict", {
                      method: "POST",
                      body: f,
                    }),
                    body = await res.json();
                  if (!res.ok) throw Error(body.detail);
                  json("local-inference", body);
                  M(
                    body.predictions.length +
                      " engines scored with " +
                      body.model +
                      " · " +
                      body.subset,
                  );
                } catch (e) {
                  M(String(e));
                }
              }}
            />
            <p role="status">{msg}</p>
          </>
        ) : (
          <Note>
            To enable import, train locally and launch the FastAPI edition
            described in the README. The portable demo does not upload files.
          </Note>
        )}
      </Panel>
      <Panel title="Dataset and scope">
        <p>
          <Source />
        </p>
        <Note>
          Simulated degradation trajectories only. No live telemetry, certified
          diagnoses or operation of actual aircraft. Benchmark predictions,
          attribution and anomaly scores were precomputed. The lab and planner
          execute in your browser.
        </Note>
        <a
          href="https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data"
          target="_blank"
          rel="noreferrer"
        >
          NASA dataset record <ExternalLink size={13} />
        </a>
      </Panel>
    </>
  );
}
