"""Compare centered differences, NumPy and PyTorch on exactly the same tensors."""

import json

import numpy as np
import torch
from torch.nn import functional as F

from .synapse import MLP


def flat(p):
    return np.concatenate([np.asarray(v).ravel() for v in p])


def difference(a, b):
    return {
        "max_abs": float(np.max(np.abs(a - b))),
        "relative": float(
            np.linalg.norm(a - b) / max(1e-15, np.linalg.norm(a) + np.linalg.norm(b))
        ),
    }


def numerical(m, x, y, h=1e-5):
    result = []
    for p in m.params:
        for i in np.ndindex(p.shape):
            orig = p[i]
            p[i] = orig + h
            pos = m.objective(x, y)
            p[i] = orig - h
            neg = m.objective(x, y)
            p[i] = orig
            result.append((pos - neg) / (2 * h))
    return np.array(result)


def torch_loss(m, pars, x, y):
    z = torch.as_tensor(x)
    for i in range(0, len(pars), 2):
        z = z @ pars[i] + pars[i + 1]
        if i < len(pars) - 2:
            z = {
                "tanh": torch.tanh,
                "relu": torch.relu,
                "sigmoid": torch.sigmoid,
                "linear": lambda v: v,
            }[m.act](z)
    f = F.binary_cross_entropy_with_logits if m.loss == "bce" else F.mse_loss
    loss = f(z, torch.as_tensor(y)) + m.l2 / 2 * sum((w * w).sum() for w in pars[::2])
    return z, loss


def compare(m, x, y, epochs=6, lr=0.01, batch=4, opt="adam", seed=42):
    pars = [torch.tensor(p, requires_grad=True) for p in m.params]
    optim = (
        torch.optim.Adam(pars, lr=lr)
        if opt == "adam"
        else torch.optim.SGD(pars, lr=lr, momentum=0.9 if opt == "momentum" else 0)
    )
    rng = np.random.default_rng(seed)
    rows = []
    for _ in range(epochs):
        order = rng.permutation(len(x))
        for i in range(0, len(x), batch):
            ix = order[i : i + batch]
            m.objective(x[ix], y[ix])
            m.step(m.backward(y[ix]), lr, opt)
            optim.zero_grad()
            torch_loss(m, pars, x[ix], y[ix])[1].backward()
            optim.step()
        a = m.objective(x, y)
        b = torch_loss(m, pars, x, y)[1].item()
        diff = difference(flat(m.params), flat([p.detach() for p in pars]))
        rows.append(dict(numpy=a, torch=b, **diff))
    return rows


def check(act="tanh", loss="bce"):
    rng = np.random.default_rng(7)
    x = rng.normal(size=(11, 3))
    y = (x[:, 0:1] > 0).astype(float) if loss == "bce" else np.sin(x[:, 0:1])
    m = MLP([3, 4, 3, 1], act, loss, l2=0.003)
    # Nonzero seeded biases avoid testing the nonexistent derivative at a ReLU kink.
    for bias in m.params[1::2]:
        bias[:] = rng.normal(0, 0.15, bias.shape)
    a = m.objective(x, y)
    if act == "relu":
        assert min(abs(z).min() for z in m.z[:-1]) > 1e-4
    grads = flat(m.backward(y))
    pars = [torch.tensor(p, requires_grad=True) for p in m.params]
    out, b = torch_loss(m, pars, x, y)
    b.backward()
    g = flat([p.grad for p in pars])
    return dict(
        activation=act,
        loss=loss,
        forward=difference(m.forward(x), out.detach().numpy()),
        objective_gap=abs(a - b.item()),
        numeric=difference(grads, numerical(m, x, y)),
        autograd=difference(grads, g),
        training={
            o: compare(MLP([3, 4, 3, 1], act, loss, l2=0.003), x, y, opt=o)
            for o in ("sgd", "momentum", "adam")
        },
    )


def validate():
    torch.set_num_threads(1)
    results = [check(a, l) for a in ("relu", "sigmoid", "tanh") for l in ("bce", "mse")]
    summary = {
        k: {s: max(r[k][s] for r in results) for s in ("max_abs", "relative")}
        for k in ("numeric", "autograd", "forward")
    }
    summary["update_max"] = max(
        row["max_abs"]
        for r in results
        for trace in r["training"].values()
        for row in trace
    )
    assert max(summary["numeric"].values()) < 1e-7
    assert max(summary["autograd"].values()) < 1e-12
    assert summary["update_max"] < 1e-10
    return dict(
        summary=summary,
        epsilon=1e-5,
        tolerance={"numeric": 1e-7, "autograd": 1e-12, "updates": 1e-10},
        cases=results,
    )


if __name__ == "__main__":
    print(json.dumps(validate(), indent=2))
