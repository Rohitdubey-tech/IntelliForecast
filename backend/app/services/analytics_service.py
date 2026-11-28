"""Derived analytics used by the dashboard and model-evaluation views.

Everything here is computed from the active dataset and the persisted model bundle;
no values are synthesised.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from backend.app.inventory.optimizer import optimize_inventory
from ml.evaluation.metrics import compute_metrics
from ml.feature_engineering.features import FEATURE_COLUMNS, engineer_features
from ml.training.trainer import chronological_split


def _pct_change(current: float, previous: float) -> float | None:
    if previous is None or previous == 0:
        return None
    return round((current - previous) / abs(previous) * 100.0, 2)


def _window_stats(work: pd.DataFrame, start: pd.Timestamp, end: pd.Timestamp, days: int) -> dict[str, float]:
    win = work[(work["date"] > start) & (work["date"] <= end)]
    revenue = float(win["revenue"].sum())
    units = float(win["units_sold"].sum())
    daily_inv = win.groupby("date")["inventory_level"].sum()
    avg_inv = float(daily_inv.mean()) if not daily_inv.empty else 0.0
    # Annualised inventory turnover = (units sold / average on-hand units) scaled to 365 days
    turnover = (units / avg_inv) * (365.0 / days) if avg_inv > 0 else 0.0
    return {
        "revenue": round(revenue, 2),
        "units_sold": round(units, 1),
        "avg_daily_units": round(units / days, 1) if days else 0.0,
        "inventory_turnover": round(turnover, 2),
        "active_days": int(win["date"].nunique()),
    }


def build_period_comparison(df: pd.DataFrame, period_days: int, models_dir: str | Path) -> dict[str, Any]:
    """Compare the most recent `period_days` of data with the preceding window of equal length.

    Periods are anchored on the last date present in the dataset, not on today's date.
    """
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])
    work["revenue"] = work["units_sold"] * work["unit_price"]

    end = work["date"].max()
    cur_start = end - pd.Timedelta(days=period_days)
    prev_start = cur_start - pd.Timedelta(days=period_days)

    current = _window_stats(work, cur_start, end, period_days)
    previous = _window_stats(work, prev_start, cur_start, period_days)

    # Stock-out risk now vs. as of the end of the previous period
    inv_now = optimize_inventory(work)["summary"]
    prior_df = work[work["date"] <= cur_start]
    inv_prev = optimize_inventory(prior_df)["summary"] if not prior_df.empty else None

    def risk_pct(summary: dict[str, Any] | None) -> float | None:
        if not summary or not summary["total_skus"]:
            return None
        return round(summary["high_stockout_count"] / summary["total_skus"] * 100.0, 1)

    stockout_now = risk_pct(inv_now)
    stockout_prev = risk_pct(inv_prev)

    # Forecast accuracy = 100 - WAPE of the production model on the held-out test set
    accuracy = None
    accuracy_meta: dict[str, Any] = {}
    latest = Path(models_dir) / "latest_model.joblib"
    if latest.exists():
        bundle = joblib.load(latest)
        best = next((m for m in bundle["comparison"] if m["model_key"] == bundle["best_model_key"]), None)
        naive = next((m for m in bundle["comparison"] if m["model_key"] == "seasonal_naive"), None)
        if best:
            accuracy = round(100.0 - float(best["wape"]), 2)
            accuracy_meta = {
                "model_name": bundle["best_model_name"],
                "model_version": bundle["version"],
                "wape": best["wape"],
                "baseline_accuracy": round(100.0 - float(naive["wape"]), 2) if naive else None,
            }

    return {
        "period_days": period_days,
        "current_start": (cur_start + pd.Timedelta(days=1)).strftime("%Y-%m-%d"),
        "current_end": end.strftime("%Y-%m-%d"),
        "previous_start": (prev_start + pd.Timedelta(days=1)).strftime("%Y-%m-%d"),
        "previous_end": cur_start.strftime("%Y-%m-%d"),
        "current": current,
        "previous": previous,
        "change_pct": {
            "revenue": _pct_change(current["revenue"], previous["revenue"]),
            "units_sold": _pct_change(current["units_sold"], previous["units_sold"]),
            "inventory_turnover": _pct_change(current["inventory_turnover"], previous["inventory_turnover"]),
        },
        "stockout_risk_pct": stockout_now,
        "stockout_risk_pct_previous": stockout_prev,
        "forecast_accuracy_pct": accuracy,
        "forecast_accuracy_meta": accuracy_meta,
    }


_EVAL_CACHE: dict[tuple, dict[str, Any]] = {}


def compute_model_evaluation(
    df: pd.DataFrame,
    models_dir: str | Path,
    model_key: str | None = None,
    cache_key: Any = None,
) -> dict[str, Any]:
    """Re-score a persisted model on the chronological test split.

    Returns daily aggregated actual vs. predicted demand, residual distribution and a
    residual-vs-fitted sample. Only models stored in the bundle (ML regressors) can be scored.
    """
    latest = Path(models_dir) / "latest_model.joblib"
    if not latest.exists():
        raise FileNotFoundError("No trained model found. Please train models first.")
    bundle = joblib.load(latest)
    key = model_key or bundle["best_model_key"]
    models = bundle.get("all_models", {})
    if key not in models:
        raise ValueError(f"Model '{key}' has no persisted estimator and cannot be re-scored.")

    memo_key = (bundle["version"], key, cache_key)
    if memo_key in _EVAL_CACHE:
        return _EVAL_CACHE[memo_key]

    feat_df, _ = engineer_features(df, encoders=bundle["encoders"], drop_na_lags=True)
    _, _, test_df = chronological_split(feat_df)
    preds = np.clip(models[key].predict(test_df[FEATURE_COLUMNS]), 0.0, None)
    actual = test_df["units_sold"].to_numpy(dtype=float)
    residuals = actual - preds

    scored = pd.DataFrame({"date": pd.to_datetime(test_df["date"]).values, "actual": actual, "predicted": preds})
    daily = scored.groupby("date", as_index=False)[["actual", "predicted"]].sum().sort_values("date")

    counts, edges = np.histogram(residuals, bins=24)
    histogram = [
        {
            "bin_start": round(float(edges[i]), 1),
            "bin_end": round(float(edges[i + 1]), 1),
            "bin_mid": round(float((edges[i] + edges[i + 1]) / 2), 1),
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]

    rng = np.random.default_rng(7)
    idx = np.arange(len(preds))
    if len(idx) > 600:
        idx = np.sort(rng.choice(idx, size=600, replace=False))
    scatter = [
        {"predicted": round(float(preds[i]), 1), "actual": round(float(actual[i]), 1), "residual": round(float(residuals[i]), 1)}
        for i in idx
    ]

    model_name = next((m["model_name"] for m in bundle["comparison"] if m["model_key"] == key), key)
    result = {
        "model_key": key,
        "model_name": model_name,
        "model_version": bundle["version"],
        "test_rows": int(len(test_df)),
        "test_start": str(daily["date"].min().date()) if not daily.empty else None,
        "test_end": str(daily["date"].max().date()) if not daily.empty else None,
        "metrics": compute_metrics(actual, preds),
        "residual_stats": {
            "mean": round(float(np.mean(residuals)), 2),
            "std": round(float(np.std(residuals, ddof=1)), 2) if len(residuals) > 1 else 0.0,
            "median_abs": round(float(np.median(np.abs(residuals))), 2),
            "p05": round(float(np.percentile(residuals, 5)), 1),
            "p95": round(float(np.percentile(residuals, 95)), 1),
        },
        "daily": [
            {"date": d.strftime("%Y-%m-%d"), "actual": round(float(a), 1), "predicted": round(float(p), 1)}
            for d, a, p in zip(daily["date"], daily["actual"], daily["predicted"])
        ],
        "residual_histogram": histogram,
        "residual_scatter": scatter,
        "scoreable_models": [
            {"model_key": m["model_key"], "model_name": m["model_name"]}
            for m in bundle["comparison"]
            if m["model_key"] in models
        ],
    }
    _EVAL_CACHE[memo_key] = result
    return result
