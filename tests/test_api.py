import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sentinel import api
from sentinel.data import COLS, archive, read

client = TestClient(api.app)


def test_protocol():
    assert client.get("/api/health").json()["local"]
    assert client.get("/api/template").text.strip().split(",") == COLS
    assert client.post("/api/compare", json={"epochs": 50000}).status_code == 422
    r = client.post("/api/compare", json={"epochs": 3}).json()
    assert len(r["history"]) == 3 and r["history"][-1]["max_abs"] < 1e-10


def test_no_run(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "OUT", tmp_path)
    assert client.post("/api/predict", content=b"").status_code == 409


@pytest.mark.integration
def test_local_csv():
    assert client.post("/api/predict", content=b"x,y\n1,2").status_code == 422
    a = read(archive("data/CMAPSSData.zip"), "FD001", "test")[24]
    b = pd.DataFrame(a, columns=COLS).to_csv(index=False)
    r = client.post("/api/predict", content=b)
    assert r.status_code == 200 and r.json()["model"] == "MLP"
    assert abs(r.json()["predictions"][0]["rul"] - 28.653) < 0.001
