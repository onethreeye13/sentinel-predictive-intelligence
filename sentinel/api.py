"""Local only. Serve the built application and controlled research endpoints."""

import csv
import io
import json
import os
import threading
import warnings
from pathlib import Path
from typing import Literal

import numpy as np
import torch
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .check import compare
from .data import COLS, csv_engines, windows
from .models import predict
from .synapse import MLP
from .train import load

app = FastAPI(title="Sentinel · Local research")
OUT = Path(os.environ.get("SENTINEL_RUN", "runs/fd001"))
LOCK = threading.Lock()
torch.set_num_threads(2)


@app.get("/api/health")
def status():
    return {"local": True, "trained": (OUT / "selection.json").exists()}


@app.get("/api/template")
def template():
    f = io.StringIO()
    csv.writer(f).writerow(COLS)
    return Response(
        f.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="template.csv"'},
    )


@app.post("/api/predict")
async def infer(request: Request, model: str = ""):
    if not (OUT / "selection.json").exists():
        raise HTTPException(409, "Train a local run first")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 8_000_000:
            raise HTTPException(413, "CSV exceeds 8 MB")
        raw.extend(chunk)
    if not LOCK.acquire(False):
        raise HTTPException(429, "A local experiment is running")
    try:
        meta = json.loads((OUT / "selection.json").read_text())
        cfg = meta["config"]
        model = model or meta["selected"]
        if model not in meta["models"]:
            raise HTTPException(422, "Unknown model")
        with warnings.catch_warnings():
            warnings.simplefilter("error")
            engines = csv_engines(bytes(raw))
        norm, m = load(OUT, meta), load(OUT, meta, model)
        x = np.stack(
            [
                windows(norm(b[-cfg["window"] :]), cfg["window"])[-1]
                for b in engines.values()
            ]
        )
        pred = predict(m, x, cfg)
        return dict(
            subset=cfg["subset"],
            model=model,
            predictions=[
                dict(unit=u, cycle=len(b), rul=float(p))
                for (u, b), p in zip(engines.items(), pred)
            ],
        )
    except (ValueError, TypeError, Warning, OverflowError) as e:
        raise HTTPException(422, str(e)[:180]) from e
    finally:
        LOCK.release()


class Experiment(BaseModel):
    seed: int = Field(42, ge=0, le=99999)
    width: int = Field(8, ge=1, le=32)
    layers: int = Field(2, ge=1, le=4)
    epochs: int = Field(10, ge=1, le=60)
    batch: int = Field(16, ge=4, le=128)
    lr: float = Field(0.01, ge=0.00001, le=0.1)
    opt: Literal["sgd", "momentum", "adam"] = "adam"
    act: Literal["tanh", "sigmoid", "relu"] = "tanh"
    l2: float = Field(0, ge=0, le=0.1)
    init: Literal["he", "xavier", "small"] = "xavier"


@app.post("/api/compare")
def benchmark(c: Experiment):
    if not LOCK.acquire(False):
        raise HTTPException(429, "A local experiment is running")
    try:
        x = np.random.default_rng(c.seed).uniform(-1, 1, (128, 2))
        y = (x[:, :1] * x[:, 1:] < 0).astype(float)
        m = MLP([2] + [c.width] * c.layers + [1], c.act, "bce", c.seed, c.init, c.l2)
        return dict(
            task="XOR · 128 seeded points",
            config=c.model_dump(),
            history=compare(m, x, y, c.epochs, c.lr, c.batch, c.opt, c.seed),
        )
    finally:
        LOCK.release()


if Path("web/dist/index.html").is_file():
    app.mount("/", StaticFiles(directory="web/dist", html=True), name="web")
