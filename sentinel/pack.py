"""Build the small, portable, attributed snapshot for Vite."""

import base64
import gzip
import json
from pathlib import Path

from .train import args

if __name__ == "__main__":
    o = args()
    data = json.loads((o.out / "snapshot.json").read_text())
    data["checks"] = json.loads(Path("results/gradients.json").read_text())
    data["ablation"] = (
        json.loads((o.out / "ablation.json").read_text())
        if (o.out / "ablation.json").is_file()
        else []
    )
    b = gzip.compress(
        json.dumps(data, allow_nan=False, separators=(",", ":")).encode(), mtime=0
    )
    Path("web/src/snapshot.b64").write_bytes(base64.b64encode(b))
