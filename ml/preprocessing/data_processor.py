"""Data ingestion, validation, profiling, and cleaning for IntelliForecast."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ml.preprocessing.dataset_adapter import (
    STANDARD_COLUMNS,
    adapt_rossmann_to_standard,
    is_rossmann_format,
)


class DataValidationError(ValueError):
    """Raised when uploaded dataset fails schema or type validation."""

    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("; ".join(errors))


def load_dataframe_from_bytes(content: bytes, filename: str) -> pd.DataFrame:
    """Load CSV or Excel bytes into a pandas DataFrame."""
    ext = Path(filename).suffix.lower()
    if ext == ".csv":
        df = pd.read_csv(BytesIO(content))
    elif ext in {".xlsx", ".xls"}:
        df = pd.read_excel(BytesIO(content))
    else:
        raise DataValidationError([f"Unsupported file format '{ext}'. Please upload .csv, .xlsx, or .xls."])

    if is_rossmann_format(df):
        df = adapt_rossmann_to_standard(df, max_stores=12)
    return df


def validate_schema(df: pd.DataFrame) -> list[str]:
    """Validate that DataFrame contains all required columns and valid basic types."""
    errors: list[str] = []
    missing_cols = [c for c in STANDARD_COLUMNS if c not in df.columns]
    if missing_cols:
        errors.append(f"Missing required columns: {', '.join(missing_cols)}")
        return errors

    if df.empty:
        errors.append("Uploaded dataset contains 0 rows.")
        return errors

    parsed_dates = pd.to_datetime(df["date"], errors="coerce")
    invalid_dates = int(parsed_dates.isna().sum())
    if invalid_dates == len(df):
        errors.append("Column 'date' contains no valid dates.")

    for num_col in ["units_sold", "unit_price", "inventory_level", "promotional_flag"]:
        coerced = pd.to_numeric(df[num_col], errors="coerce")
        if coerced.isna().all():
            errors.append(f"Column '{num_col}' must contain numeric values.")

    return errors


def compute_dataset_summary(df: pd.DataFrame) -> dict[str, Any]:
    """Compute comprehensive dataset quality, missingness, duplicate, outlier, and numeric stats."""
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"], errors="coerce")

    missing_values = {col: int(work[col].isna().sum()) for col in work.columns}
    duplicate_rows = int(work.duplicated(subset=["date", "product_id", "store_id"]).sum()) if set(
        ["date", "product_id", "store_id"]
    ).issubset(work.columns) else int(work.duplicated().sum())

    # IQR outlier detection on units_sold
    units = pd.to_numeric(work["units_sold"], errors="coerce").dropna()
    outlier_count = 0
    if len(units) > 4:
        q1, q3 = float(units.quantile(0.25)), float(units.quantile(0.75))
        iqr = q3 - q1
        upper = q3 + 1.5 * iqr
        lower = max(0.0, q1 - 1.5 * iqr)
        outlier_count = int(((units > upper) | (units < lower)).sum())

    numeric_cols = ["units_sold", "unit_price", "inventory_level", "promotional_flag"]
    numeric_stats: dict[str, dict[str, float]] = {}
    for col in numeric_cols:
        if col in work.columns:
            s = pd.to_numeric(work[col], errors="coerce").dropna()
            if not s.empty:
                numeric_stats[col] = {
                    "mean": round(float(s.mean()), 2),
                    "std": round(float(s.std(ddof=0)), 2),
                    "min": round(float(s.min()), 2),
                    "median": round(float(s.median()), 2),
                    "max": round(float(s.max()), 2),
                }

    valid_dates = work["date"].dropna()
    date_min = valid_dates.min().strftime("%Y-%m-%d") if not valid_dates.empty else None
    date_max = valid_dates.max().strftime("%Y-%m-%d") if not valid_dates.empty else None

    return {
        "row_count": int(len(work)),
        "column_count": int(len(work.columns)),
        "columns": list(work.columns),
        "date_range": {"start": date_min, "end": date_max},
        "unique_products": int(work["product_id"].nunique()) if "product_id" in work.columns else 0,
        "unique_stores": int(work["store_id"].nunique()) if "store_id" in work.columns else 0,
        "unique_categories": int(work["category"].nunique()) if "category" in work.columns else 0,
        "missing_values": missing_values,
        "total_missing": int(sum(missing_values.values())),
        "duplicate_records": duplicate_rows,
        "outlier_count": outlier_count,
        "numeric_stats": numeric_stats,
    }


def clean_dataset(
    df: pd.DataFrame,
    missing_strategy: str = "median",
    remove_duplicates: bool = True,
    outlier_strategy: str = "iqr_clip",
    fill_missing_dates: bool = True,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """
    Clean dataset: standardize types, handle duplicates, missing values, outliers,
    and optionally fill missing calendar dates per (store_id, product_id) with 0 demand.
    """
    work = df.copy()
    initial_rows = len(work)

    work["date"] = pd.to_datetime(work["date"], errors="coerce")
    work = work.dropna(subset=["date", "product_id", "store_id"])

    for col in ["units_sold", "unit_price", "inventory_level", "promotional_flag"]:
        work[col] = pd.to_numeric(work[col], errors="coerce")

    duplicates_removed = 0
    if remove_duplicates:
        before = len(work)
        work = work.drop_duplicates(subset=["date", "product_id", "store_id"], keep="last")
        duplicates_removed = before - len(work)

    work = work.sort_values(["store_id", "product_id", "date"]).reset_index(drop=True)

    # Missing value handling
    if missing_strategy == "drop":
        work = work.dropna(subset=STANDARD_COLUMNS)
    elif missing_strategy == "forward_fill":
        work[STANDARD_COLUMNS] = work.groupby(["store_id", "product_id"], group_keys=False).apply(
            lambda g: g[STANDARD_COLUMNS].ffill().bfill()
        )
    elif missing_strategy == "zero":
        work["units_sold"] = work["units_sold"].fillna(0)
        work["inventory_level"] = work["inventory_level"].fillna(0)
        work["promotional_flag"] = work["promotional_flag"].fillna(0)
        work["unit_price"] = work["unit_price"].fillna(work["unit_price"].median())
    else:  # median
        for col in ["units_sold", "unit_price", "inventory_level"]:
            med = work[col].median()
            work[col] = work[col].fillna(0 if pd.isna(med) else med)
        work["promotional_flag"] = work["promotional_flag"].fillna(0)

    work["units_sold"] = work["units_sold"].clip(lower=0)
    work["unit_price"] = work["unit_price"].clip(lower=0.01)
    work["inventory_level"] = work["inventory_level"].clip(lower=0)
    work["promotional_flag"] = work["promotional_flag"].round().clip(0, 1).astype(int)

    # Outlier handling on units_sold
    outliers_capped = 0
    if outlier_strategy == "iqr_clip" and len(work) > 4:
        q1 = work["units_sold"].quantile(0.25)
        q3 = work["units_sold"].quantile(0.75)
        iqr = q3 - q1
        upper = q3 + 1.5 * iqr
        lower = max(0.0, q1 - 1.5 * iqr)
        mask = (work["units_sold"] > upper) | (work["units_sold"] < lower)
        outliers_capped = int(mask.sum())
        work["units_sold"] = work["units_sold"].clip(lower=lower, upper=upper)
    elif outlier_strategy == "zscore_clip" and len(work) > 4:
        mean = work["units_sold"].mean()
        std = work["units_sold"].std(ddof=0)
        if std > 0:
            upper = mean + 3 * std
            lower = max(0.0, mean - 3 * std)
            mask = (work["units_sold"] > upper) | (work["units_sold"] < lower)
            outliers_capped = int(mask.sum())
            work["units_sold"] = work["units_sold"].clip(lower=lower, upper=upper)

    # Handle missing calendar dates per (store_id, product_id)
    dates_filled = 0
    if fill_missing_dates and not work.empty:
        reindexed_parts = []
        for (store_id, product_id), grp in work.groupby(["store_id", "product_id"], sort=False):
            full_idx = pd.date_range(grp["date"].min(), grp["date"].max(), freq="D")
            if len(full_idx) > len(grp):
                dates_filled += len(full_idx) - len(grp)
                grp_indexed = grp.set_index("date").reindex(full_idx)
                grp_indexed.index.name = "date"
                grp_indexed["store_id"] = store_id
                grp_indexed["product_id"] = product_id
                grp_indexed["product_name"] = grp_indexed["product_name"].ffill().bfill()
                grp_indexed["category"] = grp_indexed["category"].ffill().bfill()
                grp_indexed["units_sold"] = grp_indexed["units_sold"].fillna(0)
                grp_indexed["unit_price"] = grp_indexed["unit_price"].ffill().bfill()
                grp_indexed["inventory_level"] = grp_indexed["inventory_level"].ffill().bfill()
                grp_indexed["promotional_flag"] = grp_indexed["promotional_flag"].fillna(0).astype(int)
                if "holiday_flag" in grp_indexed.columns:
                    grp_indexed["holiday_flag"] = grp_indexed["holiday_flag"].fillna(0).astype(int)
                reindexed_parts.append(grp_indexed.reset_index())
            else:
                reindexed_parts.append(grp)
        work = pd.concat(reindexed_parts, ignore_index=True)

    work["units_sold"] = work["units_sold"].round().astype(int)
    work["inventory_level"] = work["inventory_level"].round().astype(int)
    work["unit_price"] = work["unit_price"].round(2)
    work["date"] = pd.to_datetime(work["date"]).dt.strftime("%Y-%m-%d")

    report = {
        "initial_rows": initial_rows,
        "final_rows": int(len(work)),
        "duplicates_removed": duplicates_removed,
        "outliers_capped": outliers_capped,
        "missing_dates_filled": dates_filled,
    }
    return work, report

