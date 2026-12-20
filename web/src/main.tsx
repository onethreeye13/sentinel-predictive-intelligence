import React, { useState, useEffect } from "react";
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
  ChevronRight,
  BookOpen,
  Menu,
  Download,
  PanelLeft,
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
      <svg width="34" height="36" viewBox="0 0 36 38">
        <path
          fill="#c3acff"
          d="M18 1 34 10 27 14 18 9 9 14 25 23 18 27 2 18V10Z"
        />
        <path
          fill="#916aff"
          d="M18 37 2 28 9 24 18 29 27 24 11 15 18 11 34 20V28Z"
        />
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
    [compact, K] = useState(false),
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
    <div
      className={"app " + (compact ? "compact " : "") + (open ? "open" : "")}
    >
      {open && <div className="veil" onClick={() => O(false)} />}
      <aside>
        <Logo />
        <nav aria-label="Workspace">
          {pages.map(([name, , Icon], i) => (
            <React.Fragment key={i}>
              {[0, 4, 7].includes(i) && (
                <div className="group">
                  {i === 0
                    ? "Monitoring"
                    : i === 4
                      ? "Intelligence"
                      : "Workspace"}
                </div>
              )}
              <button
                className={"nav " + (page === i ? "active" : "")}
                aria-current={page === i ? "page" : undefined}
                title={name}
                onClick={() => go(i)}
              >
                <Icon size={18} />
                <span>{name}</span>
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="asidefoot">
          <div className="row">
            <i className="glow" />
            {local ? "Local research" : "Offline ready"}
          </div>
          <small>Sentinel &nbsp; v1.0.0</small>
        </div>
      </aside>
      <main>
        <header>
          <div className="row crumb">
            <button
              aria-label="Toggle sidebar"
              className="plain desktop"
              onClick={() => K(!compact)}
            >
              <PanelLeft size={17} />
            </button>
            <button
              aria-label="Menu"
              className="plain mobile"
              onClick={() => O(true)}
            >
              <Menu size={21} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{title}</b>
          </div>
          <div className="row">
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
        <div className="content">
          <div className="heading">
            <div>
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
