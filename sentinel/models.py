import copy
import time

import numpy as np
import torch
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from torch import nn

DEEP = ("MLP", "LSTM", "GRU", "CNN")


def features(x):
    return np.hstack(
        [x[:, -1], x.mean(1), x.std(1), x[:, -5:].mean(1) - x[:, :5].mean(1)]
    )


def baseline(name, c):
    if name == "Mean":
        return DummyRegressor()
    if name == "Ridge":
        return Ridge(alpha=20)
    if name == "Forest":
        return RandomForestRegressor(
            n_estimators=80,
            max_depth=14,
            min_samples_leaf=5,
            random_state=c["seed"],
            n_jobs=c["threads"],
        )
    if name == "XGBoost":
        from xgboost import XGBRegressor

        return XGBRegressor(
            n_estimators=160,
            max_depth=4,
            learning_rate=0.055,
            colsample_bytree=0.8,
            subsample=0.85,
            random_state=c["seed"],
            n_jobs=c["threads"],
        )
    raise ValueError(name)


class Sequence(nn.Module):
    def __init__(self, name, d, c):
        super().__init__()
        h, L, p = c["hidden"], c["layers"], c["dropout"]
        self.name = name
        if name in ("GRU", "LSTM"):
            self.body = getattr(nn, name)(
                d, h, L, dropout=p if L > 1 else 0, batch_first=True
            )
        else:
            layers = []
            for i in range(L):
                if name == "CNN":
                    layers.extend(
                        [
                            nn.Conv1d(h if i else d, h, 5, padding=2),
                            nn.ReLU(),
                            nn.Dropout(p),
                        ]
                    )
                elif name == "MLP":
                    layers.extend(
                        [nn.Linear(h if i else 4 * d, h), nn.ReLU(), nn.Dropout(p)]
                    )
                else:
                    raise ValueError(name)
            self.body = nn.Sequential(*layers)
        self.head = nn.Sequential(
            nn.Dropout(p if name in ("GRU", "LSTM") else 0), nn.Linear(h, 1)
        )

    def forward(self, x):
        if self.name == "MLP":
            z = torch.cat(
                (
                    x[:, -1],
                    x.mean(1),
                    x.std(1, correction=0),
                    x[:, -5:].mean(1) - x[:, :5].mean(1),
                ),
                1,
            )
            z = self.body(z)
        elif self.name == "CNN":
            z = self.body(x.transpose(1, 2)).mean(2)
        else:
            z = self.body(x)[0][:, -1]
        return self.head(z).flatten()


def predict(model, x, c):
    if isinstance(model, nn.Module):
        model.eval()
        with torch.no_grad():
            out = (
                torch.cat(
                    [
                        model(t.to(c["device"])).cpu()
                        for t in torch.from_numpy(x).split(512)
                    ]
                ).numpy()
                * c["cap"]
            )
    else:
        out = model.predict(features(x))
    return np.clip(out.astype(float), 0, c["cap"])


def train(name, fit, val, c):
    x, y, _ = fit
    vx, vy, _ = val
    start = time.perf_counter()
    hist = []
    torch.manual_seed(c["seed"])
    if name not in DEEP:
        model = baseline(name, c).fit(features(x), y)
        params = {"Mean": 1, "Ridge": 4 * x.shape[-1] + 1}.get(name)
    else:
        model = Sequence(name, x.shape[-1], c).to(c["device"])
        params = sum(p.numel() for p in model.parameters())
        opt = torch.optim.AdamW(
            model.parameters(), lr=c["lr"], weight_decay=c["weight_decay"]
        )
        scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(
            opt, factor=0.5, patience=2
        )
        tx, ty = (
            torch.from_numpy(x).to(c["device"]),
            torch.from_numpy(y).to(c["device"]) / c["cap"],
        )
        best = float("inf")
        for epoch in range(c["epochs"]):
            model.train()
            total = 0.0
            for b in torch.randperm(len(y)).split(c["batch"]):
                opt.zero_grad()
                loss = (model(tx[b]) - ty[b]).square().mean()
                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), c["clip"])
                opt.step()
                total += loss.item() * len(b)
            v = float(np.sqrt(np.mean((predict(model, vx, c) - vy) ** 2)))
            hist.append(
                dict(
                    epoch=epoch + 1,
                    fit=float(np.sqrt(total / len(y)) * c["cap"]),
                    valid=v,
                    lr=opt.param_groups[0]["lr"],
                )
            )
            scheduler.step(v)
            if v < best:
                best, state, at = v, copy.deepcopy(model.state_dict()), epoch
            if epoch - at >= c["patience"]:
                break
        model.load_state_dict(state)
        model.eval()
    return model, dict(params=params, seconds=time.perf_counter() - start, history=hist)
