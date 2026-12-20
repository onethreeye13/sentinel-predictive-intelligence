"""Fit and select on development engines only. No test file access."""

import argparse
import json
import os
from pathlib import Path

import joblib
import numpy as np
import torch
from threadpoolctl import threadpool_limits

from .data import Normalize, archive, digest, examples, partition, read
from .metrics import measure, radius
from .models import Sequence, predict, train


def save(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False) + "\n")


def fit(c, z, out):
    out.mkdir(exist_ok=True, parents=True)
    a, b, d = partition(read(z, c["subset"], "train"), c["seed"])
    norm = Normalize(
        np.vstack(list(a.values())), 6 if c["subset"] in ("FD002", "FD004") else 1
    )
    joblib.dump(norm, out / "normalize.joblib")
    fit = examples(a, norm, c, "fit")
    val = examples(b, norm, c, "valid")
    cal = examples(d, norm, c, "cal")
    stats = {}
    manifest = dict(
        config=c,
        engines=dict(fit=list(a), validation=list(b), calibration=list(d)),
        sensors=norm.names,
        dropped=[f"s{i + 1}" for i in range(21) if i not in norm.keep],
        windows=[len(s[1]) for s in (fit, val, cal)],
        models=stats,
    )
    print(manifest, flush=True)
    for name in c["models"]:
        print("Fitting", name, flush=True)
        m, r = train(name, fit, val, c)
        r["validation"] = measure(val[1], predict(m, val[0], c))
        path = out / (name + (".pt" if isinstance(m, Sequence) else ".joblib"))
        if isinstance(m, Sequence):
            torch.save(m.state_dict(), path)
        else:
            joblib.dump(m, path, compress=3)
        r["path"] = path.name
        stats[name] = r
        print(name, r["seconds"], len(r["history"]), r["validation"], flush=True)
    manifest["selected"] = min(stats, key=lambda k: stats[k]["validation"]["rmse"])
    manifest["sha256"] = {
        p.name: digest(p.read_bytes())
        for p in out.iterdir()
        if p.suffix in (".pt", ".joblib")
    }
    for name, r in stats.items():
        m = load(out, manifest, name)
        r["radius"] = radius(cal[1], predict(m, cal[0], c))
    save(out / "selection.json", manifest)
    print("Frozen", manifest["selected"])
    return manifest


def load(out, manifest, name=None):
    p = out / (manifest["models"][name]["path"] if name else "normalize.joblib")
    if digest(p.read_bytes()) != manifest["sha256"][p.name]:
        raise ValueError("Checkpoint checksum mismatch")
    if p.suffix == ".joblib":
        return joblib.load(p)
    c = manifest["config"]
    m = Sequence(name, len(manifest["sensors"]), c)
    m.load_state_dict(torch.load(p, map_location="cpu", weights_only=True))
    return m.eval().to(c["device"])


def args():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, default=Path("configs/fd001.json"))
    parser.add_argument(
        "--archive", default=os.getenv("SENTINEL_DATA", "data/CMAPSSData.zip")
    )
    parser.add_argument(
        "--out", type=Path, default=Path(os.getenv("SENTINEL_RUN", "runs/fd001"))
    )
    return parser.parse_args()


if __name__ == "__main__":
    opts = args()
    c = json.loads(opts.config.read_text())
    torch.set_num_threads(c["threads"])
    with threadpool_limits(limits=c["threads"]):
        fit(c, archive(opts.archive), opts.out)
