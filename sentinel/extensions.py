"""Secondary benchmarks using the same frozen settings and fewer candidates."""

import json
import os
from pathlib import Path

import torch
from threadpoolctl import threadpool_limits

from .data import archive
from .evaluate import evaluate
from .train import args, fit

if __name__ == "__main__":
    o = args()
    cfg = json.loads(o.config.read_text())
    z = archive(o.archive)
    torch.set_num_threads(cfg["threads"])
    with threadpool_limits(limits=cfg["threads"]):
        for subset in os.environ.get("SENTINEL_SUBSETS", "FD002,FD003,FD004").split(
            ","
        ):
            if subset not in ("FD002", "FD003", "FD004"):
                raise ValueError(subset)
            c = {
                **cfg,
                "subset": subset,
                "models": ["Mean", "Ridge", "XGBoost", "MLP", "CNN"],
            }
            out = o.out.parent / subset.lower()
            fit(c, z, out)
            evaluate(out, z)
            dest = Path("results") / subset
            dest.mkdir(parents=True, exist_ok=True)
            for filename in ("metrics.json", "predictions.csv"):
                (dest / filename).write_bytes((out / filename).read_bytes())
