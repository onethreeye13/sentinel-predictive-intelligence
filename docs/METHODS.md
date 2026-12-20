# Methods and numerical experiments

## Remaining useful life

For engine $i$ with failure cycle $T_i$, let $y_{it}=T_i-t$. The network learns $\min(y_{it},125)/125$. Its outputs are mapped back to cycles and clipped to $[0,125]$ for scoring. Baselines learn capped targets in physical cycles. A long-lived test unit with 170 cycles left therefore incurs at least 45 cycles of absolute error.

FD001 inputs have shape $B \times 30 \times 14$. For each channel concatenate the last reading, mean, population SD and last-five mean minus first-five mean. These 56 features feed Ridge (alpha 20), an 80-tree random forest, boosted trees and the MLP. Mean RUL is a constant fit on the window targets. The MLP has two 32-unit ReLU layers. The CNN uses two padded width-5 convolutions, ReLU and global temporal averaging. Padding within the observed window cannot expose readings after the prediction cycle.

The recurrent models stack two unidirectional layers and regress from the last hidden state. At each step the LSTM combines forget, input and output gates with a candidate state,

$$c_t=f_t\odot c_{t-1}+i_t\odot \tilde c_t,\quad h_t=o_t\odot\tanh(c_t).$$

The GRU interpolates between its candidate and previous hidden state,

$$h_t=(1-z_t)\odot n_t+z_t\odot h_{t-1}.$$

Here $n_t$ uses a reset gate to limit how much previous state enters the candidate. A GRU avoids the separate cell state. Recurrence can exploit order but adds training cost and does not guarantee better predictions. Parameter counts are 2,913 for the MLP, 14,625 for LSTM, 10,977 for GRU and 7,457 for CNN on FD001.

AdamW starts at 0.002 with weight decay 0.0001. Batch size is 128, dropout 0.15, gradient norm limit 1 and maximum training length 32 epochs. A plateau scheduler halves the rate after its patience of two. Six epochs without improved validation RMSE end training. Fit curves accumulate pre-update mini-batch loss on capped labels with dropout active. Validation uses the full evaluation mode and uncapped targets, so their vertical difference is not a pure generalization gap. The configuration, history and inference times are exported per run.

## Scoring and uncertainty

For endpoint error $e_i=\hat y_i-y_i$, MAE averages $|e_i|$, RMSE is the square root of mean squared error and $R^2=1-\sum e_i^2/\sum (y_i-\bar y)^2$. The PHM asymmetric score is a sum,

$$S=\sum_i \begin{cases}\exp(-e_i/13)-1 & e_i<0 \\ \exp(e_i/10)-1 & e_i\ge 0.\end{cases}$$

Overestimating useful life carries the steeper cost. This score can be dominated by a few large residuals and depends on fleet size. Compare models on the same test set. [Simulation reference](https://doi.org/10.1109/PHM.2008.4711414).

For nominal 90% split-conformal intervals, sort absolute residuals on $n$ calibration units. Use the $\lceil .9(n+1)\rceil$-th smallest as $q$ and show $[\max(0,\hat y-q),\hat y+q]$. At $n=20$ this is rank 19. An upper limit above 125 is allowed because truth is uncapped. The radius is constant within each model. Width changes only at the zero boundary. It is a weak indicator of per-unit difficulty.

Coverage arguments rely on exchangeability. Calibration samples one cut in a specified range and NASA applies its own truncation process. The distributions may differ appreciably. A nominal 90% band covered 95 of 100 FD001 endpoints for the selected MLP but only 175 of 248 FD004 endpoints for its selected MLP. This is evidence against interpreting the bands as universal guarantees. Repeated replay intervals have no simultaneous coverage guarantee.

## Synapse and backpropagation

The educational model in `sentinel/synapse.py` uses NumPy float64. For a batch of $B$ rows, $A_0=X$, weights $W_l$ have dimensions $d_{l-1}\times d_l$, and $b_l$ broadcasts across rows.

$$Z_l=A_{l-1}W_l+b_l,\qquad A_l=\phi_l(Z_l).$$

The last layer returns a linear prediction or logit. For BCE compute $\log(1+e^z)-yz$ using logaddexp. In the browser use $\max(0,z)-yz+\log(1+e^{-|z|})$. MSE averages $(z-y)^2$. Add $\lambda\sum_l \|W_l\|_F^2/2$ for the NumPy objective. With $N$ scalar outputs the initial adjoint is $(\sigma(z)-y)/N$ for BCE or $2(z-y)/N$ for MSE. Propagate from right to left,

$$\nabla W_l=A_{l-1}^{T}D_l+\lambda W_l,\qquad \nabla b_l=\sum_{rows}D_l,$$

$$D_{l-1}=(D_lW_l^T)\odot\phi'_{l-1}(Z_{l-1}).$$

The hidden derivatives are $1[z>0]$, $a(1-a)$ and $1-a^2$ for ReLU, sigmoid and tanh. SGD subtracts the learning rate times the gradient. A batch of one gives stochastic updates. Momentum uses $v_t=0.9v_{t-1}+g_t$. Adam tracks exponential moments of gradients and squared gradients at 0.9 and 0.999, corrects each by $1-\beta^t$, then divides the corrected first moment by the square root of the corrected second moment plus $10^{-8}$.

### Validation

Three hidden activations times two objectives give six tests on a 3 → 4 → 3 → 1 network with 11 rows and L2 of 0.003. Use $h=10^{-5}$ and $[L(\theta+h)-L(\theta-h)]/(2h)$ per parameter. Relative error uses $\|a-b\|_2/(\|a\|_2+\|b\|_2)$ with a denominator floor of $10^{-15}$. One preliminary zero-bias ReLU case had exactly zero hidden preactivations. Centered differences straddled a kink. The final finite-difference fixture uses seeded nonzero biases and asserts that all hidden preactivations are farther than $10^{-4}$ from zero. A separate test checks the chosen zero subgradient.

The autograd reference clones initial arrays in float64. Matched training restarts with identical zero biases and weights in each framework, six epochs, batch size four, identical permutations and three optimizer choices. The largest parameter difference is measured at epoch boundaries. The [full record](../results/gradients.json) includes individual losses. Agreement here addresses implementation correctness on small fixtures. It says nothing about the predictive accuracy of industrial models.

| Comparison | Measured maximum absolute gap | Worst relative error | Required bound |
|---|---:|---:|---:|
| Forward logits | 8.33e-17 | 1.68e-16 | 1e-12 absolute |
| Centered gradient | 1.13e-11 | 8.66e-10 | 1e-7 both |
| Autograd gradient | 5.55e-17 | 4.61e-16 | 1e-12 both |
| Parameters after updates | 3.33e-16 | see traces | 1e-10 absolute |

### Experiments to try

The browser implements a separate TypeScript MLP with a seeded generator and Xavier or He uniform initialization. NumPy uses Gaussian draws. Equal seeds across runtimes need not give identical weights. TypeScript displays unregularized mean data loss and includes L2 in weight updates. The optional local XOR comparison runs the matched Python implementations. The industrial PyTorch models use AdamW and their own training pipeline.

Train Two moons twice with the same settings, changing Adam to SGD. Compare saved curves. Try the single-neuron XOR preset to see limited capacity. Compare the sensor presets for changing validation gaps. Use four sigmoid layers with small weights and compare gradient norms across layers. The unstable ReLU preset may stop early when weights diverge. Those outcomes depend on the run. The browser limits layers to four, hidden width to 16 and epochs to 400. Training advances one epoch per browser timer. Pausing is between epochs. Loading a saved run restores configuration and seed for a replay from scratch.

The time-series example uses two consecutive analytic signal values to forecast the next and holds out the final 20% of targets. The industrial example samples 30-cycle S2 and S11 window means within the original fit set, using one in five fit engines for lab validation. No official test engine is used to train the lab network.

## Monitoring and attribution

The engine replay is a static table of causal prediction prefixes. Timeline length is available to the transport controls only. Predictions do not use the length. Use the separate retrospective view for $y_{it}=y_{i,last}+t_{last}-t$. Dashboard counts, priority buckets and the registry summarize the endpoints even while a single trajectory is replaying.

For each fit engine take the first 30 observations to define an early-life reference. Initial wear varies, so this is an imperfect proxy for healthy operation. Score each observation by its largest absolute reference z-score, negative Isolation Forest score, mean squared reconstruction error after three principal components, and reconstruction MSE of a fully connected tanh autoencoder. The encoder maps the retained sensors to 10 units and then three latent units. The decoder maps back through ten units. Train the network for 28 epochs using Adam. Each raw score becomes an empirical training-reference percentile. The default flag threshold is the 99th percentile for the autoencoder. The reference CDF is computed in sample. There are no verified pointwise failure labels. High percentiles can reflect both expected wear and exceptional observations.

The two-dimensional display PCA is fitted separately to all fit observations. The projection explains about 79% of FD001 fit variance. Pearson correlations describe co-movement. For endpoint occlusion, replace a complete channel with its standardized zero and report original minus masked prediction. A high value implies sensitivity to that intervention in the fitted function. It is not evidence that a component is the cause of a fault.

The best validation model among ordered neural architectures supplies integrated gradients. Starting at a standardized zero window, integrate gradients along a straight line in 40 midpoint steps and multiply by the input displacement. Values are in cycles relative to the raw, unclipped network output. The sign depends on the baseline and masking can generate implausible signals. The selected fleet model and the gradient model are labeled separately.

## Decision experiment

One planning period ends at the next inspection. The simulator draws 800 independent uniform remaining lives per engine between its lower and upper band endpoints. It reuses the same draws across policies. This is an assumed distribution for teaching. A prediction interval does not identify a failure-time distribution.

- Reactive service assigns no preventive slots.
- Fixed service sorts engines exceeding the configured age by descending age.
- Threshold service orders eligible engines by increasing predicted RUL.
- Interval-aware service subtracts the chosen fraction of the calibrated radius before applying the threshold. A shared radius changes eligibility, not rank, within a model.

Jobs beyond capacity wait. A preventive job consumes three hours and prevents failure during this period. Each simulated failure consumes fourteen hours and incurs a corrective and replacement charge. Expected cost is preventive jobs times preventive cost, plus expected failures times corrective and replacement costs, plus hourly cost times expected downtime. Risk is the expected fraction failing before inspection. The scenario excludes repeated failures, future periods, opportunity cost of early retirement, imperfect service and spare parts logistics. It cannot establish financial savings or actual flight risk.
