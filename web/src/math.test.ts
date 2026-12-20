import { it, expect } from "vitest";
import { Network, base, defaults, simulate, sig } from "./math";
it("has a stable probability transform", () => {
  expect(sig(10000)).toBe(1);
  expect(sig(-10000)).toBe(0);
});
it.each(["Two moons", "XOR", "Circles", "Time series", "Nonlinear"])(
  "learns on %s",
  (task) => {
    const a = new Network({ ...base, task }),
      b = new Network({ ...base, task });
    for (let i = 0; i < 40; i++) {
      a.epoch();
      b.epoch();
    }
    expect(a.history).toEqual(b.history);
    expect(a.history[39].valid).toBeLessThan(a.history[0].valid);
    expect(a.history[39].grad).toHaveLength(3);
  },
);
it.each(["sgd", "momentum", "adam"])("updates weights with %s", (opt) => {
  const a = new Network({ ...base, opt, batch: 1 });
  const p = a.logit(0.3, 0.2);
  a.epoch();
  expect(a.logit(0.3, 0.2)).not.toEqual(p);
});
it("respects capacity, horizon, shared draws and zero cost", () => {
  const units = [
    { id: 1, v: 10, cycles: 5 },
    { id: 2, v: 15, cycles: 6 },
  ];
  const p = { ...defaults, capacity: 1 };
  const a = simulate(p, units, 1);
  expect(a).toEqual(simulate(p, units, 1));
  expect(a.results[0].failures).toBe(2);
  expect(a.results[2].ids).toEqual([1]);
  expect(a.results[2].failures).toBe(1);
  expect(a.results[2].downtime).toBe(17);
  expect(
    simulate({ ...p, capacity: 0 }, units, 1).results.every(
      (r) => r.jobs === 0,
    ),
  ).toBe(true);
  expect(
    simulate(
      { ...p, prevent: 0, correct: 0, replace: 0, hour: 0 },
      units,
      1,
    ).results.every((r) => r.cost === 0),
  ).toBe(true);
});
