"""Descriptive reference scores and model-specific sensitivity."""

import numpy as np
import torch
from sklearn.decomposition import PCA
from sklearn.ensemble import IsolationForest
from torch import nn

from .models import predict


def reconstruction(pca, x):
    return np.mean((x - pca.inverse_transform(pca.transform(x))) ** 2, 1)


class Reference:
    def __init__(self, x, seed):
        self.mean = x.mean(0)
        self.std = np.maximum(1e-5, x.std(0))
        self.pca = PCA(3).fit(x)
        self.forest = IsolationForest(n_estimators=80, random_state=seed).fit(x)
        torch.manual_seed(seed)
        self.ae = nn.Sequential(
            nn.Linear(x.shape[1], 10),
            nn.Tanh(),
            nn.Linear(10, 3),
            nn.Tanh(),
            nn.Linear(3, 10),
            nn.Tanh(),
            nn.Linear(10, x.shape[1]),
        )
        opt = torch.optim.Adam(self.ae.parameters(), lr=0.008)
        tx = torch.from_numpy(x)
        for _ in range(28):
            for batch in torch.randperm(len(x)).split(128):
                opt.zero_grad()
                loss = (self.ae(tx[batch]) - tx[batch]).square().mean()
                loss.backward()
                opt.step()
        self.ae.eval()
        self.sorted = np.sort(self.raw(x), axis=0)

    def raw(self, x):
        with torch.no_grad():
            out = self.ae(torch.from_numpy(x)).numpy()
        return np.stack(
            [
                np.max(np.abs((x - self.mean) / self.std), 1),
                -self.forest.score_samples(x),
                reconstruction(self.pca, x),
                np.mean((x - out) ** 2, 1),
            ],
            1,
        )

    def score(self, x):
        raw = self.raw(x)
        rank = np.stack(
            [
                np.searchsorted(s, r, side="right") / len(s)
                for s, r in zip(self.sorted.T, raw.T)
            ],
            1,
        )
        return np.hstack([rank, raw])


def occlusion(m, x, c):
    base = predict(m, x, c)
    changes = []
    for j in range(x.shape[-1]):
        variant = x.copy()
        variant[:, :, j] = 0
        changes.append(base - predict(m, variant, c))
    return np.stack(changes, axis=1)


def integrated(m, x, c, steps=40):
    """Midpoint quadrature from the training mean. Unclipped output in cycles."""
    m.eval()
    t = torch.tensor(x, device=c["device"])
    g = torch.zeros_like(t)
    with (
        torch.backends.mkldnn.flags(enabled=False),
        torch.backends.cudnn.flags(enabled=False),
    ):
        for i in range(steps):
            u = (t * ((i + 0.5) / steps)).requires_grad_()
            g += torch.autograd.grad(m(u).sum(), u)[0].detach()
    return (g * t * c["cap"] / steps).cpu().numpy()
