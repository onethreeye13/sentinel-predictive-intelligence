# Sentinel model card

**Release scope.** Reproducible research on simulated turbofan degradation, model diagnostics and teaching. The frozen FD001 default is an MLP chosen before official test scoring. One model predicts remaining operating cycles for one unit at a time. Separate studies refit candidates for FD002, FD003 and FD004. No commercial aircraft telemetry is ingested by the demo.

## Inputs and intended use

- Use for controlled comparisons, teaching, replay and hypothesis generation.
- A window contains up to 30 readings of the retained channels. Fewer than 30 observations trigger padding from the first reading. Do not use IDs, known lifetime or test labels as predictors.
- Consult [data provenance](DATA.md) and [methods](METHODS.md) for feature engineering, training and validation.
- Exclude flight decisions, maintenance authorization, actual fault diagnosis, staffing and financial commitments. The tool is not certified for aviation use.

## Measured performance

Each row reports the model selected on that subset's validation data. Test counts refer to one official endpoint per unit. Coverage uses a nominal 90% target.

| Subset | Fit / validation / calibration | Test | Choice | MAE | RMSE | R² | NASA sum | Coverage |
|---|---|---:|---|---:|---:|---:|---:|---:|
| FD001 | 65 / 15 / 20 | 100 | MLP | 12.31 | 16.56 | .841 | 595.06 | 95.0% |
| FD002 | 169 / 39 / 52 | 259 | XGBoost | 18.40 | 27.42 | .740 | 9087.14 | 83.8% |
| FD003 | 65 / 15 / 20 | 100 | XGBoost | 11.60 | 15.06 | .868 | 384.36 | 99.0% |
| FD004 | 161 / 38 / 50 | 248 | MLP | 21.11 | 27.51 | .745 | 4789.17 | 70.6% |

On FD001, GRU attained the lowest observed test RMSE (15.79), while XGBoost attained the lowest NASA score (442.92). The selected MLP's mean interval width was 67.37 cycles and the radius 35.08. The deployment keeps the validation choice. Results are from a single seed and the difference between models should not be interpreted as statistically significant.

## Failure modes

The training cap and output clipping compress predictions near 125. Long true lifetimes are systematically hard to recover. Regime clustering does not eliminate shifts in operating conditions. Uncertainty calibration can fail under different censoring patterns, as seen in FD004. The test cohort is small and the fault mechanisms are simulated. Training trajectories share simulator assumptions. Cross-manufacturer and real-world transfer have not been demonstrated.

Quantile alerts have no measured fault precision or recall. Replay intervals are pointwise illustrations. Economic policies use assumptions that do not describe actual overhaul operations. Feature importance is specific to this estimator and its baseline. A human should inspect raw signal context, estimates, residuals and limitations together.

## Governance and privacy

Source data and derived views retain [NASA attribution and CC BY 4.0 terms](DATA.md). The standalone demo needs no credentials. Saved lab histories stay in local browser storage. The local FastAPI service reads uploaded files in memory without saving them. Use only compatible, authorized and de-identified input on a trusted machine. The service is single-user research software with no identity or access management. Keep it on loopback. Load only trusted locally generated checkpoints. Integrity digests detect accidental changes but cannot authenticate a manifest supplied by an attacker.
