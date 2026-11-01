"""Automated Exploratory Data Analysis (EDA) engine."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def run_eda(df: pd.DataFrame) -> dict[str, Any]:
    """Generate comprehensive EDA insights from standardized retail sales data."""
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])
    work["revenue"] = work["units_sold"] * work["unit_price"]
    work["day_of_week"] = work["date"].dt.day_name()
    work["day_num"] = work["date"].dt.day_of_week
    work["month"] = work["date"].dt.strftime("%Y-%m")
    work["month_num"] = work["date"].dt.month
    work["week"] = work["date"].dt.to_period("W").apply(lambda p: p.start_time.strftime("%Y-%m-%d"))

    # 1. Daily, Weekly, Monthly demand
    daily = (
        work.groupby(work["date"].dt.strftime("%Y-%m-%d"), as_index=False)
        .agg(units_sold=("units_sold", "sum"), revenue=("revenue", "sum"))
        .sort_values("date")
        .tail(180)
    )
    weekly = (
        work.groupby("week", as_index=False)
        .agg(units_sold=("units_sold", "sum"), revenue=("revenue", "sum"))
        .sort_values("week")
    )
    monthly = (
        work.groupby("month", as_index=False)
        .agg(units_sold=("units_sold", "sum"), revenue=("revenue", "sum"))
        .sort_values("month")
    )

    # 2. Sales distribution (histogram)
    counts, bin_edges = np.histogram(work["units_sold"].dropna(), bins=12)
    sales_distribution = [
        {
            "range": f"{int(bin_edges[i])}-{int(bin_edges[i + 1])}",
            "count": int(counts[i]),
        }
        for i in range(len(counts))
    ]

    # 3. Product performance & volatility
    prod_grp = work.groupby(["product_id", "product_name", "category"], as_index=False).agg(
        total_units=("units_sold", "sum"),
        total_revenue=("revenue", "sum"),
        avg_daily_demand=("units_sold", "mean"),
        std_demand=("units_sold", "std"),
        avg_price=("unit_price", "mean"),
    )
    prod_grp["std_demand"] = prod_grp["std_demand"].fillna(0.0)
    prod_grp["cv"] = np.where(
        prod_grp["avg_daily_demand"] > 0,
        (prod_grp["std_demand"] / prod_grp["avg_daily_demand"]).round(3),
        0.0,
    )
    prod_grp = prod_grp.sort_values("total_revenue", ascending=False)
    product_performance = [
        {
            "product_id": r["product_id"],
            "product_name": r["product_name"],
            "category": r["category"],
            "total_units": int(r["total_units"]),
            "total_revenue": round(float(r["total_revenue"]), 2),
            "avg_daily_demand": round(float(r["avg_daily_demand"]), 2),
            "volatility_std": round(float(r["std_demand"]), 2),
            "cv": float(r["cv"]),
            "avg_price": round(float(r["avg_price"]), 2),
        }
        for _, r in prod_grp.iterrows()
    ]

    # 4. Category performance
    cat_grp = (
        work.groupby("category", as_index=False)
        .agg(total_units=("units_sold", "sum"), total_revenue=("revenue", "sum"))
        .sort_values("total_revenue", ascending=False)
    )
    total_rev_all = float(cat_grp["total_revenue"].sum()) or 1.0
    category_performance = [
        {
            "category": r["category"],
            "total_units": int(r["total_units"]),
            "total_revenue": round(float(r["total_revenue"]), 2),
            "share_pct": round(float(r["total_revenue"]) / total_rev_all * 100, 1),
        }
        for _, r in cat_grp.iterrows()
    ]

    # 5. Seasonal trends (Day of week & Month of year)
    dow_grp = (
        work.groupby(["day_num", "day_of_week"], as_index=False)["units_sold"]
        .mean()
        .sort_values("day_num")
    )
    day_of_week_pattern = [
        {"day": r["day_of_week"][:3], "avg_units": round(float(r["units_sold"]), 2)}
        for _, r in dow_grp.iterrows()
    ]

    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    moy_grp = work.groupby("month_num", as_index=False)["units_sold"].mean().sort_values("month_num")
    monthly_seasonality = [
        {"month": month_names[int(r["month_num"]) - 1], "avg_units": round(float(r["units_sold"]), 2)}
        for _, r in moy_grp.iterrows()
    ]

    # 6. Promotion impact
    promo_grp = work.groupby("promotional_flag", as_index=False)["units_sold"].mean()
    no_promo_avg = float(promo_grp.loc[promo_grp["promotional_flag"] == 0, "units_sold"].iloc[0]) if (promo_grp["promotional_flag"] == 0).any() else 0.0
    promo_avg = float(promo_grp.loc[promo_grp["promotional_flag"] == 1, "units_sold"].iloc[0]) if (promo_grp["promotional_flag"] == 1).any() else 0.0
    promo_uplift_pct = round(((promo_avg - no_promo_avg) / no_promo_avg * 100), 2) if no_promo_avg > 0 else 0.0

    # 7. Holiday impact (use holiday_flag if present, else infer weekend/december peaks)
    if "holiday_flag" in work.columns:
        hol_col = work["holiday_flag"].fillna(0).astype(int)
    else:
        hol_col = work["date"].dt.day_of_week.isin([5, 6]).astype(int)
    hol_non = float(work.loc[hol_col == 0, "units_sold"].mean()) if (hol_col == 0).any() else 0.0
    hol_yes = float(work.loc[hol_col == 1, "units_sold"].mean()) if (hol_col == 1).any() else 0.0
    holiday_impact = {
        "non_holiday_avg": round(hol_non, 2),
        "holiday_avg": round(hol_yes, 2),
        "uplift_pct": round(((hol_yes - hol_non) / hol_non * 100), 2) if hol_non > 0 else 0.0,
    }

    # 8. Correlation matrix
    corr_df = work[["units_sold", "unit_price", "inventory_level", "promotional_flag", "day_num", "month_num"]].rename(
        columns={"day_num": "day_of_week", "month_num": "month"}
    )
    corr_mat = corr_df.corr().fillna(0.0).round(3)
    correlation_matrix = {
        "columns": list(corr_mat.columns),
        "values": corr_mat.values.tolist(),
    }

    return {
        "daily_demand": [
            {"date": r["date"], "units_sold": int(r["units_sold"]), "revenue": round(float(r["revenue"]), 2)}
            for _, r in daily.iterrows()
        ],
        "weekly_demand": [
            {"week": r["week"], "units_sold": int(r["units_sold"]), "revenue": round(float(r["revenue"]), 2)}
            for _, r in weekly.iterrows()
        ],
        "monthly_demand": [
            {"month": r["month"], "units_sold": int(r["units_sold"]), "revenue": round(float(r["revenue"]), 2)}
            for _, r in monthly.iterrows()
        ],
        "sales_distribution": sales_distribution,
        "product_performance": product_performance,
        "category_performance": category_performance,
        "day_of_week_pattern": day_of_week_pattern,
        "monthly_seasonality": monthly_seasonality,
        "promotion_impact": {
            "non_promo_avg": round(no_promo_avg, 2),
            "promo_avg": round(promo_avg, 2),
            "uplift_pct": promo_uplift_pct,
        },
        "holiday_impact": holiday_impact,
        "correlation_matrix": correlation_matrix,
    }

