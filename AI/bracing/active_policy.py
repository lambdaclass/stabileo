"""Site selection and inference. A query can reveal only the chosen XYZ vector."""

import numpy as np

SIGMA = 0.01
SCALE_SD = 0.02
BUDGET = 4
METHODS = {
    "roof": ("roof", "flat"),
    "random": ("random", "flat"),
    "variance": ("variance", "flat"),
    "separation": ("separate", "flat"),
    "pattern": ("separate", "context"),
    "response": ("separate", "response"),
    "jepa": ("separate", "jepa"),
    "roof_jepa": ("roof", "jepa"),
}


def normalize(logits):
    values = np.exp(logits - logits.max(axis=-1, keepdims=True))
    return values / values.sum(axis=-1, keepdims=True)


def prior(logits):
    return np.r_[0.5, 0.5 * normalize(logits)]


def pair_scores(fields):
    # A site with an enormous effect on only one unlikely hypothesis can
    # dominate the variance criterion. Bound the contribution of each pair.
    a, b = np.triu_indices(len(fields), 1)
    delta = fields[a] - fields[b]
    scores = -np.expm1(-np.sum(delta * delta, axis=2) / (8 * SIGMA**2))
    return a, b, scores


def choose(rule, weights, fields, used, pairs):
    if rule == "variance":
        mean = weights @ fields.reshape(len(fields), -1)
        variance = weights @ (fields**2).sum(2) - (
            mean.reshape(len(weights), -1, 3) ** 2
        ).sum(axis=2)
        scores = variance
    elif rule == "separate":
        a, b, values = pairs
        scores = (weights[:, a] * weights[:, b]) @ values
    else:
        raise ValueError(rule)
    scores[used] = -np.inf
    return scores.argmax(axis=1)


class Inference:
    def __init__(self, initial, trials):
        self.weights = np.tile(initial, (trials, 1))
        self.log_prior = np.log(initial)
        self.precision = np.full_like(self.weights, SCALE_SD**-2)
        self.cross = np.zeros_like(self.weights)
        self.norm = np.zeros_like(self.weights)

    def update(self, x, y, site=None):
        # Integrate one unknown scale shared by *all* observations. Re-fitting
        # independent nuisance scales per site would discard relative motion.
        error = y[:, None, :] - x
        self.precision += np.sum(x**2, axis=2) / SIGMA**2
        self.norm += np.sum(error**2, axis=2) / SIGMA**2
        self.cross += np.sum(x * error, axis=2) / SIGMA**2
        residual = self.norm - self.cross**2 / self.precision
        self.weights = normalize(
            self.log_prior - 0.5 * (residual + np.log(self.precision))
        )
        return residual


def observe(rule, initial, fields, trials, read, order=None, pairs=None, state=None):
    """Return (hypothesis, confidence, site) for each independent reading budget."""
    if len(initial) != len(fields) or fields.shape[1] < BUDGET or fields.shape[2] != 3:
        raise ValueError("Inconsistent hypothesis library")
    if (
        not np.isfinite(fields).all()
        or not np.isfinite(initial).all()
        or np.min(initial) <= 0
        or not np.isclose(initial.sum(), 1)
    ):
        raise ValueError("Invalid fields or prior")
    if state is None:
        state = Inference(initial, trials)
    used = np.zeros((trials, fields.shape[1]), dtype=bool)
    batch = np.arange(trials)
    history = []
    for step in range(BUDGET):
        site = (
            order[:, step]
            if order is not None
            else choose(rule, state.weights, fields, used, pairs)
        )
        if (
            np.any(site < 0)
            or np.any(site >= fields.shape[1])
            or used[batch, site].any()
        ):
            raise ValueError("Invalid or repeated sensor site")
        used[batch, site] = True
        measured = read(site)
        if measured.shape != (trials, 3) or not np.isfinite(measured).all():
            raise ValueError("Invalid measurement")
        residual = state.update(fields[:, site].transpose(1, 0, 2), measured, site)
        pick = state.weights[:, 1:].argmax(axis=1) + 1
        fit = residual[batch, pick] <= 9 * 3 * (step + 1)
        confidence = np.where(fit, state.weights[batch, pick], 0.0)
        history.append((pick, confidence, site))
    return np.stack(history, axis=-1)
