import numpy as np
import pytest

from sentinel.check import check, flat
from sentinel.synapse import MLP, activate, derivative, sigmoid


def test_stable():
    np.testing.assert_equal(sigmoid(np.array([-1e5, 0, 1e5])), [0, 0.5, 1])
    assert activate(np.array([-1, 0, 1]), "relu").tolist() == [0, 0, 1]
    assert derivative(np.array([0.0]), np.array([0.0]), "relu")[0] == 0
    m = MLP([1, 1])
    m.params[0][:] = 1
    assert np.isfinite(m.objective(np.array([[-1e6], [1e6]]), np.array([[1], [0]])))


@pytest.mark.parametrize("a", ["relu", "sigmoid", "tanh"])
@pytest.mark.parametrize("loss", ["bce", "mse"])
def test_gradients_and_updates(a, loss):
    c = check(a, loss)
    assert c["forward"]["max_abs"] < 1e-12 and c["objective_gap"] < 1e-12
    assert max(c["numeric"].values()) < 1e-7
    assert max(c["autograd"].values()) < 1e-12
    for opt, rows in c["training"].items():
        assert max(r["max_abs"] for r in rows) < 1e-10
        assert max(abs(r["numpy"] - r["torch"]) for r in rows) < 1e-11


@pytest.mark.parametrize("opt", ["sgd", "momentum", "adam"])
def test_deterministic(opt):
    x = np.array([[-1.0, 1.0], [1.0, -1.0], [1.0, 1.0], [-1.0, -1.0]])
    y = np.array([[1.0], [1.0], [0.0], [0.0]])

    def run():
        m = MLP([2, 8, 1], seed=21)
        start = m.objective(x, y)
        for _ in range(60):
            m.epoch(x, y, np.arange(4), 1, 0.02, opt)
        assert m.objective(x, y) < start
        return flat(m.params)

    np.testing.assert_array_equal(run(), run())
