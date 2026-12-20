"""Fixed MLP sensitivity experiments. Never open the test files."""

import json

import numpy as np
import torch

from .data import Normalize, archive, examples, partition, read
from .metrics import measure
from .models import predict, train
from .train import args, save


def run(c, z):
    a, b, _ = partition(read(z, c["subset"], "train"), c["seed"])
    norm = Normalize(np.vstack(list(a.values())))
    rows = []
    for edit in ({}, {"window": 15}, {"window": 45}, {"dropout": 0.0}, {"hidden": 16}):
        cfg = {**c, **edit}
        val = examples(b, norm, cfg, "valid", min_cycle=45)
        m, r = train("MLP", examples(a, norm, cfg, "fit"), val, cfg)
        rows.append(
            dict(
                change=edit,
                epochs=len(r["history"]),
                n=len(val[1]),
                **measure(val[1], predict(m, val[0], cfg)),
            )
        )
        print(rows[-1], flush=True)
    return rows


if __name__ == "__main__":
    opt = args()
    c = json.loads(opt.config.read_text())
    assert c["subset"] == "FD001"
    torch.set_num_threads(c["threads"])
    opt.out.mkdir(exist_ok=True, parents=True)
    save(opt.out / "ablation.json", run(c, archive(opt.archive)))
