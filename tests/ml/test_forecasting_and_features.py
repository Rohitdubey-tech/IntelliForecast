"""Unit tests for leak-free feature engineering, chronological splitting, metrics, and forecasting."""

import numpy as np
import pandas as pd

from ml.evaluation.metrics import compute_metrics
from ml.feature_engineering.features import engineer_features
from ml.forecasting.forecaster import generate_forecast
from ml.training.trainer import chronological_split


def _make_synthetic_series(n_days: int = 80) -> pd.DataFrame:
    dates = pd.date_range("2024-01-01", periods=n_days, freq="D")
    return pd.DataFrame(
        {
            "date": dates.strftime("%Y-%m-%d"),
            "product_id": "SKU-TEST",
            "product_name": "Test Product",
            "category": "Pharmacy",
            "store_id": "STR-001",
            "units_sold": [50 + (i % 7) * 5 for i in range(n_days)],
            "unit_price": 12.5,
            "inventory_level": 500,
            "promotional_flag": [1 if i % 10 == 0 else 0 for i in range(n_days)],
        }
    )


def test_leak_free_lag_and_rolling_features():
    df = _make_synthetic_series(60)
    feat_df, _ = engineer_features(df, drop_na_lags=True)
    assert not feat_df.empty
    # Verify lag_1 at row t equals units_sold at t-1 in original series
    orig = df.set_index("date")["units_sold"]
    for _, row in feat_df.head(5).iterrows():
        prev_date = (pd.to_datetime(row["date"]) - pd.Timedelta(days=1)).strftime("%Y-%m-%d")
        assert row["lag_1"] == orig.loc[prev_date]


def test_chronological_split_no_future_leakage():
    df = _make_synthetic_series(90)
    feat_df, _ = engineer_features(df, drop_na_lags=True)
    train_df, val_df, test_df = chronological_split(feat_df)
    assert train_df["date"].max() < val_df["date"].min()
    assert val_df["date"].max() < test_df["date"].min()


def test_metrics_handles_zero_demand():
    y_true = np.array([0.0, 10.0, 20.0, 0.0, 30.0])
    y_pred = np.array([1.0, 12.0, 18.0, 0.0, 27.0])
    m = compute_metrics(y_true, y_pred)
    assert m["mae"] >= 0
    assert m["rmse"] >= m["mae"]
    assert 0 <= m["wape"] <= 100


def test_generate_forecast_horizon():
    sample_df = pd.read_csv("data/sample_retail_sales.csv")
    fc = generate_forecast(sample_df, horizon_days=14, product_id="SKU-301", store_id="STR-001")
    assert len(fc["daily_forecast"]) == 14
    for row in fc["daily_forecast"]:
        assert row["predicted_units"] >= 0
        assert row["lower_bound"] <= row["predicted_units"] <= row["upper_bound"]

