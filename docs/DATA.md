# Data provenance and experimental design

## What the archive contains

NASA's [CMAPSS Jet Engine Simulated Data](https://data.nasa.gov/dataset/cmapss-jet-engine-simulated-data) is an offline degradation simulation. Each unit begins with unknown wear and evolves under noisy operating conditions. Training trajectories continue to simulated failure. Official test files stop earlier. Sensor values are simulator outputs. No individual flight, aircraft or operator is represented.

**Data attribution.** National Aeronautics and Space Administration (2008), *PCoE Turbofan Engine Degradation Simulation*, version 2, NASA Diagnostics and Prognostics Group. [DOI 10.5281/zenodo.15346912](https://doi.org/10.5281/zenodo.15346912). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The NASA catalog leaves the license field unspecified. The identical archive's [DataCite registration](https://api.datacite.org/dois/10.5281/zenodo.15346912) names CC BY 4.0 in rightsList. Its [Zenodo record](https://zenodo.org/records/15346912) lists MD5 79a22f36e80606c69d0e9e4da5bb2b7a, matching the NASA download. The MIT code license does not replace these terms. Retain attribution, license link and a description of changes. No NASA endorsement is implied.

**Changes.** Sentinel selects channels, calculates transformed readings and window statistics, joins endpoint targets to predictions and compresses an FD001 replay extract. Other subsets have endpoint tables. No original archive, PDF, full training trajectory collection or trained weights are checked into Git. The compressed snapshot is for application rendering. The source archive is required to refit models.

**Reference.** A. Saxena, K. Goebel, D. Simon and N. Eklund (2008), “Damage Propagation Modeling for Aircraft Engine Run-to-Failure Simulation,” PHM08, Denver. See the paper included in the source archive.

| Subset | Train units | Test units | Train rows | Test rows | Conditions | Fault modes |
|---|---:|---:|---:|---:|---:|---|
| FD001 | 100 | 100 | 20,631 | 13,096 | 1 | HPC degradation |
| FD002 | 260 | 259 | 53,759 | 33,991 | 6 | HPC degradation |
| FD003 | 100 | 100 | 24,720 | 16,596 | 1 | HPC and fan degradation |
| FD004 | 249 | 248 | 61,249 | 41,214 | 6 | HPC and fan degradation |

The included readme swaps the last pair of counts. The verified FD004 train file has unit IDs 1–249, the test file 1–248 and the RUL vector 248 entries. Sentinel checks the actual files and target alignment. ID 1 in a training file and ID 1 in a test file represent separate engines. Keys are scoped to subset and source.

## Acquisition and validation

Run the training command from the repository root. It requests the [NASA ZIP](https://data.nasa.gov/docs/legacy/CMAPSSData.zip), then the DOI archive if needed. To work offline place the verified file at `data/CMAPSSData.zip`, supply `--archive PATH` or set `SENTINEL_DATA`. The SHA-256 below is checked before opening any members. An existing file with the wrong digest is rejected without overwriting it.

```text
74bef434a34db25c7bf72e668ea4cd52afe5f2cf8e44367c55a82bfd91a5a34f
```

The 26 whitespace-separated fields are unit, cycle, three operating settings and 21 sensors. Official units must be contiguous. Cycles within each unit start at 1. Duplicate, missing, unsorted and non-finite observations fail validation. Local CSVs require the exact template header, ordered rows, positive integer IDs, compatible units and comparable settings. They may contain a subset of engine IDs. The template is empty by design. Supplying unrelated industrial data with matching columns has no evidentiary basis.

## Split and timing

1. Permute training unit IDs with NumPy seed 42. Split at floor(0.65 N) and floor(0.80 N). FD001 yields 65 fit, 15 validation and 20 calibration units. See the exact IDs in the metrics files. All windows of one unit stay together.
2. Fit operating normalization on the fit units. For FD002/4 standardize the three settings and learn six K-means regimes. Center sensors at their fit-regime mean and divide by the pooled within-regime standard deviation. FD001/3 use one global regime. Exclude channels whose residual SD is at most 0.002 in source units. This heuristic drops S1, S5, S6, S10, S16, S18 and S19 on FD001. It is scale dependent.
3. At cycle t, use t−29 through t. Learn from complete windows only. For early replay, prepend copies of the first available reading. No interpolation from later cycles, unit IDs, sequence lengths or true RUL enter the input tensor. Full endpoint metrics and retrospective analysis are clearly separated from replay.
4. Compute training RUL as final cycle minus t, capped at 125. Validation uses complete windows with 1–150 cycles remaining, sampled every fourth eligible cycle per engine. Scores are pooled over 562 validation windows on FD001. This gives longer eligible histories more weight. Overlap means these windows are dependent. Validation simulates observed prefixes using known run-to-failure lengths for evaluation only.
5. Select the checkpoint and architecture by validation RMSE. Use one uniformly sampled eligible cycle per separate calibration engine with seed 53. Freeze the resulting radius for each model. Test evaluation uses one final prediction per official test unit against the original uncapped target. The training command never opens the test members. The evaluation command joins targets after predictions are computed.
6. The four subset runs are independent fits. Additional MLP sensitivity experiments use a common validation start at cycle 45 across all trial lengths. They do not replace the main benchmark. Follow-up research should use fresh validation protocols before drawing new comparative conclusions from already-seen test results.
