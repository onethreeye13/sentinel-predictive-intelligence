import math

import numpy as np
from sklearn.metrics import r2_score


def measure(y, p):
    e = np.asarray(p, dtype=float) - np.asarray(y, dtype=float)
    return dict(
        mae=float(abs(e).mean()),
        rmse=float(np.sqrt(np.mean(e**2))),
        r2=float(r2_score(y, p)),
        nasa=float(np.expm1(np.where(e < 0, -e / 13, e / 10)).sum()),
    )


def radius(y, p, coverage=0.9):
    scores = np.sort(abs(np.asarray(y) - p))
    k = math.ceil((len(scores) + 1) * coverage)
    if k > len(scores):
        raise ValueError("Insufficient independent calibration units")
    return float(scores[k - 1])


def interval(y, p, q):
    lo = np.maximum(0, p - q)
    hi = p + q
    return dict(
        radius=q,
        coverage=float(np.mean((lo <= y) & (y <= hi))),
        width=float(np.mean(hi - lo)),
    )
