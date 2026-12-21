import { Refraction } from "./Refraction";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutGrid,
  AudioLines,
  ChartSpline,
  ScanLine,
  Network,
  Layers,
  CalendarClock,
  FlaskConical,
  FileChartColumn,
  Settings2,
  Database,
  BookOpen,
  Menu,
  Download,
  Box,
  ArrowUpRight,
  X,
} from "lucide-react";
import { meta, units, keys, modelName, fleetCsv } from "./data";
import Fleet from "./Fleet";
import { Sensors, Anomaly, Explain, Prediction, Research } from "./Analysis";
import { Lab } from "./Lab";
import { Planner } from "./Planner";
import { Reports, Source } from "./Reports";
import { Panel, Note, Select } from "./ui";
import "./style.css";
const pages = [
  [
    "Fleet overview",
    "Explore estimated engine life and replay historical observations.",
    LayoutGrid,
  ],
  [
    "Sensor analytics",
    "Compare observed signals, operating conditions and principal components.",
    AudioLines,
  ],
  [
    "RUL prediction",
    "Compare model estimates against retrospective benchmark labels.",
    ChartSpline,
  ],
  [
    "Anomaly detection",
    "Inspect sensor deviations from an early-cycle reference.",
    ScanLine,
  ],
  [
    "Synapse Lab",
    "Train a neural network in your browser and inspect how it learns.",
    Network,
  ],
  [
    "Explainable AI",
    "Trace model sensitivity across channels and time.",
    Layers,
  ],
  [
    "Maintenance planner",
    "Compare hypothetical service policies under a shared capacity limit.",
    CalendarClock,
  ],
  [
    "Research center",
    "Inspect frozen experiments, held-out results and training costs.",
    FlaskConical,
  ],
  [
    "Reports",
    "Download research artifacts and run local CSV inference.",
    FileChartColumn,
  ],
  ["Settings", "Choose a default model and review this workspace.", Settings2],
] as const;
function Logo() {
  return (
    <div className="logo">
      <svg width="38" height="34" viewBox="0 0 38 34" aria-hidden="true">
        {[3, 8, 13, 18, 23, 28, 33].map((x, i) => (
          <path
            key={x}
            stroke="currentColor"
            strokeWidth="3.5"
            d={`M${x} ${[13, 7, 4, 2, 4, 7, 13][i]}v${[16, 22, 22, 20, 22, 22, 16][i]}`}
            transform="rotate(18 19 17)"
          />
        ))}
      </svg>
      Sentinel
    </div>
  );
}
function initial() {
  try {
    const m = localStorage.getItem("sentinel-model");
    if (m && keys.includes(m)) return m;
  } catch {}
  return meta.selected;
}
function App() {
  const [page, Page] = useState(0),
    [model, Model] = useState(initial),
    [unit, U] = useState(24),
    [open, O] = useState(false),
    [help, H] = useState(false),
    [local, L] = useState(false),
    [saved, A] = useState("");
  const u = units[unit - 1];
  useEffect(() => {
    if (
      location.protocol.startsWith("http") &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    )
      fetch("/api/health")
        .then((r) => r.json())
        .then((j) => L(!!j.local))
        .catch(() => {});
  }, []);
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        H(false);
        O(false);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);
  function go(n: number) {
    Page(n);
    O(false);
    H(false);
    window.scrollTo(0, 0);
  }
  const ctx = { u, model, pick: U, go };
  const [title, desc] = pages[page];
  const choose = (
    <div className="model">
      <Box size={16} />
      <Select
        label="Model"
        value={model}
        options={keys.map((k) => [k, modelName(k)])}
        change={(m) => {
          Model(m);
          A("");
        }}
      />
    </div>
  );
  return (
    <div className={"app " + (open ? "open" : "")}>
      {open && <div className="veil" onClick={() => O(false)} />}
      <main>
        <header>
          <div className="row">
            <button
              aria-label="Menu"
              className="plain mobile"
              onClick={() => O(true)}
            >
              <Menu />
            </button>
            <Logo />
            <div className="byline">Predictive intelligence</div>
          </div>
          <div className="row">
            <div className="asidefoot">
              <i className="glow" />
              {local ? "Local research" : "Offline ready"}
            </div>
            <button className="plain dataset" onClick={() => go(8)}>
              <Database size={15} /> NASA C-MAPSS{" "}
              <strong>{meta.config.subset}</strong>
            </button>
            <button
              className="plain guide"
              onClick={() => H(true)}
              aria-label="Guide"
            >
              <BookOpen size={18} />
              <span>Guide</span>
            </button>
          </div>
        </header>
        <div className="hero">
          <Refraction
            mode={
              [1, 3, 4, 7].includes(page) ? 1 : [2, 5, 6].includes(page) ? 2 : 0
            }
          />
          <div className="heading">
            <div>
              <div className="eyebrow">
                <span />{" "}
                {page < 4
                  ? "Monitoring"
                  : page < 7
                    ? "Intelligence"
                    : "Workspace"}{" "}
                &nbsp; / &nbsp; {String(page + 1).padStart(2, "0")}
              </div>
              <h1>{title}</h1>
              <p>{desc}</p>
            </div>
            <div className="row wrap">
              {[0, 2, 6, 7].includes(page) && choose}
              {page === 0 && (
                <button className="primary" onClick={fleetCsv}>
                  <Download />
                  Export CSV
                </button>
              )}
            </div>
          </div>
        </div>
        <aside>
          <nav aria-label="Workspace">
            {pages.map(([name, , Icon], i) => (
              <button
                key={i}
                className={"nav " + (page === i ? "active" : "")}
                aria-current={page === i ? "page" : undefined}
                title={name}
                aria-label={name}
                onClick={() => go(i)}
              >
                <Icon />
                <span>{name}</span>
              </button>
            ))}
          </nav>
        </aside>
        <div className="content">
          {page === 0 ? (
            <Fleet {...ctx} />
          ) : page === 1 ? (
            <Sensors {...ctx} />
          ) : page === 2 ? (
            <Prediction {...ctx} />
          ) : page === 3 ? (
            <Anomaly {...ctx} />
          ) : page === 4 ? (
            <Lab local={local} />
          ) : page === 5 ? (
            <Explain {...ctx} />
          ) : page === 6 ? (
            <Planner model={model} />
          ) : page === 7 ? (
            <Research model={model} />
          ) : page === 8 ? (
            <Reports local={local} />
          ) : (
            <>
              <Panel title="Default prediction model">
                <div className="row wrap">
                  {choose}
                  <button
                    className="primary"
                    onClick={() => {
                      try {
                        localStorage.setItem("sentinel-model", model);
                        A("Saved on this device.");
                      } catch {
                        A("Browser storage unavailable.");
                      }
                    }}
                  >
                    Save default
                  </button>
                  {saved}
                </div>
                <Note>
                  Initial selection uses the lowest validation RMSE. Model
                  changes affect the fleet, prediction and scenario pages. The
                  explanation page uses its own labeled models.
                </Note>
              </Panel>
              <Panel title="Data and privacy">
                <Note>
                  All embedded outputs come from simulated engine readings.
                  Browser experiments are saved on this device only. Leaving the
                  lab stops active training and discards unsaved state. Local
                  CSV inference sends data to your own backend only. There are
                  no trackers or external API keys.
                </Note>
                <button onClick={() => go(8)}>
                  View sources and exports <ArrowUpRight />
                </button>
              </Panel>
            </>
          )}
          <footer>
            <Source />
            <span>Simulation only · Research use</span>
          </footer>
        </div>
      </main>
      {help && (
        <div className="veil dialog" onClick={() => H(false)}>
          <div
            role="dialog"
            aria-label="Workspace guide"
            onClick={(e) => e.stopPropagation()}
          >
            <Panel
              title="Workspace guide"
              extra={
                <button aria-label="Close guide" onClick={() => H(false)}>
                  <X />
                </button>
              }
            >
              <h3>1. Inspect an engine</h3>
              <p>
                Select an engine in the registry. Replay reveals one observation
                at a time. Fleet totals and registry rows always describe the
                final snapshots. The engine drawing is illustrative.
              </p>
              <h3>2. Check the evidence</h3>
              <p>
                RUL means remaining useful life in cycles. Priority means 30
                cycles or fewer. Anomaly percentiles compare readings with early
                training cycles. None of these are confirmed faults.
              </p>
              <h3>3. Run an experiment</h3>
              <p>
                In Synapse Lab, train a two-layer network on Two moons. Save it,
                change the optimizer, then compare validation loss on the same
                seed.
              </p>
              <div className="row wrap">
                <button className="primary" onClick={() => go(4)}>
                  Open Synapse Lab
                </button>
                <button onClick={() => go(7)}>View research</button>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
