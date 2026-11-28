"""Recursive multi-step demand forecasting engine with confidence intervals."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from ml.feature_engineering.features import FEATURE_COLUMNS, build_single_step_feature_row


def load_model_bundle(models_dir: str | Path = "data/models", model_key: str | None = None) -> dict[str, Any]:
    """Load the latest persisted model bundle."""
    latest_path = Path(models_dir) / "latest_model.joblib"
    if not latest_path.exists():
        raise FileNotFoundError("No trained model found. Please train models first.")
    bundle = joblib.load(latest_path)
    if model_key and model_key in bundle.get("all_models", {}):
        bundle["active_model"] = bundle["all_models"][model_key]
        bundle["active_model_key"] = model_key
    else:
        bundle["active_model"] = bundle["model"]
        bundle["active_model_key"] = bundle["best_model_key"]
    return bundle


def generate_forecast(
    df: pd.DataFrame,
    horizon_days: int = 30,
    product_id: str | None = None,
    store_id: str | None = None,
    category: str | None = None,
    models_dir: str | Path = "data/models",
    model_key: str | None = None,
    promo_future: int = 0,
) -> dict[str, Any]:
    """
    Generate future daily, weekly, and monthly demand forecasts with 95% confidence intervals.
    """
    bundle = load_model_bundle(models_dir=models_dir, model_key=model_key)
    model = bundle["active_model"]
    encoders = bundle["encoders"]
    residual_std = float(bundle.get("residual_std", 25.0))

    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])

    if product_id and product_id != "ALL":
        work = work[work["product_id"] == product_id]
    if store_id and store_id != "ALL":
        work = work[work["store_id"] == store_id]
    if category and category != "ALL":
        work = work[work["category"] == category]

    if work.empty:
        raise ValueError("No historical records match the selected product/store/category filters.")

    # Group by (store_id, product_id) and forecast each matching series, then aggregate
    series_forecasts: list[pd.DataFrame] = []
    hist_agg = (
        work.groupby("date", as_index=False)
        .agg(units_sold=("units_sold", "sum"), unit_price=("unit_price", "mean"))
        .sort_values("date")
    )

    n_series = work.groupby(["store_id", "product_id"]).ngroups
    # Combined residual std scales with sqrt(n_series) under independence assumption
    agg_std = residual_std * math.sqrt(max(1, n_series))

    for (s_id, p_id), grp in work.groupby(["store_id", "product_id"]):
        grp = grp.sort_values("date")
        history_units = grp["units_sold"].astype(float).tolist()
        last_date = grp["date"].max()
        last_price = float(grp["unit_price"].iloc[-1])
        cat_val = str(grp["category"].iloc[-1])

        s_code = encoders["store_id"].get(str(s_id), 0)
        p_code = encoders["product_id"].get(str(p_id), 0)
        c_code = encoders["category"].get(cat_val, 0)

        rows = []
        for step in range(1, horizon_days + 1):
            target_date = last_date + pd.Timedelta(days=step)
            feat_row = build_single_step_feature_row(
                history_units=history_units,
                target_date=target_date,
                unit_price=last_price,
                prev_price=last_price,
                promotional_flag=promo_future,
                holiday_flag=0,
                store_code=s_code,
                product_code=p_code,
                category_code=c_code,
            )
            X_step = pd.DataFrame([feat_row])[FEATURE_COLUMNS]
            pred = max(0.0, float(model.predict(X_step)[0]))
            history_units.append(pred)
            rows.append({"date": target_date, "predicted_units": pred, "step": step})
        series_forecasts.append(pd.DataFrame(rows))

    combined = pd.concat(series_forecasts, ignore_index=True)
    daily_fc = (
        combined.groupby(["date", "step"], as_index=False)["predicted_units"]
        .sum()
        .sort_values("date")
    )

    daily_records = []
    for _, r in daily_fc.iterrows():
        pred = float(r["predicted_units"])
        step = int(r["step"])
        margin = 1.96 * agg_std * math.sqrt(1.0 + step * 0.025)
        lower = max(0.0, pred - margin)
        upper = pred + margin
        uncertainty_pct = round((margin / pred * 100.0), 1) if pred > 0 else 0.0
        daily_records.append({
            "date": r["date"].strftime("%Y-%m-%d"),
            "predicted_units": round(pred, 1),
            "lower_bound": round(lower, 1),
            "upper_bound": round(upper, 1),
            "uncertainty_pct": uncertainty_pct,
        })

    fc_df = pd.DataFrame(daily_records)
    fc_df["dt"] = pd.to_datetime(fc_df["date"])
    fc_df["week"] = fc_df["dt"].dt.to_period("W").apply(lambda p: p.start_time.strftime("%Y-%m-%d"))
    fc_df["month"] = fc_df["dt"].dt.strftime("%Y-%m")

    weekly_fc = (
        fc_df.groupby("week", as_index=False)
        .agg(
            predicted_units=("predicted_units", "sum"),
            lower_bound=("lower_bound", "sum"),
            upper_bound=("upper_bound", "sum"),
        )
        .sort_values("week")
    )
    monthly_fc = (
        fc_df.groupby("month", as_index=False)
        .agg(
            predicted_units=("predicted_units", "sum"),
            lower_bound=("lower_bound", "sum"),
            upper_bound=("upper_bound", "sum"),
        )
        .sort_values("month")
    )

    hist_tail = hist_agg.tail(60)
    historical_records = [
        {"date": r["date"].strftime("%Y-%m-%d"), "actual_units": int(r["units_sold"])}
        for _, r in hist_tail.iterrows()
    ]

    total_pred = float(fc_df["predicted_units"].sum())
    avg_daily = total_pred / max(1, horizon_days)
    avg_unc = float(fc_df["uncertainty_pct"].mean()) if not fc_df.empty else 0.0

    return {
        "filters": {
            "product_id": product_id or "ALL",
            "store_id": store_id or "ALL",
            "category": category or "ALL",
            "horizon_days": horizon_days,
        },
        "model_used": bundle["best_model_name"] if not model_key else bundle["active_model_key"],
        "model_version": bundle["version"],
        "summary": {
            "total_predicted_demand": round(total_pred, 1),
            "avg_daily_forecast": round(avg_daily, 1),
            "avg_uncertainty_pct": round(avg_unc, 1),
            "historical_avg_daily": round(float(hist_agg["units_sold"].mean()), 1),
        },
        "historical": historical_records,
        "daily_forecast": daily_records,
        "weekly_forecast": [
            {
                "week": r["week"],
                "predicted_units": round(float(r["predicted_units"]), 1),
                "lower_bound": round(float(r["lower_bound"]), 1),
                "upper_bound": round(float(r["upper_bound"]), 1),
            }
            for _, r in weekly_fc.iterrows()
        ],
        "monthly_forecast": [
            {
                "month": r["month"],
                "predicted_units": round(float(r["predicted_units"]), 1),
                "lower_bound": round(float(r["lower_bound"]), 1),
                "upper_bound": round(float(r["upper_bound"]), 1),
            }
            for _, r in monthly_fc.iterrows()
        ],
    }

