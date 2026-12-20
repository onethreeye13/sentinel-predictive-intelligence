import json
from pathlib import Path

import numpy as np
import pytest
import torch
from sklearn.metrics import mean_squared_error

from sentinel.data import archive, read, windows
from sentinel.diagnostics import Reference, integrated, occlusion
from sentinel.metrics import interval, measure, radius
from sentinel.models import DEEP, Sequence, predict
from sentinel.train import load

CFG = json.loads(Path("configs/fd001.json").read_text())
RUN = Path("runs/fd001")


def test_scoring():
    m = measure([13, 0], [0, 10])
    assert np.isclose(m["nasa"], 2 * np.expm1(1))
    assert m["mae"] == 11.5
    assert np.isclose(m["rmse"], np.sqrt(mean_squared_error([13, 0], [0, 10])))
    assert measure([1, 2], [1, 2])["r2"] == 1


def test_calibration():
    assert radius(np.arange(20), np.zeros(20)) == 18
    with pytest.raises(ValueError):
        radius(np.arange(3), np.zeros(3))
    m = interval(np.array([0, 10]), np.array([1, 5]), 2)
    assert m["coverage"] == 0.5 and m["width"] == 3.5


@pytest.mark.parametrize("name", DEEP)
def test_shapes(name):
    x = np.random.default_rng(5).normal(size=(8, 30, 14)).astype("f")
    m = Sequence(name, 14, CFG)
    p = predict(m, x, CFG)
    assert p.shape == (8,)
    assert np.all((0 <= p) & (p <= 125))
    np.testing.assert_array_equal(p, predict(m, x, CFG))
    assert occlusion(m, x, CFG).shape == (8, 14)


def test_reference():
    x = np.random.default_rng(0).normal(size=(130, 6)).astype("f")
    d = Reference(x, 22)
    s = d.score(x)
    assert s.shape == (130, 8) and np.isfinite(s).all()
    assert np.all((s[:, :4] >= 0) & (s[:, :4] <= 1))
    assert np.all(d.score(x[:3] + 500)[:, [0, 2, 3]] >= 0.98)


def test_integral():
    m = torch.nn.Sequential(
        torch.nn.Flatten(), torch.nn.Linear(12, 1), torch.nn.Flatten(0)
    )
    x = np.ones((3, 4, 3), dtype="f")
    a = integrated(m, x, CFG, 4)
    expected = (m(torch.tensor(x)) - m(torch.tensor(x) * 0)).detach().numpy() * CFG[
        "cap"
    ]
    np.testing.assert_allclose(a.sum((1, 2)), expected, atol=0.0001)


def test_tampered_checkpoint(tmp_path):
    (tmp_path / "normalize.joblib").write_bytes(b"wrong")
    with pytest.raises(ValueError):
        load(tmp_path, {"sha256": {"normalize.joblib": "oops"}})


def test_disk_metrics():
    p = np.loadtxt("results/predictions.csv", skiprows=1, delimiter=",")
    r = json.loads(Path("results/metrics.json").read_text())
    assert r["selected"] == min(
        r["models"], key=lambda k: r["models"][k]["validation"]["rmse"]
    )
    for j, k in enumerate(r["models"]):
        for n, v in measure(p[:, 2], p[:, j + 3]).items():
            assert np.isclose(v, r["models"][k]["test"][n])


@pytest.mark.integration
@pytest.mark.parametrize("name", CFG["models"])
def test_reloaded_causality(name):
    manifest = json.loads((RUN / "selection.json").read_text())
    engine = read(archive("data/CMAPSSData.zip"), "FD001", "test")[24]
    m = load(RUN, manifest, name)
    norm = load(RUN, manifest)

    def run(a):
        return predict(m, windows(norm(a), 30), CFG)

    p = run(engine)
    np.testing.assert_allclose(p[:75], run(engine[:75]), atol=0.0002)
    ref = np.loadtxt(RUN / "predictions.csv", skiprows=1, delimiter=",")
    assert np.isclose(ref[23, 3 + CFG["models"].index(name)], p[-1], atol=0.0002)


@pytest.mark.parametrize("subset", ["FD001", "FD002", "FD003", "FD004"])
def test_all_official_endpoints(subset):
    root = Path("results") if subset == "FD001" else Path("results") / subset
    p = np.loadtxt(root / "predictions.csv", skiprows=1, delimiter=",")
    r = json.loads((root / "metrics.json").read_text())
    assert len(p) == {"FD001": 100, "FD002": 259, "FD003": 100, "FD004": 248}[subset]
    assert r["selected"] == min(
        r["models"], key=lambda k: r["models"][k]["validation"]["rmse"]
    )
    for j, k in enumerate(r["models"]):
        t = r["models"][k]["test"]
        for n, v in {
            **measure(p[:, 2], p[:, j + 3]),
            **interval(p[:, 2], p[:, j + 3], t["radius"]),
        }.items():
            assert np.isclose(v, t[n])
