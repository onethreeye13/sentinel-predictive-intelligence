import { useState, useMemo } from "react";
import { Download } from "lucide-react";
import { Panel, NumberBox, Field, Note } from "./ui";
import { defaults, simulate, Plan } from "./math";
import { units, meta, last, eng, num, json, c } from "./data";
const fields: [keyof Plan, string, number, number][] = [
  ["prevent", "Preventive cost ($)", 0, 1000000],
  ["correct", "Corrective cost ($)", 0, 1000000],
  ["replace", "Replacement ($)", 0, 1000000],
  ["hour", "Downtime ($ / hour)", 0, 100000],
  ["interval", "Next inspection (cycles)", 1, 150],
  ["fixed", "Fixed service age", 1, 500],
  ["threshold", "RUL trigger (cycles)", 1, 150],
  ["capacity", "Available slots", 0, units.length],
  ["caution", "Caution (%)", 0, 100],
];
export function Planner({ model }: { model: string }) {
  const [p, P] = useState(defaults);
  const { results, order } = useMemo(
    () =>
      simulate(
        p,
        units.map((b) => ({
          id: b.id,
          cycles: b.cycles,
          v: last(b.pred[model]),
        })),
        meta.models[model].test.radius,
      ),
    [p, model],
  );
  return (
    <>
      <Panel
        title="Scenario assumptions"
        extra={<button onClick={() => P(defaults)}>Reset</button>}
      >
        <div className="fields">
          {fields.map(([k, l, min, max]) => (
            <Field key={k} label={l}>
              <NumberBox
                min={min}
                max={max}
                value={p[k]}
                change={(v) => P({ ...p, [k]: v })}
              />
            </Field>
          ))}
        </div>
        <Note>
          One inspection horizon · 800 seeded draws per engine. Assume
          independent uniform failure times inside each estimated interval. A
          preventive job takes 3 hours and averts failure through this horizon.
          A failure adds 14 hours of downtime and replacement cost.
        </Note>
      </Panel>
      <Panel
        title="Simulated cost and risk"
        extra={
          <button
            onClick={() =>
              json("scenario", {
                p,
                model,
                results,
                order,
                seed: 71,
                draws: 800,
              })
            }
          >
            <Download /> Scenario
          </button>
        }
      >
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Policy",
                  "Cost ($)",
                  "Relative cost",
                  "Jobs",
                  "Failures",
                  "Risk / unit",
                  "Hours down",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>{r.policy}</td>
                  <td>{num(r.cost, 0)}</td>
                  <td>
                    <div style={{ width: 140 }}>
                      <div
                        style={{
                          width:
                            (100 * r.cost) /
                              Math.max(1, ...results.map((b) => b.cost)) +
                            "%",
                          height: 9,
                          borderRadius: 5,
                          background: c[i],
                        }}
                      />
                    </div>
                  </td>
                  <td>{r.jobs}</td>
                  <td>{num(r.failures, 2)}</td>
                  <td>{num(r.risk * 100, 2)}%</td>
                  <td>{num(r.downtime)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note>
          Scenario estimates only. The risk column is the mean simulated
          fraction failing before inspection. It depends on the chosen
          assumptions and is unsuitable for operational decisions.
        </Note>
      </Panel>
      <Panel title="Interval-aware priority queue">
        <Note>
          Rank by predicted life minus the selected fraction of the calibration
          radius. Use the RUL trigger and capacity limit to assign slots.
        </Note>
        <div className="scroll limit">
          <table>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Engine</th>
                <th>RUL</th>
                <th>Adjusted cycles</th>
                <th>Scenario action</th>
              </tr>
            </thead>
            <tbody>
              {order.map((b, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{eng(b.id)}</td>
                  <td>{num(b.v)}</td>
                  <td>{num(b.priority)}</td>
                  <td>
                    {results[3].ids.includes(b.id)
                      ? "Slot assigned"
                      : b.priority <= p.threshold
                        ? "Waitlisted"
                        : "Monitor"}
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
