"""Score a frozen run. Targets are joined only after all predictions."""

import csv
import json
import time

import joblib
import numpy as np
import torch
from sklearn.decomposition import PCA
from threadpoolctl import threadpool_limits

from .data import archive, digest, read, targets, windows
from .diagnostics import Reference, integrated, occlusion
from .metrics import interval, measure
from .models import DEEP, predict
from .train import args, load, save


def pack(x, d=3):
    return np.round(np.asarray(x, dtype=float), d).tolist()


def evaluate(out, z):
    meta = json.loads((out / "selection.json").read_text())
    c = meta["config"]
    torch.set_num_threads(c["threads"])
    norm = load(out, meta)
    train = read(z, c["subset"], "train")
    a = [train[u] for u in meta["engines"]["fit"]]
    ref = Reference(norm(np.vstack([b[:30] for b in a])), c["seed"])
    pca = PCA(2).fit(norm(np.vstack(a)))
    joblib.dump((ref, pca), out / "diagnostics.joblib")
    meta["diagnostics_sha256"] = digest((out / "diagnostics.joblib").read_bytes())
    test = read(z, c["subset"], "test")
    n = [len(b) for b in test.values()]
    ends = np.cumsum(n) - 1
    x = np.vstack([windows(norm(b), c["window"]) for b in test.values()])
    diag = ref.score(x[:, -1])
    proj = pca.transform(x[:, -1])
    meta["variance"] = pack(pca.explained_variance_ratio_, 5)
    meta["reference"] = {"mean": pack(ref.mean, 6), "std": pack(ref.std, 6)}
    meta["ig_model"] = min(
        (k for k in meta["models"] if k in DEEP and k != "MLP"),
        key=lambda k: meta["models"][k]["validation"]["rmse"],
        default=None,
    )
    pred = {}
    for name, r in meta["models"].items():
        m = load(out, meta, name)
        predict(m, x[ends[:5]], c)
        start = time.perf_counter()
        pred[name] = predict(m, x, c)
        r["ms"] = 1000 * (time.perf_counter() - start) / len(x)
        if name == meta["selected"]:
            impact = occlusion(m, x[ends], c)
        if name == meta["ig_model"]:
            ig = integrated(m, x[ends], c)
    y = targets(z, c["subset"])
    for name, r in meta["models"].items():
        p = pred[name][ends]
        r["test"] = {**measure(y, p), **interval(y, p, r["radius"])}
        print(name, r["test"], flush=True)
    rows = []
    for i, (u, b) in enumerate(test.items()):
        sl = slice(ends[i] + 1 - len(b), ends[i] + 1)
        rows.append(
            dict(
                id=u,
                cycles=len(b),
                target=int(y[i]),
                ops=b[:, 2:5].tolist(),
                raw=b[:, norm.keep + 5].tolist(),
                z=pack(x[sl, -1]),
                pca=pack(proj[sl]),
                scores=pack(diag[sl], 5),
                occlusion=pack(impact[i]),
                ig=pack(ig[i], 5) if meta["ig_model"] else [],
                pred={k: pack(v[sl]) for k, v in pred.items()},
            )
        )
    # Light lab example: engine-disjoint samples within fit only.
    lab = []
    for i, b in enumerate(a):
        for t in range(29, len(b), 19):
            lab.append(
                [
                    *pack(norm(b[t - 29 : t + 1]).mean(0)),
                    min(len(b) - 1 - t, c["cap"]) / c["cap"],
                    int(i % 5 == 0),
                ]
            )
    save(out / "metrics.json", meta)
    with (out / "predictions.csv").open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["unit", "cycle", "actual", *pred])
        for i, (u, t) in enumerate(test.items()):
            writer.writerow([u, len(t), y[i], *[v[ends[i]] for v in pred.values()]])
    (out / "snapshot.json").write_text(
        json.dumps(
            dict(meta=meta, units=rows, industrial=lab),
            separators=(",", ":"),
            allow_nan=False,
        )
    )


if __name__ == "__main__":
    opt = args()
    with threadpool_limits(limits=2):
        evaluate(opt.out, archive(opt.archive))
