"""
ETL Anomaly Detection Service
==============================

Four complementary detectors — each targets a different failure mode:

┌─────────────────────────┬──────────────────────────────┬─────────────────────────────────────┐
│ Detector                │ Algorithm                    │ Detects                             │
├─────────────────────────┼──────────────────────────────┼─────────────────────────────────────┤
│ MultivariateAnomalyDet. │ IsolationForest (sklearn)    │ Unusual execution_time/cpu/memory   │
│ ZScoreDetector          │ Rolling Z-score (numpy)      │ Per-metric statistical outliers     │
│ MissingRunDetector      │ Cron schedule math (croniter)│ Jobs that never ran on schedule     │
│ RepeatedFailureDetector │ Sliding window counter       │ Consecutive / burst failures        │
└─────────────────────────┴──────────────────────────────┴─────────────────────────────────────┘

Usage
-----
    from app.services.anomaly import detect_anomalies, train_anomaly_model

    # Train (call once after enough data is in MongoDB)
    await train_anomaly_model()

    # Detect on a single incoming metric dict
    results = await detect_anomalies(metric_doc, db)
"""

import os
import logging
import numpy as np
import joblib
from datetime import datetime, timezone, timedelta
from typing import Optional

from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger(__name__)

# ── Paths ─────────────────────────────────────────────────────────────────────

_ISO_MODEL_PATH  = "data/anomaly_iso.pkl"
_ISO_SCALER_PATH = "data/anomaly_scaler.pkl"

# Features fed into IsolationForest
_ISO_FEATURES = ["execution_time", "cpu_usage", "memory_usage", "input_row_count"]

# ── Helpers ───────────────────────────────────────────────────────────────────

def _load(path: str):
    return joblib.load(path) if os.path.exists(path) else None

def _atomic_save(obj, path: str):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    joblib.dump(obj, tmp)
    os.replace(tmp, path)

def _safe_float(doc: dict, key: str, default: float = 0.0) -> float:
    v = doc.get(key)
    return float(v) if v is not None else default


# ══════════════════════════════════════════════════════════════════════════════
# 1. MULTIVARIATE ANOMALY — IsolationForest
# ══════════════════════════════════════════════════════════════════════════════

"""
Why IsolationForest?
- Unsupervised: no failure labels needed — learns "normal" from historical runs
- Efficient on high-dimensional data (O(n log n))
- Robust to outliers in training data (contamination parameter)
- Naturally handles correlated features (execution_time ↔ memory_usage)

Example:
    iso = IsolationForest(n_estimators=100, contamination=0.05, random_state=42)
    iso.fit(X_train)                    # X_train: (n_samples, 4) — no labels
    scores = iso.decision_function(X)   # negative = more anomalous
    preds  = iso.predict(X)             # -1 = anomaly, +1 = normal
"""

async def train_anomaly_model(db) -> dict:
    """
    Fetch all JobMetric docs, fit IsolationForest, persist model + scaler.
    Returns training summary.
    """
    docs = await db["JobMetric"].find(
        {}, {f: 1 for f in _ISO_FEATURES + ["_id"]}
    ).to_list(length=50000)

    if len(docs) < 20:
        raise ValueError(f"Need at least 20 samples to train anomaly model, got {len(docs)}")

    X = np.array([
        [_safe_float(d, f) for f in _ISO_FEATURES]
        for d in docs
    ], dtype=float)

    scaler   = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # contamination=0.05 → expect ~5% of historical runs to be anomalous
    iso = IsolationForest(
        n_estimators=200,
        contamination=0.05,
        max_samples="auto",
        random_state=42,
        n_jobs=-1,
    )
    iso.fit(X_scaled)

    _atomic_save(scaler, _ISO_SCALER_PATH)
    _atomic_save(iso,    _ISO_MODEL_PATH)

    n_anomalies = int(np.sum(iso.predict(X_scaled) == -1))
    return {
        "samples_trained": len(X),
        "anomalies_in_training": n_anomalies,
        "contamination_rate": round(n_anomalies / len(X), 4),
    }


def _iso_detect(doc: dict) -> Optional[dict]:
    """
    Run IsolationForest on a single metric doc.
    Returns anomaly dict or None if model not trained / no anomaly.
    """
    iso: IsolationForest = _load(_ISO_MODEL_PATH)
    scaler: StandardScaler = _load(_ISO_SCALER_PATH)
    if iso is None or scaler is None:
        return None

    row     = np.array([[_safe_float(doc, f) for f in _ISO_FEATURES]])
    scaled  = scaler.transform(row)
    pred    = iso.predict(scaled)[0]          # -1 = anomaly
    score   = float(iso.decision_function(scaled)[0])  # lower = more anomalous

    if pred != -1:
        return None

    # Build human-readable detail about which feature is most deviant
    means   = scaler.mean_
    stds    = np.sqrt(scaler.var_)
    deviations = {
        f: round(abs((row[0][i] - means[i]) / stds[i]), 2)
        for i, f in enumerate(_ISO_FEATURES)
    }
    worst = max(deviations, key=deviations.get)

    return {
        "type":        "MULTIVARIATE_ANOMALY",
        "severity":    "HIGH" if score < -0.15 else "MEDIUM",
        "score":       round(score, 4),
        "description": f"Unusual combination of metrics detected. Most deviant: {worst} ({deviations[worst]:.1f}σ)",
        "deviations":  deviations,
    }


# ══════════════════════════════════════════════════════════════════════════════
# 2. Z-SCORE DETECTOR — per-metric statistical outlier
# ══════════════════════════════════════════════════════════════════════════════

"""
Why Z-score?
- Interpretable: "this run took 3.8 standard deviations longer than usual"
- Per-job baseline: each job has its own mean/std, not a global threshold
- Lightweight: no model file, computed on-the-fly from recent history
- Catches gradual drift that IsolationForest might miss

Example:
    history = [120, 118, 125, 122, 119]   # past execution times
    mean, std = np.mean(history), np.std(history)
    z = (current_value - mean) / std
    if abs(z) > 3.0:
        print("Anomaly: execution time is", z, "σ from normal")
"""

_ZSCORE_THRESHOLD = 3.0   # flag if |z| > 3σ
_ZSCORE_METRICS   = [
    ("execution_time", "Execution time"),
    ("memory_usage",   "Memory usage"),
    ("cpu_usage",      "CPU usage"),
    ("input_row_count","Input row count"),
]


async def _zscore_detect(doc: dict, db) -> list[dict]:
    """
    Compare each metric against the job's rolling history (last 50 runs).
    Returns list of anomaly dicts (one per flagged metric).
    """
    job_name = doc.get("job_name")
    org_id   = doc.get("org_id")
    if not job_name:
        return []

    history = await db["JobMetric"].find(
        {"job_name": job_name, "org_id": org_id},
        {m: 1 for m, _ in _ZSCORE_METRICS} | {"_id": 0}
    ).sort("timestamp", -1).limit(50).to_list(length=50)

    anomalies = []
    for field, label in _ZSCORE_METRICS:
        current = doc.get(field)
        if current is None:
            continue

        values = [d[field] for d in history if d.get(field) is not None]
        if len(values) < 5:
            continue   # not enough history

        mean = float(np.mean(values))
        std  = float(np.std(values))
        if std == 0:
            continue

        z = (float(current) - mean) / std

        if abs(z) > _ZSCORE_THRESHOLD:
            direction = "high" if z > 0 else "low"
            anomalies.append({
                "type":        "ZSCORE_OUTLIER",
                "severity":    "HIGH" if abs(z) > 4.0 else "MEDIUM",
                "metric":      field,
                "description": (
                    f"{label} is abnormally {direction}: "
                    f"{current:.1f} vs baseline {mean:.1f} ± {std:.1f} "
                    f"(z={z:+.2f})"
                ),
                "z_score":     round(z, 3),
                "current":     current,
                "baseline_mean": round(mean, 2),
                "baseline_std":  round(std, 2),
            })

    return anomalies


# ══════════════════════════════════════════════════════════════════════════════
# 3. MISSING RUN DETECTOR — schedule gap analysis
# ══════════════════════════════════════════════════════════════════════════════

"""
Why schedule-based gap detection?
- A job that silently never ran is invisible to metric-based detectors
- Cron expressions define exact expected run windows
- croniter iterates expected fire times; we compare against actual DB records

Example:
    from croniter import croniter
    cron = croniter("0 2 * * *", start_time)   # daily at 02:00
    expected = cron.get_next(datetime)          # next expected fire time
    # if no DB record within ±tolerance of expected → MISSING_RUN
"""

_MISSING_RUN_TOLERANCE_MINUTES = 30   # allow up to 30 min late start


def _check_missing_runs(
    schedule: str,
    last_runs: list[dict],
    lookback_hours: int = 48,
) -> list[dict]:
    """
    Given a cron schedule string and recent run records, return a list of
    expected run windows that have no matching actual run.

    Args:
        schedule:       cron expression, e.g. "0 2 * * *"
        last_runs:      list of dicts with "timestamp" key (ISO string)
        lookback_hours: how far back to check for missing runs
    """
    try:
        from croniter import croniter
    except ImportError:
        logger.warning("croniter not installed — skipping missing run detection")
        return []

    if not schedule or not croniter.is_valid(schedule):
        return []

    now       = datetime.now(timezone.utc)
    start     = now - timedelta(hours=lookback_hours)
    tolerance = timedelta(minutes=_MISSING_RUN_TOLERANCE_MINUTES)

    # Collect actual run timestamps
    actual_times: list[datetime] = []
    for r in last_runs:
        ts = r.get("timestamp")
        if not ts:
            continue
        try:
            dt = datetime.fromisoformat(str(ts))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            actual_times.append(dt)
        except (ValueError, TypeError):
            pass

    # Iterate expected fire times in the lookback window
    cron     = croniter(schedule, start - timedelta(minutes=1))
    missing  = []

    while True:
        expected = cron.get_next(datetime).replace(tzinfo=timezone.utc)
        if expected > now:
            break

        window_start = expected - tolerance
        window_end   = expected + tolerance

        ran = any(window_start <= t <= window_end for t in actual_times)
        if not ran:
            missing.append({
                "type":        "MISSING_RUN",
                "severity":    "HIGH",
                "description": f"Expected run at {expected.strftime('%Y-%m-%d %H:%M UTC')} never occurred",
                "expected_at": expected.isoformat(),
                "tolerance_minutes": _MISSING_RUN_TOLERANCE_MINUTES,
            })

    return missing


# ══════════════════════════════════════════════════════════════════════════════
# 4. REPEATED FAILURE DETECTOR — sliding window
# ══════════════════════════════════════════════════════════════════════════════

"""
Why sliding window for repeated failures?
- Simple, zero-latency, no model needed
- Escalating severity: 2 failures = MEDIUM, 3+ = HIGH, 5+ = CRITICAL
- Catches both consecutive failures and burst failures within a time window

Example:
    statuses = ["success", "failure", "failure", "failure"]
    consecutive = 0
    for s in reversed(statuses):
        if s == "failure": consecutive += 1
        else: break
    # consecutive == 3 → HIGH severity
"""

_FAILURE_THRESHOLDS = [
    (5, "CRITICAL", "5+ consecutive failures — pipeline is critically broken"),
    (3, "HIGH",     "3+ consecutive failures — immediate investigation required"),
    (2, "MEDIUM",   "2 consecutive failures — monitor closely"),
]

_BURST_WINDOW_HOURS   = 1     # look at failures within last 1 hour
_BURST_THRESHOLD      = 3     # 3+ failures in 1 hour = burst anomaly


def _repeated_failure_detect(recent_docs: list[dict]) -> list[dict]:
    """
    Detect consecutive failures and burst failures from recent run history.

    Args:
        recent_docs: list of metric dicts sorted newest-first, each with
                     "status" and "timestamp" keys.
    """
    anomalies = []

    # ── Consecutive failures ──────────────────────────────────────────────────
    consecutive = 0
    for doc in recent_docs:
        if doc.get("status") == "failure":
            consecutive += 1
        else:
            break

    for threshold, severity, message in _FAILURE_THRESHOLDS:
        if consecutive >= threshold:
            anomalies.append({
                "type":               "REPEATED_FAILURE",
                "severity":           severity,
                "description":        message,
                "consecutive_count":  consecutive,
            })
            break   # only report the highest matching threshold

    # ── Burst failures (N failures within last hour) ──────────────────────────
    cutoff = datetime.now(timezone.utc) - timedelta(hours=_BURST_WINDOW_HOURS)
    burst_count = 0
    for doc in recent_docs:
        ts = doc.get("timestamp")
        if not ts:
            continue
        try:
            dt = datetime.fromisoformat(str(ts))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
        except (ValueError, TypeError):
            continue
        if dt < cutoff:
            break
        if doc.get("status") == "failure":
            burst_count += 1

    if burst_count >= _BURST_THRESHOLD and consecutive < 2:
        # Only report burst if not already covered by consecutive
        anomalies.append({
            "type":        "BURST_FAILURE",
            "severity":    "HIGH",
            "description": f"{burst_count} failures in the last {_BURST_WINDOW_HOURS}h",
            "burst_count": burst_count,
            "window_hours": _BURST_WINDOW_HOURS,
        })

    return anomalies


# ══════════════════════════════════════════════════════════════════════════════
# PUBLIC API — run all detectors on one metric doc
# ══════════════════════════════════════════════════════════════════════════════

async def detect_anomalies(doc: dict, db, schedule: Optional[str] = None) -> dict:
    """
    Run all four detectors against a single metric document.

    Args:
        doc:      metric dict (same shape as JobMetric)
        db:       Motor async DB handle
        schedule: cron expression for the job (enables missing-run detection)

    Returns:
        {
          "job_id":    ...,
          "job_name":  ...,
          "detected":  bool,
          "anomaly_count": int,
          "anomalies": [ { type, severity, description, ... }, ... ],
          "highest_severity": "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "NONE"
        }
    """
    job_name = doc.get("job_name")
    org_id   = doc.get("org_id")
    anomalies: list[dict] = []

    # 1. IsolationForest
    iso_result = _iso_detect(doc)
    if iso_result:
        anomalies.append(iso_result)

    # 2. Z-score per metric
    zscore_results = await _zscore_detect(doc, db)
    anomalies.extend(zscore_results)

    # 3. Missing runs (needs schedule + recent history)
    if schedule:
        recent = await db["JobMetric"].find(
            {"job_name": job_name, "org_id": org_id},
            {"timestamp": 1, "_id": 0}
        ).sort("timestamp", -1).limit(200).to_list(length=200)
        missing = _check_missing_runs(schedule, recent)
        anomalies.extend(missing)

    # 4. Repeated / burst failures
    recent_full = await db["JobMetric"].find(
        {"job_name": job_name, "org_id": org_id},
        {"status": 1, "timestamp": 1, "_id": 0}
    ).sort("timestamp", -1).limit(20).to_list(length=20)
    anomalies.extend(_repeated_failure_detect(recent_full))

    # Severity ranking
    _sev = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "NONE": 4}
    anomalies.sort(key=lambda a: _sev.get(a["severity"], 4))
    highest = anomalies[0]["severity"] if anomalies else "NONE"

    return {
        "job_id":           doc.get("job_id"),
        "job_name":         job_name,
        "org_id":           org_id,
        "detected_at":      datetime.now(timezone.utc).isoformat(),
        "detected":         bool(anomalies),
        "anomaly_count":    len(anomalies),
        "highest_severity": highest,
        "anomalies":        anomalies,
    }
