"""Dataset adapter for converting public retail datasets (e.g. Rossmann) to IntelliForecast's standardized schema."""

from __future__ import annotations

from pathlib import Path
from typing import Tuple

import numpy as np
import pandas as pd

STANDARD_COLUMNS = [
    "date",
    "product_id",
    "product_name",
    "category",
    "store_id",
    "units_sold",
    "unit_price",
    "inventory_level",
    "promotional_flag",
]

# Mapping of Rossmann (StoreType, Assortment) to realistic retail product lines
ROSSMANN_PRODUCT_MAP: dict[Tuple[str, str], Tuple[str, str, str]] = {
    ("a", "a"): ("SKU-101", "Daily OTC Essentials", "Health & Wellness"),
    ("a", "b"): ("SKU-102", "Express Pharmacy Pack", "Health & Wellness"),
    ("a", "c"): ("SKU-103", "Dermacare & Beauty Kit", "Personal Care"),
    ("b", "a"): ("SKU-201", "Travel Hygiene Bundle", "Personal Care"),
    ("b", "b"): ("SKU-202", "Convenience Snack & Care", "Convenience"),
    ("b", "c"): ("SKU-203", "Premium Travel Wellness", "Convenience"),
    ("c", "a"): ("SKU-301", "Family Cold & Flu Relief", "Pharmacy"),
    ("c", "b"): ("SKU-302", "First Aid & Bandage Set", "Pharmacy"),
    ("c", "c"): ("SKU-303", "Multivitamin & Immunity", "Supplements"),
    ("d", "a"): ("SKU-401", "Infant & Baby Care Pack", "Baby & Family"),
    ("d", "b"): ("SKU-402", "Organic Baby Formula", "Baby & Family"),
    ("d", "c"): ("SKU-403", "Botanical Skincare Serum", "Cosmetics"),
}


def is_rossmann_format(df: pd.DataFrame) -> bool:
    """Return True if DataFrame matches Rossmann train.csv columns."""
    required = {"Store", "Date", "Sales", "Customers", "Promo"}
    return required.issubset(set(df.columns))


def adapt_rossmann_to_standard(
    train_df: pd.DataFrame,
    store_df: pd.DataFrame | None = None,
    max_stores: int = 12,
) -> pd.DataFrame:
    """
    Adapt Rossmann Store Sales data into the standardized IntelliForecast schema.

    - Uses actual Rossmann Date, Store, Sales, Customers, Promo, StateHoliday, SchoolHoliday.
    - Derives unit_price = Sales / Customers (actual average basket price) on open days,
      with median store price fallback on closed/zero-customer days so revenue = units_sold * unit_price.
    - Maps (StoreType, Assortment) to product_id, product_name, and category.
    - Simulates a deterministic replenishment inventory_level series from historical demand.
    """
    df = train_df.copy()
    if store_df is not None:
        df = df.merge(store_df[["Store", "StoreType", "Assortment"]], on="Store", how="left")
    else:
        df["StoreType"] = "a"
        df["Assortment"] = "a"

    df["StoreType"] = df["StoreType"].fillna("a").astype(str)
    df["Assortment"] = df["Assortment"].fillna("a").astype(str)

    # Select diverse representative stores across all StoreType/Assortment pairs if max_stores is set
    if max_stores and df["Store"].nunique() > max_stores:
        rep_stores = (
            df[["Store", "StoreType", "Assortment"]]
            .drop_duplicates()
            .groupby(["StoreType", "Assortment"], as_index=False)
            .first()["Store"]
            .tolist()
        )
        # Pad up to max_stores if fewer combinations exist
        if len(rep_stores) < max_stores:
            extra = [s for s in sorted(df["Store"].unique()) if s not in rep_stores]
            rep_stores.extend(extra[: max_stores - len(rep_stores)])
        df = df[df["Store"].isin(rep_stores[:max_stores])].copy()

    df["date"] = pd.to_datetime(df["Date"]).dt.strftime("%Y-%m-%d")
    df["store_id"] = df["Store"].apply(lambda s: f"STR-{int(s):03d}")

    mapped = [
        ROSSMANN_PRODUCT_MAP.get((st, asrt), ("SKU-101", "Daily OTC Essentials", "Health & Wellness"))
        for st, asrt in zip(df["StoreType"], df["Assortment"])
    ]
    df["product_id"] = [m[0] for m in mapped]
    df["product_name"] = [m[1] for m in mapped]
    df["category"] = [m[2] for m in mapped]

    # Actual units/transactions and actual average unit price
    df["units_sold"] = df["Customers"].clip(lower=0).astype(int)
    raw_price = np.where(df["Customers"] > 0, df["Sales"] / df["Customers"], np.nan)
    df["unit_price"] = raw_price
    store_median_price = df.groupby("store_id")["unit_price"].transform("median").fillna(10.0)
    df["unit_price"] = df["unit_price"].fillna(store_median_price).round(2)

    df["promotional_flag"] = df["Promo"].fillna(0).astype(int).clip(0, 1)

    # Preserve holiday signal if present
    state_hol = df.get("StateHoliday", pd.Series("0", index=df.index)).astype(str) != "0"
    school_hol = df.get("SchoolHoliday", pd.Series(0, index=df.index)).fillna(0).astype(int) == 1
    df["holiday_flag"] = (state_hol | school_hol).astype(int)

    # Sort chronologically before deterministic inventory simulation
    df = df.sort_values(["store_id", "product_id", "date"]).reset_index(drop=True)

    # Deterministic inventory level based on 14-day rolling demand & weekly replenishment
    inv_levels = np.zeros(len(df), dtype=int)
    for (_, _), grp in df.groupby(["store_id", "product_id"], sort=False):
        idx = grp.index.to_numpy()
        demands = grp["units_sold"].to_numpy()
        avg_d = max(float(np.mean(demands[demands > 0])) if np.any(demands > 0) else 50.0, 10.0)
        target_stock = int(round(avg_d * 14))
        reorder_pt = int(round(avg_d * 5))
        stock = target_stock
        for i, pos in enumerate(idx):
            stock = max(0, stock - int(demands[i]))
            if stock <= reorder_pt:
                stock += int(round(avg_d * 10))
            inv_levels[pos] = stock
    df["inventory_level"] = inv_levels

    cols = STANDARD_COLUMNS + ["holiday_flag"]
    return df[cols]


def generate_sample_from_rossmann(
    raw_dir: str | Path = "data/raw",
    output_path: str | Path = "data/sample_retail_sales.csv",
    max_stores: int = 12,
) -> Path:
    """Create data/sample_retail_sales.csv from downloaded Rossmann raw files."""
    raw_dir = Path(raw_dir)
    output_path = Path(output_path)
    train_path = raw_dir / "train.csv"
    store_path = raw_dir / "store.csv"

    if not train_path.exists():
        raise FileNotFoundError(f"Rossmann train.csv not found at {train_path}")

    train_df = pd.read_csv(train_path, low_memory=False)
    store_df = pd.read_csv(store_path) if store_path.exists() else None
    std_df = adapt_rossmann_to_standard(train_df, store_df, max_stores=max_stores)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    std_df.to_csv(output_path, index=False)
    return output_path

