# Sentinel

**Industrial predictive maintenance and a neural network laboratory.** Replay a simulated turbofan fleet, compare remaining useful life (RUL) models, then train a small network and inspect how it learns.

[Interactive demo](https://onethreeye13.github.io/sentinel-predictive-intelligence/) · [Model card](docs/MODEL_CARD.md) · [Data and protocol](docs/DATA.md) · [Mathematics](docs/METHODS.md) · [Verification](docs/VERIFICATION.md)

![Sentinel fleet overview with an engine replay and endpoint registry](docs/fleet.png)

Sentinel uses NASA C-MAPSS **simulations**. No live telemetry is connected. All maintenance estimates are hypothetical. This is research software with no aviation safety certification.

## Optical interface

The light interface separates navigation and measurements from the decorative optical field. A procedural canvas renders vertical ribbed acrylic on Fleet overview, a diffusion grid on Synapse Lab and horizontal louvers on RUL prediction. The optical pattern encodes no sensor data. The chart, engine readings and training curves remain independent of this visual layer.

![RUL prediction with horizontal louvered refraction](docs/prediction.png)

## Start with a question

- **How soon does an estimate change?** Open ENG-024, replay its 186 observations and switch models. The chart reveals only the selected prefix. Fleet counts and registry rows always summarize final snapshots. RUL prediction shows retrospective truth separately.
- **What drove the prediction?** Inspect raw signals, rolling dispersion, cross-engine differences, PCA paths and correlations. Compare four anomaly detectors. Examine signed MLP occlusion effects alongside GRU time-by-channel integrated gradients.
- **What changes when capacity is scarce?** Set a smaller slot limit in Maintenance planner. The same 800 draws per engine feed four policies. Inspect the queue, assumptions and workload before reading the costs.
- **Why does training work?** In Synapse Lab, save an Adam run on Two moons. Change only the optimizer to SGD and repeat. Compare learning curves, weight distributions and layer gradients. Select a layer in the network diagram.

![Synapse Lab training a classifier on Two moons](docs/lab.png)

## A result worth investigating

The MLP had the best validation RMSE. GRU scored the lowest test RMSE. XGBoost minimized the asymmetric penalty. A strong baseline matters when the evaluation objective changes.

| FD001 model | Validation RMSE | Test MAE | Test RMSE | R² | NASA ↓ | 90% coverage |
|---|---:|---:|---:|---:|---:|---:|
| Mean | 43.71 | 36.19 | 41.83 | −.013 | 18316.00 | 93% |
| Ridge | 18.98 | 13.53 | 17.35 | .826 | 519.89 | 85% |
| Random forest | 17.16 | 12.11 | 16.39 | .844 | 499.12 | 92% |
| XGBoost | 16.47 | 12.11 | 16.17 | .849 | **442.92** | 92% |
| MLP | **15.22** | 12.31 | 16.56 | .841 | 595.06 | 95% |
| LSTM | 16.54 | 13.44 | 17.80 | .816 | 843.35 | 91% |
| GRU | 15.70 | **11.84** | **15.79** | **.856** | 504.15 | 96% |
| 1D-CNN | 21.47 | 15.37 | 21.08 | .743 | 2398.55 | 93% |

These results use 65 fit engines, 15 validation engines, 20 independent calibration engines and 100 official test endpoints. The cap is 125 for training and predictions. Truth is uncapped at evaluation. The displayed scores are for a single seed. [Machine-readable results](results/metrics.json) include engine partitions, parameters, times and training histories. [Endpoint predictions](results/predictions.csv) allow independent recomputation.

Across FD002, FD003 and FD004, separate five-model runs evaluated 607 further test engines. The selected model's interval coverage fell to **70.6% on FD004**. The nominal 90% level cannot be treated as a reliability guarantee. [Cross-subset analysis](docs/MODEL_CARD.md)

A validation-only MLP sensitivity study aligned 547 endpoints across trials. RMSE was 17.86, 14.77 and 14.44 cycles at window lengths 15, 30 and 45. Removing dropout gave 15.01, while reducing width from 32 to 16 gave 15.98. This separate experiment leaves the original benchmark unchanged. [Ablation results](results/ablation.json)

## Architecture

```mermaid
flowchart TD
    A[Verified NASA archive] --> B[Split training engines]
    B --> C[Fit transforms and models]
    B --> D[Validation engines]
    C --> E[Freeze selection]
    D --> E
    B --> F[Calibration engines]
    E --> G[Calibrate interval]
    F --> G
    A --> H[Official test endpoints]
    G --> I[Evaluation and replay]
    H --> I
    I --> J[Static React app]
    E --> K[Local FastAPI service]
    L[NumPy and PyTorch checks] --> K
    L --> J
    J --> M[Browser lab and planner]
```

| Directory | Responsibility |
|---|---|
| `sentinel/` | Data verification, features, PyTorch training, evaluation, diagnostics, mathematical checks and local API |
| `web/` | React, TypeScript, Vite, interactive SVG and canvas views, client-side training and scenario simulation |
| `configs/` | Reproducible benchmark configuration |
| `results/` | Measured results, endpoint tables and gradient comparison traces |
| `tests/`, `web/src/math.test.ts` | Pytest, Chromium via Playwright and Vitest |
| `docs/` | Protocol, model card, numerical methods, test record and screenshots |

## Run the portable edition

Use Node 24 with npm. Run from the repository root.

```sh
cd web
npm ci
npm test
npm run build
cd ..
```

Open `web/dist/index.html` in a modern browser, even offline. For development, run `npm run dev` in `web`. No paid APIs, server or GPU are required. The portable app includes a compressed FD001 snapshot, subset comparisons and measured validation traces. Model selection switches between precomputed trajectories. Lab training and policy calculations run in the browser. No server-side industrial training runs on Pages.

## Local research edition

Use 64-bit Python 3.12. A CPU is sufficient. Budget roughly 8 GB of system RAM and several GB of working space for dependencies, browser binaries and artifacts. These are practical planning estimates. Training time depends on hardware. The measured neural fit times on the reference CPU were about 6 to 60 seconds per FD001 model, excluding data loading.

**Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-dev.txt
```

**Linux or macOS**

```sh
python3.12 -m venv .venv
source .venv/bin/activate
# Linux CPU only. Skip the next line on macOS.
python -m pip install torch==2.8.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r requirements-dev.txt
```

For the exact tested Linux x86-64 package set, install the CPU torch wheel first, then use `python -m pip install -r requirements-linux.lock`. The clean-environment verification used Linux. The Windows and macOS commands have not been executed here. Optional CUDA requires a compatible PyTorch build and setting the device to cuda. CPU results are the reference.

**Reproduce the FD001 experiment**

```sh
python -m sentinel.train
python -m sentinel.evaluate
python -m sentinel.ablate
python -m sentinel.check
python -m uvicorn sentinel.api:app --host 127.0.0.1 --port 8000
```

Build the portable edition first so the local server can mount it. Visit [the local app](http://127.0.0.1:8000/) and [API documentation](http://127.0.0.1:8000/docs). The training command downloads and verifies the pinned archive if absent. See [manual acquisition](docs/DATA.md) if access is restricted. Select Reports to score a compatible CSV with the local validation-selected checkpoint. Synapse Lab adds a matched Python XOR experiment. Local inference and the embedded benchmark are separate. A new training run updates only local artifacts until explicitly repacked.

- Set `SENTINEL_DATA` to an archive path, `SENTINEL_RUN` to a trusted run directory, or supply `--archive` and `--out`. Train with `--config configs/fd001.json`. Copy the config and use a fresh output path for a new experiment. Use matching output paths for evaluation and packing.
- Edit sequence length, target cap, layer count, hidden width, dropout, batch size, learning rate, epochs, patience, clipping, weight decay, device and seed in JSON. Use positive dimensions and a window that fits all development engines. The reference window is 30 cycles.
- `runs/fd001/selection.json` records checkpoint hashes, fit and selection details and calibration radii. PyTorch weights use state dictionaries. Scikit-learn objects use joblib and are trusted local files only. Evaluation writes predictions, diagnostics, metrics and a snapshot alongside them.
- Run `python -m sentinel.extensions` to fit five candidates independently on FD002–FD004 and refresh their results directories. Run `python -m sentinel.compare_subsets` to regenerate the cross-subset comparison from archived metrics. For a new FD001 archive, copy its metrics and predictions into results before this step.
- Run `python -m sentinel.pack` to regenerate the embedded trajectory snapshot from the run, then rebuild the web app. This consumes the gradient record at `results/gradients.json`. To regenerate that file portably, use `python -c "from sentinel.check import validate; from sentinel.train import save; from pathlib import Path; save(Path('results/gradients.json'), validate())"`. Keep the demo on FD001 for its lab feature definitions and regression checks. Do not pack private inputs.

## Docker and publishing

The Dockerfile builds the single-file client and serves it through FastAPI. The following commands use named volumes for data and checkpoints.

```sh
docker build -t sentinel .
docker run --rm -v sentinel-data:/app/data -v sentinel-runs:/app/runs sentinel python -m sentinel.train
docker run --rm -v sentinel-data:/app/data -v sentinel-runs:/app/runs sentinel python -m sentinel.evaluate
docker run --rm -p 127.0.0.1:8000:8000 -v sentinel-runs:/app/runs sentinel
```

For [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), select GitHub Actions under Settings → Pages. Changes to the web client on main deploy automatically. You can also run **Publish the portable demo** manually. Only the contents of `web/dist` are deployed. CI excludes data-dependent integration tests by default. Its optional benchmark input runs the full FD001 pipeline.

## Verification and next steps

The local suite passed 56 Python tests, including six Chromium tests, and 10 Vitest checks. Worst absolute gradient gaps were 1.13e−11 versus centered differences and 5.55e−17 versus PyTorch autograd. [Commands, environment and caveats](docs/VERIFICATION.md)

Future priorities include multi-seed comparisons, censoring-aware calibration, sensitivity to regime normalization and more efficient browser training for larger experiments. No novelty or field deployment is claimed.

## Attribution

An independently conceived, AI-assisted portfolio project. The project owner specified the product goals, design direction, dataset and scientific constraints. AI assistance contributed implementation, experimental execution, testing and documentation. Original project code is [MIT licensed](LICENSE). Data from NASA PCoE, [version 2](https://doi.org/10.5281/zenodo.15346912), are adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [data attribution and changes](docs/DATA.md). Bundled client dependencies retain their licenses in the portable HTML.
