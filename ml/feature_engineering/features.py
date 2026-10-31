"""Leak-free time-series feature engineering for demand forecasting."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

LAG_DAYS = [1, 7, 14, 30]
ROLLING_WINDOWS = [7, 14, 30]

FEATURE_COLUMNS = [
    "lag_1",
    "lag_7",
    "lag_14",
    "lag_30",
    "rolling_mean_7",
    "rolling_mean_14",
    "rolling_mean_30",
    "rolling_std_7",
    "rolling_std_14",
    "rolling_std_30",
    "day_of_week",
    "week_of_year",
    "month",
    "quarter",
    "is_weekend",
    "holiday_flag",
    "promotional_flag",
    "unit_price",
    "price_change_pct",
    "store_code",
    "product_code",
    "category_code",
]


def build_encoders(df: pd.DataFrame) -> dict[str, dict[str, int]]:
    """Build deterministic categorical label mappings."""
    return {
        "store_id": {v: i for i, v in enumerate(sorted(df["store_id"].astype(str).unique()))},
        "product_id": {v: i for i, v in enumerate(sorted(df["product_id"].astype(str).unique()))},
        "category": {v: i for i, v in enumerate(sorted(df["category"].astype(str).unique()))},
    }


def engineer_features(
    df: pd.DataFrame,
    encoders: dict[str, dict[str, int]] | None = None,
    drop_na_lags: bool = True,
) -> tuple[pd.DataFrame, dict[str, dict[str, int]]]:
    """
    Generate strictly leak-free time-series features per (store_id, product_id).

    All lag and rolling statistics use shifted values (t-1 or earlier) so no target
    information from prediction time t or future t+k leaks into features.
    """
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])
    work = work.sort_values(["store_id", "product_id", "date"]).reset_index(drop=True)

    if encoders is None:
        encoders = build_encoders(work)

    grp = work.groupby(["store_id", "product_id"], sort=False)

    # Lag features
    for lag in LAG_DAYS:
        work[f"lag_{lag}"] = grp["units_sold"].shift(lag)

    # Shifted rolling means and standard deviations (strictly past observations only)
    shifted_sales = grp["units_sold"].shift(1)
    for w in ROLLING_WINDOWS:
        work[f"rolling_mean_{w}"] = (
            shifted_sales.groupby([work["store_id"], work["product_id"]])
            .rolling(window=w, min_periods=1)
            .mean()
            .reset_index(level=[0, 1], drop=True)
        )
        work[f"rolling_std_{w}"] = (
            shifted_sales.groupby([work["store_id"], work["product_id"]])
            .rolling(window=w, min_periods=1)
            .std()
            .reset_index(level=[0, 1], drop=True)
            .fillna(0.0)
        )

    # Calendar features
    work["day_of_week"] = work["date"].dt.day_of_week
    work["week_of_year"] = work["date"].dt.isocalendar().week.astype(int)
    work["month"] = work["date"].dt.month
    work["quarter"] = work["date"].dt.quarter
    work["is_weekend"] = work["day_of_week"].isin([5, 6]).astype(int)

    if "holiday_flag" not in work.columns:
        work["holiday_flag"] = 0
    else:
        work["holiday_flag"] = work["holiday_flag"].fillna(0).astype(int)

    work["promotional_flag"] = work["promotional_flag"].fillna(0).astype(int)

    # Price change relative to previous day (available at prediction time)
    work["price_change_pct"] = grp["unit_price"].pct_change().replace([np.inf, -np.inf], 0.0).fillna(0.0)

    # Categorical encodings
    work["store_code"] = work["store_id"].astype(str).map(encoders["store_id"]).fillna(-1).astype(int)
    work["product_code"] = work["product_id"].astype(str).map(encoders["product_id"]).fillna(-1).astype(int)
    work["category_code"] = work["category"].astype(str).map(encoders["category"]).fillna(-1).astype(int)

    if drop_na_lags:
        work = work.dropna(subset=[f"lag_{lag}" for lag in LAG_DAYS]).reset_index(drop=True)

    return work, encoders


def build_single_step_feature_row(
    history_units: list[float],
    target_date: pd.Timestamp,
    unit_price: float,
    prev_price: float,
    promotional_flag: int,
    holiday_flag: int,
    store_code: int,
    product_code: int,
    category_code: int,
) -> dict[str, Any]:
    """Build a single feature dictionary for recursive multi-step forecasting."""
    n = len(history_units)

    def get_lag(k: int) -> float:
        return float(history_units[-k]) if n >= k else float(np.mean(history_units)) if n > 0 else 0.0

    def get_roll_mean(w: int) -> float:
        window = history_units[-w:] if n >= 1 else [0.0]
        return float(np.mean(window))

    def get_roll_std(w: int) -> float:
        window = history_units[-w:] if n >= 2 else [0.0]
        return float(np.std(window, ddof=1)) if len(window) >= 2 else 0.0

    price_chg = ((unit_price - prev_price) / prev_price) if prev_price > 0 else 0.0
    dow = int(target_date.day_of_week)

    return {
        "lag_1": get_lag(1),
        "lag_7": get_lag(7),
        "lag_14": get_lag(14),
        "lag_30": get_lag(30),
        "rolling_mean_7": get_roll_mean(7),
        "rolling_mean_14": get_roll_mean(14),
        "rolling_mean_30": get_roll_mean(30),
        "rolling_std_7": get_roll_std(7),
        "rolling_std_14": get_roll_std(14),
        "rolling_std_30": get_roll_std(30),
        "day_of_week": dow,
        "week_of_year": int(target_date.isocalendar().week),
        "month": int(target_date.month),
        "quarter": int(target_date.quarter),
        "is_weekend": int(dow in (5, 6)),
        "holiday_flag": int(holiday_flag),
        "promotional_flag": int(promotional_flag),
        "unit_price": float(unit_price),
        "price_change_pct": float(price_chg),
        "store_code": int(store_code),
        "product_code": int(product_code),
        "category_code": int(category_code),
    }

