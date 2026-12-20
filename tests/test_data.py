import numpy as np
import pandas as pd
import pytest

from sentinel.data import (
    COLS,
    COUNTS,
    Normalize,
    archive,
    csv_engines,
    examples,
    group,
    partition,
    read,
    targets,
    windows,
)


def sample(n=60, units=20):
    x = np.random.default_rng(0).normal(size=(n * units, 26))
    x[:, 0] = np.repeat(np.arange(1, units + 1), n)
    x[:, 1] = np.tile(np.arange(1, n + 1), units)
    x[:, 5] = 55
    x[:, 6] *= 0.0001
    return x


def test_split_and_fit():
    eng = group(sample())
    a, b, d = partition(eng, 42)
    assert set(a) | set(b) | set(d) == set(eng)
    assert not (a.keys() & b.keys() or b.keys() & d.keys() or a.keys() & d.keys())
    assert list(a) == list(partition(eng, 42)[0])
    x = np.vstack(list(a.values()))
    norm = Normalize(x)
    assert list(norm.keep) == list(range(2, 21))
    assert np.max(abs(norm(x).mean(0))) < 1e-6
    before = norm(x)
    norm(np.vstack(list(b.values())) + 100)
    np.testing.assert_array_equal(before, norm(x))


def test_labels_windows_and_padding():
    a = sample(units=2)
    norm = Normalize(a)
    x, y, ids = examples(group(a), norm, {"window": 7, "seed": 42, "cap": 20}, "fit")
    assert x.shape == (108, 7, 19) and y[0] == 20 and y[53] == y[-1] == 0
    assert y[52] == 1 and ids[53] == 1 and ids[54] == 2
    np.testing.assert_array_equal(x[54], norm(a[60:67]))
    w = windows(norm(a), 7)
    np.testing.assert_array_equal(w[0], np.repeat(w[:1, 0], 7, axis=0))
    np.testing.assert_array_equal(w[6], x[0])


def test_no_future_signal():
    a = sample(units=2)
    norm = Normalize(a[60:])
    before = windows(norm(a[:60]), 10)
    a[25:60, 5:] += 999
    np.testing.assert_array_equal(before[:25], windows(norm(a[:60]), 10)[:25])
    np.testing.assert_array_equal(before[:25], windows(norm(a[:25]), 10))


def test_regimes():
    a = sample()
    m = Normalize(a, 6)
    assert len(np.unique(m.regime(a))) == 6
    np.testing.assert_allclose(m(a[:10]), m(a)[:10])


@pytest.mark.parametrize(
    "col,val", [(0, -1), (1, 2), (1, 1.5), (3, np.nan), (15, np.inf)]
)
def test_bad_rows(col, val):
    a = sample()
    a[0, col] = val
    with pytest.raises(ValueError):
        group(a)


def test_csv():
    b = pd.DataFrame(sample(), columns=COLS).to_csv(index=False).encode()
    assert len(csv_engines(b)) == 20
    with pytest.raises(ValueError):
        csv_engines(b.replace(b"op1", b"target"))


def test_archive_integrity(tmp_path):
    path = tmp_path / "invalid.zip"
    path.write_bytes(b"bad")
    with pytest.raises(ValueError, match="checksum"):
        archive(path)


@pytest.mark.integration
@pytest.mark.parametrize("subset", list(COUNTS))
def test_real_data(subset):
    z = archive("data/CMAPSSData.zip")
    a = read(z, subset, "train")
    b = read(z, subset, "test")
    assert len(b) == len(targets(z, subset))
    if subset == "FD001":
        assert sum(map(len, a.values())) == 20631
        assert sum(map(len, b.values())) == 13096
        assert targets(z, subset)[0] == 112
