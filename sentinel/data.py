"""Verified data acquisition and engine-local causal feature construction."""

import hashlib
import io
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler

SHA = "74bef434a34db25c7bf72e668ea4cd52afe5f2cf8e44367c55a82bfd91a5a34f"
URLS = [
    "https://data.nasa.gov/docs/legacy/CMAPSSData.zip",
    "https://zenodo.org/records/15346912/files/CMAPSSData.zip?download=1",
]
COUNTS = {
    "FD001": (100, 100),
    "FD002": (260, 259),
    "FD003": (100, 100),
    "FD004": (249, 248),
}
COLS = ["unit", "cycle", "op1", "op2", "op3"] + [f"s{i}" for i in range(1, 22)]


def digest(b):
    return hashlib.sha256(b).hexdigest()


def archive(path):
    p = Path(path)
    if not p.exists():
        for url in URLS:
            try:
                with urllib.request.urlopen(url, timeout=90) as f:
                    b = f.read(16_000_000)
                if digest(b) == SHA:
                    p.parent.mkdir(parents=True, exist_ok=True)
                    p.write_bytes(b)
                    break
            except OSError:
                continue
        else:
            raise OSError(
                "Download the pinned CMAPSSData.zip manually and verify SHA-256."
            )
    b = p.read_bytes()
    if digest(b) != SHA:
        raise ValueError("C-MAPSS archive checksum mismatch")
    return zipfile.ZipFile(io.BytesIO(b))


def group(a):
    if a.ndim != 2 or not len(a) or a.shape[1] != 26 or not np.isfinite(a).all():
        raise ValueError("Expected finite numeric values in 26 columns")
    if (
        (a[:, :2] < 1).any()
        or (a[:, :2] != np.floor(a[:, :2])).any()
        or (a[:, :2] > 2**31 - 1).any()
    ):
        raise ValueError("Unit and cycle must be positive 32-bit integers")
    if (np.diff(a[:, 0]) < 0).any():
        raise ValueError("Sort rows by unit, cycle")
    engines = {}
    for b in np.split(a, np.flatnonzero(np.diff(a[:, 0])) + 1):
        if not np.array_equal(b[:, 1], np.arange(1, len(b) + 1)):
            raise ValueError("Cycles must start at 1 without gaps or duplicates")
        engines[int(b[0, 0])] = b
    return engines


def csv_engines(b):
    df = pd.read_csv(io.BytesIO(b), index_col=False)
    if list(df) != COLS or len(df) > 50000:
        raise ValueError("Use template columns in order, up to 50,000 rows")
    return group(df.to_numpy(dtype=float))


def read(z, subset, split):
    a = group(np.loadtxt(z.open(f"{split}_{subset}.txt")))
    if list(a) != list(range(1, COUNTS[subset][int(split == "test")] + 1)):
        raise ValueError("Unit mismatch")
    return a


def targets(z, subset):
    y = np.loadtxt(z.open(f"RUL_{subset}.txt"))
    if y.shape != (COUNTS[subset][1],) or not np.isfinite(y).all() or (y < 0).any():
        raise ValueError("Invalid RUL")
    return y


def partition(engines, seed):
    ids = np.random.default_rng(seed).permutation(list(engines))
    return tuple(
        {int(i): engines[i] for i in part}
        for part in np.split(ids, [int(0.65 * len(ids)), int(0.8 * len(ids))])
    )


class Normalize:
    """Regime-specific centering and shared within-regime scale."""

    def __init__(self, a, regimes=1):
        self.ops = StandardScaler().fit(a[:, 2:5])
        self.km = (
            KMeans(regimes, n_init=5, random_state=42).fit(
                self.ops.transform(a[:, 2:5])
            )
            if regimes > 1
            else None
        )
        r = self.regime(a)
        self.means = np.stack([a[r == i, 5:].mean(0) for i in range(regimes)])
        self.sd = (a[:, 5:] - self.means[r]).std(0)
        self.keep = np.flatnonzero(self.sd > 0.002)
        self.names = [f"s{i + 1}" for i in self.keep]
        if len(self.keep) < 3:
            raise ValueError("Too few varying channels")

    def regime(self, a):
        return (
            self.km.predict(self.ops.transform(a[:, 2:5]))
            if self.km
            else np.zeros(len(a), int)
        )

    def __call__(self, a):
        return (
            (a[:, 5:] - self.means[self.regime(a)])[:, self.keep] / self.sd[self.keep]
        ).astype("f")


def windows(x, w):
    """One window per cycle. Left-pad with the first available reading."""
    return (
        np.lib.stride_tricks.sliding_window_view(
            np.pad(x, ((w - 1, 0), (0, 0)), mode="edge"), w, axis=0
        )
        .transpose(0, 2, 1)
        .copy()
    )


def examples(engines, norm, c, split, min_cycle=1):
    rng = np.random.default_rng(c["seed"] + 11)
    X, Y, ids = [], [], []
    for u, a in engines.items():
        y = np.arange(len(a) - 1, -1, -1)
        idx = np.arange(max(min_cycle, c["window"]) - 1, len(a))
        if not len(idx):
            raise ValueError("Training sequence shorter than window")
        if split != "fit":
            idx = idx[(y[idx] > 0) & (y[idx] <= 150)]
        if split == "valid":
            idx = idx[::4]
        if split == "cal":
            idx = rng.choice(idx, size=1)
        X.append(windows(norm(a), c["window"])[idx])
        Y.append(np.minimum(y[idx], c["cap"]) if split == "fit" else y[idx])
        ids.extend([u] * len(idx))
    return np.concatenate(X), np.concatenate(Y).astype("f"), np.array(ids)
