"""A float64 MLP with no autodiff dependency. Rows are examples."""

import numpy as np


def sigmoid(x):
    return np.exp(-np.logaddexp(0.0, -x))


def activate(x, kind):
    if kind == "relu":
        return np.maximum(x, 0.0)
    if kind == "tanh":
        return np.tanh(x)
    if kind == "sigmoid":
        return sigmoid(x)
    if kind == "linear":
        return x
    raise ValueError(kind)


def derivative(z, a, kind):
    if kind == "relu":
        return (z > 0).astype(float)
    if kind == "tanh":
        return 1 - a * a
    if kind == "sigmoid":
        return a * (1 - a)
    if kind == "linear":
        return np.ones_like(z)
    raise ValueError(kind)


class MLP:
    def __init__(self, dims, act="tanh", loss="bce", seed=42, init="xavier", l2=0.0):
        self.act, self.loss, self.l2 = act, loss, l2
        self.params = []
        rng = np.random.default_rng(seed)
        for i, j in zip(dims, dims[1:]):
            scale = {
                "he": (2 / i) ** 0.5,
                "xavier": (2 / (i + j)) ** 0.5,
                "small": 0.01,
                "large": 2.0,
            }[init]
            self.params.extend([rng.normal(0, scale, (i, j)), np.zeros(j)])
        self.m = [np.zeros_like(p) for p in self.params]
        self.v = [p.copy() for p in self.m]
        self.t = 0

    def forward(self, x):
        self.a, self.z = [x], []
        for i in range(0, len(self.params), 2):
            z = self.a[-1] @ self.params[i] + self.params[i + 1]
            self.z.append(z)
            self.a.append(z if i == len(self.params) - 2 else activate(z, self.act))
        return self.z[-1]

    def objective(self, x, y):
        z = self.forward(x)
        if y.shape != z.shape:
            raise ValueError("Target shape must equal output shape")
        if self.loss == "bce":
            per = np.logaddexp(0.0, z) - y * z
        elif self.loss == "mse":
            per = (z - y) ** 2
        else:
            raise ValueError(self.loss)
        return float(
            per.mean() + self.l2 / 2 * sum(np.sum(w * w) for w in self.params[::2])
        )

    def backward(self, y):
        z = self.z[-1]
        g = (sigmoid(z) - y if self.loss == "bce" else 2 * (z - y)) / y.size
        grads = [None] * len(self.params)
        for i in reversed(range(len(self.z))):
            w = self.params[2 * i]
            grads[2 * i] = self.a[i].T @ g + self.l2 * w
            grads[2 * i + 1] = g.sum(0)
            if i:
                g = (g @ w.T) * derivative(self.z[i - 1], self.a[i], self.act)
        return grads

    def step(self, grads, lr, opt="adam"):
        self.t += 1
        for j, (p, g) in enumerate(zip(self.params, grads)):
            if opt == "sgd":
                d = g
            elif opt == "momentum":
                self.m[j] = 0.9 * self.m[j] + g
                d = self.m[j]
            elif opt == "adam":
                self.m[j] = 0.9 * self.m[j] + 0.1 * g
                self.v[j] = 0.999 * self.v[j] + 0.001 * g * g
                d = (self.m[j] / (1 - 0.9**self.t)) / (
                    np.sqrt(self.v[j] / (1 - 0.999**self.t)) + 1e-8
                )
            else:
                raise ValueError(opt)
            p -= lr * d

    def epoch(self, x, y, order, batch, lr, opt):
        for i in range(0, len(order), batch):
            ix = order[i : i + batch]
            self.objective(x[ix], y[ix])
            self.step(self.backward(y[ix]), lr, opt)
