export function random(seed: number) {
  let x = seed >>> 0;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
export const defaults = {
  prevent: 2000,
  correct: 9500,
  hour: 380,
  replace: 1200,
  interval: 20,
  fixed: 170,
  capacity: 16,
  threshold: 35,
  caution: 65,
};
export type Plan = typeof defaults;
export function simulate(
  p: Plan,
  units: { id: number; cycles: number; v: number }[],
  q: number,
) {
  const rng = random(71);
  const order = units
    .map((u) => ({
      ...u,
      low: Math.max(0, u.v - q),
      high: u.v + q,
      priority: u.v - (q * p.caution) / 100,
    }))
    .sort((a, b) => a.priority - b.priority);
  const draws = order.map((u) =>
    Array.from({ length: 800 }, () => u.low + (u.high - u.low) * rng()),
  );
  const rules = [
    { name: "Reactive", list: [] as typeof order },
    {
      name: "Fixed interval",
      list: order
        .filter((u) => u.cycles >= p.fixed)
        .sort((a, b) => b.cycles - a.cycles || a.id - b.id),
    },
    { name: "RUL threshold", list: order.filter((u) => u.v <= p.threshold) },
    {
      name: "Interval aware",
      list: order.filter((u) => u.priority <= p.threshold),
    },
  ];
  return {
    order,
    results: rules.map((rule) => {
      const ids = rule.list.slice(0, p.capacity).map((u) => u.id);
      const jobs = ids.length;
      let failures = 0;
      order.forEach((u, i) => {
        if (!ids.includes(u.id))
          failures += draws[i].filter((t) => t <= p.interval).length / 800;
      });
      const downtime = jobs * 3 + failures * 14;
      return {
        policy: rule.name,
        jobs,
        failures,
        downtime,
        ids,
        risk: failures / units.length,
        cost:
          jobs * p.prevent +
          failures * (p.correct + p.replace) +
          p.hour * downtime,
      };
    }),
  };
}
export type Config = {
  task: string;
  features: string;
  layers: number;
  width: number;
  act: string;
  init: string;
  opt: string;
  lr: number;
  epochs: number;
  batch: number;
  l2: number;
  seed: number;
  schedule: string;
};
export const base: Config = {
  task: "Two moons",
  features: "x, y",
  layers: 2,
  width: 8,
  act: "tanh",
  init: "xavier",
  opt: "adam",
  lr: 0.015,
  epochs: 100,
  batch: 16,
  l2: 0.0001,
  seed: 42,
  schedule: "Constant",
};
export type Point = { x: number; y: number; t: number; test: boolean };
export type Log = {
  epoch: number;
  loss: number;
  valid: number;
  metric: number;
  grad: number[];
  update: number;
  lr: number;
};
export const sig = (v: number) =>
  v >= 0 ? 1 / (1 + Math.exp(-v)) : Math.exp(v) / (1 + Math.exp(v));
export function features(x: number, y: number, kind: string) {
  return kind === "x, y"
    ? [x, y]
    : kind === "x only"
      ? [x]
      : [x, y, x * y, x * x, y * y];
}
const arr = <T>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => f(i));
function layer(input: number, output: number, scale: number, r: () => number) {
  const n = (input + 1) * output;
  const w = arr(n, (i) => (i < input * output ? scale * (r() * 2 - 1) : 0));
  return {
    input,
    output,
    w,
    m: arr(n, () => 0),
    v: arr(n, () => 0),
    g: arr(n, () => 0),
  };
}
export class Network {
  r: () => number;
  layers: ReturnType<typeof layer>[];
  points: Point[];
  binary: boolean;
  history: Log[] = [];
  steps = 0;
  activations: number[][] = [];
  constructor(
    public cfg: Config,
    industrial: number[][] = [],
  ) {
    const { task, init, layers, width, seed } = cfg;
    this.r = random(seed);
    this.binary = ["XOR", "Two moons", "Circles"].includes(task);
    const r = this.r;
    this.points =
      task === "Sensors"
        ? industrial.map((v) => ({
            x: v[0],
            y: v[6],
            t: v[v.length - 2],
            test: !!v[v.length - 1],
          }))
        : arr(320, (i) => {
            const test = i % 5 === 0,
              side = i % 2 === 1,
              noise = () => 0.22 * (r() + r() - 1),
              a = r() * Math.PI;
            let x = r() * 3 - 1.5,
              y = r() * 3 - 1.5,
              t = +(x * y < 0);
            if (task === "Two moons") {
              x = (side ? 1 - Math.cos(a) : Math.cos(a)) - 0.5 + noise();
              y = (side ? 0.5 - Math.sin(a) : Math.sin(a)) - 0.25 + noise();
              t = +side;
            }
            if (task === "Circles") {
              const rad = (side ? 0.62 : 1.32) + noise();
              x = Math.cos(2 * a) * rad;
              y = Math.sin(2 * a) * rad;
              t = +side;
            }
            if (task === "Nonlinear") {
              y = 0;
              t = Math.sin(3 * x) + noise() * 0.3;
            }
            if (task === "Time series") {
              const f = (k: number) =>
                Math.sin(k * 0.19) + 0.3 * Math.cos(k * 0.53);
              x = f(i);
              y = f(i + 1);
              t = f(i + 2);
              return { x, y, t, test: i >= 256 };
            }
            return { x, y, t, test };
          });
    this.layers = Array.from({ length: layers + 1 }, (_, i) => {
      const n = i ? width : features(0, 0, cfg.features).length,
        o = i === layers ? 1 : width;
      return layer(
        n,
        o,
        init === "he"
          ? Math.sqrt(6 / n)
          : init === "large"
            ? 3
            : init === "small"
              ? 0.01
              : Math.sqrt(6 / (n + o)),
        r,
      );
    });
  }
  forward(x: number, y: number) {
    const a = [features(x, y, this.cfg.features)],
      kind = this.cfg.act;
    this.layers.forEach(({ input, output, w }, l) => {
      a.push(
        arr(output, (j) => {
          let z = w[input * output + j];
          for (let k = 0; k < input; k++) z += a[l][k] * w[k * output + j];
          return l === this.layers.length - 1
            ? z
            : kind === "relu"
              ? Math.max(0, z)
              : kind === "sigmoid"
                ? sig(z)
                : Math.tanh(z);
        }),
      );
    });
    return a;
  }
  logit(x: number, y: number) {
    return this.forward(x, y).at(-1)![0];
  }
  epoch() {
    const { batch, act, l2, opt, schedule } = this.cfg,
      epoch = this.history.length + 1;
    const lr =
      this.cfg.lr *
      (schedule === "Step decay" ? 0.5 ** Math.floor((epoch - 1) / 25) : 1);
    const train = this.points.filter((v) => !v.test),
      grad = this.layers.map(() => 0);
    for (let i = train.length - 1; i > 0; i--) {
      const j = Math.floor(this.r() * (i + 1));
      [train[i], train[j]] = [train[j], train[i]];
    }
    let update = 0;
    for (let start = 0; start < train.length; start += batch) {
      const part = train.slice(start, start + batch);
      this.layers.forEach((d) => d.g.fill(0));
      for (const { x, y, t } of part) {
        const a = this.forward(x, y),
          v = a.at(-1)![0];
        let delta = [(this.binary ? sig(v) - t : 2 * (v - t)) / part.length];
        for (let l = this.layers.length - 1; l >= 0; l--) {
          const { input: n, output: o, w, g } = this.layers[l];
          const prev = arr(n, (i) => {
            let d = 0;
            for (let j = 0; j < o; j++) {
              g[i * o + j] += a[l][i] * delta[j];
              d += w[i * o + j] * delta[j];
            }
            const h = a[l][i];
            return (
              d *
              (act === "relu"
                ? +(h > 0)
                : act === "sigmoid"
                  ? h * (1 - h)
                  : 1 - h * h)
            );
          });
          for (let j = 0; j < o; j++) g[n * o + j] += delta[j];
          delta = prev;
        }
      }
      this.steps++;
      this.layers.forEach(({ input, output, w, m, v, g }, l) => {
        let norm = 0;
        for (let i = 0; i < w.length; i++) {
          const d = g[i] + (i < input * output ? l2 * w[i] : 0);
          norm += d * d;
          let step = d;
          if (opt === "momentum") step = m[i] = 0.9 * m[i] + d;
          if (opt === "adam") {
            m[i] = 0.9 * m[i] + 0.1 * d;
            v[i] = 0.999 * v[i] + 0.001 * d * d;
            step =
              m[i] /
              (1 - 0.9 ** this.steps) /
              (Math.sqrt(v[i] / (1 - 0.999 ** this.steps)) + 1e-8);
          }
          w[i] -= lr * step;
          update += (lr * step) ** 2;
          if (!Number.isFinite(w[i]) || Math.abs(w[i]) > 1e7)
            throw Error(
              "Training diverged. Reset and lower the learning rate.",
            );
        }
        grad[l] = Math.sqrt(norm);
      });
    }
    let loss = 0,
      valid = 0,
      metric = 0;
    const count = this.points.length - train.length;
    this.activations = this.layers.map(() => []);
    for (const { x, y, t, test } of this.points) {
      const a = this.forward(x, y),
        z = a.at(-1)![0];
      const e = this.binary
        ? Math.max(z, 0) - z * t + Math.log1p(Math.exp(-Math.abs(z)))
        : (z - t) ** 2;
      if (test) {
        valid += e / count;
        metric += (this.binary ? +(+(z >= 0) === t) : e) / count;
      } else {
        loss += e / train.length;
        this.activations.forEach((v, i) => v.push(...a[i + 1]));
      }
    }
    if (!Number.isFinite(loss + valid))
      throw Error("Non-finite loss. Reset to continue.");
    this.history.push({
      epoch,
      loss,
      valid,
      metric: this.binary ? 100 * metric : Math.sqrt(metric),
      grad,
      update: Math.sqrt(update),
      lr,
    });
  }
}
