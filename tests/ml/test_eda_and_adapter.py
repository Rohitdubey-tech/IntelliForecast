"""Unit tests for Rossmann dataset adapter, data cleaning, and automated EDA."""

import pandas as pd

from ml.evaluation.eda import run_eda
from ml.preprocessing.data_processor import clean_dataset, compute_dataset_summary, validate_schema
from ml.preprocessing.dataset_adapter import STANDARD_COLUMNS, adapt_rossmann_to_standard, is_rossmann_format


def test_rossmann_adapter_produces_standard_schema():
    raw = pd.DataFrame(
        {
            "Store": [1, 1, 1],
            "DayOfWeek": [5, 6, 7],
            "Date": ["2015-07-01", "2015-07-02", "2015-07-03"],
            "Sales": [5000, 6200, 0],
            "Customers": [500, 600, 0],
            "Open": [1, 1, 0],
            "Promo": [1, 0, 0],
            "StateHoliday": ["0", "0", "a"],
            "SchoolHoliday": [0, 0, 1],
        }
    )
    assert is_rossmann_format(raw)
    adapted = adapt_rossmann_to_standard(raw, max_stores=5)
    assert set(STANDARD_COLUMNS).issubset(set(adapted.columns))
    assert len(adapted) == 3
    assert adapted["units_sold"].iloc[0] == 500


def test_data_cleaning_removes_duplicates_and_caps_outliers():
    df = pd.DataFrame(
        {
            "date": ["2024-01-01", "2024-01-01", "2024-01-02", "2024-01-03", "2024-01-04", "2024-01-05"],
            "product_id": ["SKU-1"] * 6,
            "product_name": ["Item 1"] * 6,
            "category": ["Cat"] * 6,
            "store_id": ["STR-001"] * 6,
            "units_sold": [10, 12, 11, 10, 5000, 13],
            "unit_price": [9.99] * 6,
            "inventory_level": [100] * 6,
            "promotional_flag": [0] * 6,
        }
    )
    assert validate_schema(df) == []
    cleaned, report = clean_dataset(df, remove_duplicates=True, outlier_strategy="iqr_clip", fill_missing_dates=False)
    assert report["duplicates_removed"] == 1
    assert report["outliers_capped"] >= 1
    assert cleaned["units_sold"].max() < 5000


def test_automated_eda_returns_expected_sections():
    df = pd.read_csv("data/sample_retail_sales.csv").head(300)
    summary = compute_dataset_summary(df)
    assert summary["row_count"] == 300
    eda = run_eda(df)
    assert "daily_demand" in eda
    assert "promotion_impact" in eda
    assert "correlation_matrix" in eda

