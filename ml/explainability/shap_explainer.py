"""Explainable AI (SHAP) module for global and product-level demand explanations."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import shap

from ml.feature_engineering.features import FEATURE_COLUMNS, engineer_features
from ml.forecasting.forecaster import load_model_bundle

FEATURE_LABELS = {
    "lag_1": "Yesterday's Demand (Lag 1)",
    "lag_7": "Same Day Last Week (Lag 7)",
    "lag_14": "2 Weeks Ago Demand (Lag 14)",
    "lag_30": "Monthly Lag Demand (Lag 30)",
    "rolling_mean_7": "7-Day Rolling Average",
    "rolling_mean_14": "14-Day Rolling Average",
    "rolling_mean_30": "30-Day Rolling Average",
    "rolling_std_7": "7-Day Demand Volatility",
    "rolling_std_14": "14-Day Demand Volatility",
    "rolling_std_30": "30-Day Demand Volatility",
    "day_of_week": "Day of Week",
    "week_of_year": "Week of Year",
    "month": "Month Seasonality",
    "quarter": "Quarter",
    "is_weekend": "Weekend Indicator",
    "holiday_flag": "Holiday Effect",
    "promotional_flag": "Promotional Campaign",
    "unit_price": "Unit Price",
    "price_change_pct": "Price Change %",
    "store_code": "Store Profile",
    "product_code": "Product Identity",
    "category_code": "Product Category",
}


def compute_shap_explanations(
    df: pd.DataFrame,
    product_id: str | None = None,
    models_dir: str | Path = "data/models",
) -> dict[str, Any]:
    """Compute global SHAP feature importance and product-level prediction explanations."""
    bundle = load_model_bundle(models_dir=models_dir)
    model = bundle["active_model"]
    encoders = bundle["encoders"]

    feat_df, _ = engineer_features(df, encoders=encoders, drop_na_lags=True)
    if feat_df.empty:
        raise ValueError("Insufficient historical rows for SHAP explanation.")

    sample_df = feat_df.tail(400)
    X_sample = sample_df[FEATURE_COLUMNS]

    # Build appropriate SHAP explainer
    model_key = bundle["active_model_key"]
    if model_key in {"xgboost", "lightgbm", "random_forest"}:
        explainer = shap.TreeExplainer(model)
        shap_vals = explainer.shap_values(X_sample)
        base_value = float(np.mean(explainer.expected_value))
    else:
        # LinearRegression Pipeline fallback
        bg = shap.maskers.Independent(X_sample, max_samples=100)
        explainer = shap.Explainer(model.predict, bg)
        exp = explainer(X_sample.tail(150))
        shap_vals = exp.values
        base_value = float(np.mean(exp.base_values))
        X_sample = X_sample.tail(150)
        sample_df = sample_df.tail(150)

    if isinstance(shap_vals, list):
        shap_vals = shap_vals[0]

    mean_abs_shap = np.mean(np.abs(shap_vals), axis=0)
    global_importance = sorted(
        [
            {
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "importance": round(float(val), 3),
            }
            for col, val in zip(FEATURE_COLUMNS, mean_abs_shap)
        ],
        key=lambda x: x["importance"],
        reverse=True,
    )

    # Product-level local explanation (most recent record for product_id)
    if product_id and product_id != "ALL":
        prod_mask = (sample_df["product_id"] == product_id).to_numpy()
        if not np.any(prod_mask):
            # Fallback to full feat_df for that product
            prod_rows = feat_df[feat_df["product_id"] == product_id].tail(1)
            if prod_rows.empty:
                target_idx = len(sample_df) - 1
            else:
                X_one = prod_rows[FEATURE_COLUMNS]
                one_shap = explainer.shap_values(X_one) if model_key in {"xgboost", "lightgbm", "random_forest"} else explainer(X_one).values
                local_vals = one_shap[0]
                local_row = X_one.iloc[0]
                predicted_val = max(0.0, float(model.predict(X_one)[0]))
                target_idx = -1
        else:
            target_idx = int(np.where(prod_mask)[0][-1])
    else:
        target_idx = len(sample_df) - 1

    if target_idx != -1:
        local_vals = shap_vals[target_idx]
        local_row = X_sample.iloc[target_idx]
        predicted_val = max(0.0, float(model.predict(X_sample.iloc[[target_idx]])[0]))

    local_contributions = sorted(
        [
            {
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "value": round(float(local_row[col]), 2),
                "shap_value": round(float(sv), 2),
            }
            for col, sv in zip(FEATURE_COLUMNS, local_vals)
        ],
        key=lambda x: abs(x["shap_value"]),
        reverse=True,
    )

    top_pos = [c for c in local_contributions if c["shap_value"] > 0][:3]
    top_neg = [c for c in local_contributions if c["shap_value"] < 0][:2]

    promo_shap = next((c["shap_value"] for c in local_contributions if c["feature"] == "promotional_flag"), 0.0)
    lag_shap_sum = round(
        sum(c["shap_value"] for c in local_contributions if c["feature"].startswith("lag_") or c["feature"].startswith("rolling_")),
        2,
    )

    pos_text = ", ".join(f"{c['label']} (+{c['shap_value']} units)" for c in top_pos) or "baseline seasonality"
    neg_text = ", ".join(f"{c['label']} ({c['shap_value']} units)" for c in top_neg) or "minimal downward pressure"
    narrative = (
        f"The model predicts {round(predicted_val, 1)} units (base expectation: {round(base_value, 1)} units). "
        f"Key upward drivers: {pos_text}. Downward adjustments: {neg_text}. "
        f"Historical sales momentum accounts for {lag_shap_sum:+.1f} units, and promotional activity contributes {promo_shap:+.1f} units."
    )

    return {
        "model_used": bundle["best_model_name"],
        "product_id": product_id or "ALL",
        "base_value": round(base_value, 2),
        "predicted_value": round(predicted_val, 2),
        "global_importance": global_importance[:12],
        "local_contributions": local_contributions[:12],
        "promo_impact_units": round(promo_shap, 2),
        "historical_pattern_impact_units": lag_shap_sum,
        "narrative": narrative,
    }

