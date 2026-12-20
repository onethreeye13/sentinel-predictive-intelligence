"""Build a compact table from independent subset runs."""

import json
from pathlib import Path


def aggregate(root):
    r = {}
    for f in sorted(root.rglob("metrics.json")):
        m = json.loads(f.read_text())
        r[m["config"]["subset"]] = {
            "selected": m["selected"],
            "metrics": {
                k: {"rmse": v["test"]["rmse"], "coverage": v["test"]["coverage"]}
                for k, v in m["models"].items()
            },
        }
    return dict(sorted(r.items()))


if __name__ == "__main__":
    Path("web/src/comparisons.json").write_text(
        json.dumps(aggregate(Path("results")), indent=2)
    )
