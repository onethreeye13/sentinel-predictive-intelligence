import { gunzipSync, strFromU8 } from "fflate";
import encoded from "./snapshot.b64?raw";
export type Unit = {
  id: number;
  cycles: number;
  target: number;
  pred: Record<string, number[]>;
  raw: number[][];
  z: number[][];
  pca: number[][];
  scores: number[][];
  ops: number[][];
  ig: number[][];
  occlusion: number[];
};
type Metrics = {
  rmse: number;
  mae: number;
  r2: number;
  nasa: number;
  coverage: number;
  width: number;
  radius: number;
};
type Model = {
  params: number | null;
  ms: number;
  seconds: number;
  test: Metrics;
  validation: Metrics;
  history: { fit: number; valid: number; lr: number; epoch: number }[];
};
type Meta = {
  sensors: string[];
  selected: string;
  ig_model: string;
  config: {
    subset: string;
    seed: number;
    window: number;
    cap: number;
    hidden: number;
    layers: number;
  };
  models: Record<string, Model>;
  variance: number[];
  reference: { mean: number[]; std: number[] };
};
type Data = {
  units: Unit[];
  meta: Meta;
  industrial: number[][];
  checks: {
    summary: {
      numeric: { max_abs: number; relative: number };
      autograd: { max_abs: number };
      update_max: number;
    };
  };
  ablation: {
    change: Record<string, number>;
    rmse: number;
    mae: number;
    n: number;
    epochs: number;
  }[];
};
export const data: Data = JSON.parse(
  strFromU8(
    gunzipSync(Uint8Array.from(atob(encoded.trim()), (c) => c.charCodeAt(0))),
  ),
);
export const { units, meta } = data;
export const keys = Object.keys(meta.models);
export const modelName = (m: string) =>
  (
    ({ Forest: "Random forest", CNN: "1D-CNN", Mean: "Mean RUL" }) as Record<
      string,
      string
    >
  )[m] || m;
export const num = (v: number, d = 1) =>
  v.toLocaleString("en-US", {
    maximumFractionDigits: d,
    minimumFractionDigits: d,
  });
export const eng = (id: number) => "ENG-" + String(id).padStart(3, "0");
export const last = <T>(a: T[]) => a[a.length - 1];
export const avg = (a: number[]) => a.reduce((t, v) => t + v, 0) / a.length;
export const sd = (a: number[]) => {
  const m = avg(a);
  return Math.sqrt(avg(a.map((x) => (x - m) ** 2)));
};
export const risk = (v: number) =>
  v <= 30 ? "Priority" : v <= 60 ? "Watch" : "Stable";
export const c = [
  "#165bea",
  "#008472",
  "#c27412",
  "#2073b5",
  "#e44b21",
  "#7948ba",
  "#447a23",
  "#956700",
];
export const colors: Record<string, string> = {
  Stable: c[1],
  Watch: c[2],
  Priority: c[4],
};
export function download(name: string, content: string, type = "text/plain") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
export function csv(name: string, rows: (string | number | null)[][]) {
  download(
    name + ".csv",
    rows
      .map((row) =>
        row
          .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n"),
    "text/csv",
  );
}
export const json = (n: string, v: unknown) =>
  download(n + ".json", JSON.stringify(v, null, 2), "application/json");
export function fleetCsv() {
  csv("sentinel-predictions", [
    ["unit", "observed_cycles", "benchmark_actual", ...keys],
    ...units.map((u) => [
      u.id,
      u.cycles,
      u.target,
      ...keys.map((k) => last(u.pred[k])),
    ]),
  ]);
}
export function modelCsv() {
  csv("sentinel-results", [
    [
      "model",
      "validation_rmse",
      "test_rmse",
      "mae",
      "r2",
      "nasa",
      "coverage",
      "width",
      "parameters",
      "seconds",
      "ms_per_window",
    ],
    ...keys.map((k) => {
      const r = meta.models[k],
        t = r.test;
      return [
        k,
        r.validation.rmse,
        t.rmse,
        t.mae,
        t.r2,
        t.nasa,
        t.coverage,
        t.width,
        r.params,
        r.seconds,
        r.ms,
      ];
    }),
  ]);
}
export const methods = [
  "Z-score",
  "Isolation forest",
  "PCA residual",
  "Autoencoder",
];
export const doi = "https://doi.org/10.5281/zenodo.15346912";
