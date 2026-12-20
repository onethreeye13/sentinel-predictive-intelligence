# Verification record

Reference execution on 2026-12-20 used Linux x86-64, Python 3.12.16, CPU PyTorch 2.8.0, NumPy 2.3.5, scikit-learn 1.8.0, XGBoost CPU 3.1.3, Node 24.24.0 and Vite 7.3.1. Training used two CPU threads and seed 42. The CPU reported an Intel Xeon Platinum 8573C. The temperature, load and virtualization conditions were uncontrolled. Timings are illustrative.

## Executed locally

| Check | Result |
|---|---|
| NASA SHA-256 and parsing | All four train, test and target sets verified |
| FD001 fit and evaluation | Eight estimators fitted, reloaded and scored |
| FD002, FD003 and FD004 | Five models per subset fitted, reloaded and scored |
| MLP sensitivity study | Five trials on 547 common validation endpoints |
| Numerical validation | Six forward and backward cases, each with three optimizer traces |
| TypeScript check, Vite build and offline inlining | Passed |
| Vitest | 10 passed |
| Pytest, including integration and browser tests | 56 passed in a fresh virtual environment |
| pip check in fresh environment | No broken requirements |

The 56 tests include five offline browser tests, a loopback test with FastAPI and a real CSV upload, parity checks, invalid input handling, split isolation, first-reading padding, prefix invariance after checkpoint reload, anomaly scoring, calibration, metric recomputation and UI exports. Mobile checks measured horizontal page overflow at 390 px. The screenshots are from the implemented desktop application.

The first numerical run exposed a ReLU kink. The first dataset suite detected a reversed FD004 count in the archive readme. Both were investigated and fixed before the full rerun. See [methods](METHODS.md) and [data](DATA.md). Two non-failing dependency warnings remained in the clean run, one about Starlette's test client and one about a PyTorch oneDNN backend flag.

## Reproduce

Run from the root after installing development dependencies. Playwright normally uses the browser installed with the command below. In the reference environment the browser CDN was unavailable, so the tests used a local Chromium 141 headless binary from the Sparticuz chromium package through the CHROMIUM_PATH environment variable.

```sh
python -m playwright install chromium
cd web
npm ci
npm test
npm run build
cd ..
python -m pytest -q -m "not integration"
python -m sentinel.train
python -m sentinel.evaluate
python -m pytest -q
python -m sentinel.check
```

Run the integration suite on the default configuration and snapshot. Tests for fixed engine 24 intentionally check agreement with the reference checkpoint. Different library versions, hardware or seeds can change the trained parameters. A checksum detects file corruption within one run. Checksums are not expected to match after independent retraining.

Docker, CUDA, native Windows and native macOS were not exercised. This record covers local execution. It makes no claim about hosted CI or availability of a deployment.
