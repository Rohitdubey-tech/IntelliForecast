"""Business logic for dataset management, executive dashboard KPIs, and report exports."""

from __future__ import annotations

import shutil
from io import BytesIO
from pathlib import Path
from typing import Any

import pandas as pd
from fpdf import FPDF
from fpdf.enums import XPos, YPos

from backend.app.core.config import settings
from backend.app.inventory.optimizer import optimize_inventory
from ml.forecasting.forecaster import generate_forecast


def ensure_active_dataset() -> Path:
    """Ensure active_dataset.csv exists by copying the sample Rossmann dataset if needed."""
    active_path = Path(settings.ACTIVE_DATA_PATH)
    active_path.parent.mkdir(parents=True, exist_ok=True)
    if not active_path.exists():
        sample_path = Path(settings.SAMPLE_DATA_PATH)
        if sample_path.exists():
            shutil.copy2(sample_path, active_path)
        else:
            raise FileNotFoundError(f"Sample dataset not found at {sample_path}")
    return active_path


def load_active_df() -> pd.DataFrame:
    path = ensure_active_dataset()
    return pd.read_csv(path)


def save_active_df(df: pd.DataFrame) -> Path:
    active_path = Path(settings.ACTIVE_DATA_PATH)
    active_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(active_path, index=False)
    return active_path


def get_filter_options(df: pd.DataFrame) -> dict[str, Any]:
    products = (
        df[["product_id", "product_name", "category"]]
        .drop_duplicates()
        .sort_values("product_id")
        .to_dict(orient="records")
    )
    stores = sorted(df["store_id"].astype(str).unique().tolist())
    categories = sorted(df["category"].astype(str).unique().tolist())
    return {"products": products, "stores": stores, "categories": categories}


def build_executive_dashboard(df: pd.DataFrame) -> dict[str, Any]:
    """Compute all Module 1 Executive Dashboard KPIs and charts."""
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])
    work["revenue"] = work["units_sold"] * work["unit_price"]

    total_revenue = float(work["revenue"].sum())
    total_products = int(work["product_id"].nunique())
    total_orders = int(work["units_sold"].sum())

    daily_agg = (
        work.groupby("date", as_index=False)
        .agg(units_sold=("units_sold", "sum"), revenue=("revenue", "sum"))
        .sort_values("date")
    )
    avg_daily_demand = float(daily_agg["units_sold"].mean()) if not daily_agg.empty else 0.0

    # Inventory health & value
    inv_result = optimize_inventory(work)
    inv_summary = inv_result["summary"]
    inv_items = inv_result["items"]

    # Forecasted 30-day demand (uses trained model if available, else historical average fallback)
    forecast_30d_total = round(avg_daily_demand * 30, 1)
    hist_vs_pred_chart: list[dict[str, Any]] = []
    try:
        fc = generate_forecast(work, horizon_days=30, models_dir=settings.MODELS_DIR)
        forecast_30d_total = fc["summary"]["total_predicted_demand"]
        for h in fc["historical"][-30:]:
            hist_vs_pred_chart.append({"date": h["date"], "historical": h["actual_units"], "predicted": None})
        for f_row in fc["daily_forecast"]:
            hist_vs_pred_chart.append({"date": f_row["date"], "historical": None, "predicted": f_row["predicted_units"]})
    except FileNotFoundError:
        for _, r in daily_agg.tail(30).iterrows():
            hist_vs_pred_chart.append({
                "date": r["date"].strftime("%Y-%m-%d"),
                "historical": int(r["units_sold"]),
                "predicted": None,
            })

    # Monthly revenue & sales trend
    work["month"] = work["date"].dt.strftime("%Y-%m")
    monthly = (
        work.groupby("month", as_index=False)
        .agg(revenue=("revenue", "sum"), units_sold=("units_sold", "sum"))
        .sort_values("month")
        .tail(18)
    )

    # Top-performing products
    top_prods = (
        work.groupby(["product_id", "product_name", "category"], as_index=False)
        .agg(revenue=("revenue", "sum"), units_sold=("units_sold", "sum"))
        .sort_values("revenue", ascending=False)
        .head(6)
    )

    # Category-wise demand
    cat_demand = (
        work.groupby("category", as_index=False)
        .agg(units_sold=("units_sold", "sum"), revenue=("revenue", "sum"))
        .sort_values("units_sold", ascending=False)
    )

    # Stockout & overstock risk percentages
    total_skus = max(1, inv_summary["total_skus"])
    stockout_risk_pct = round(inv_summary["high_stockout_count"] / total_skus * 100, 1)
    overstock_risk_pct = round(inv_summary["high_overstock_count"] / total_skus * 100, 1)

    return {
        "kpis": {
            "total_revenue": round(total_revenue, 2),
            "total_products": total_products,
            "total_orders": total_orders,
            "avg_daily_demand": round(avg_daily_demand, 1),
            "forecasted_demand_30d": round(forecast_30d_total, 1),
            "inventory_value": inv_summary["total_inventory_value"],
            "stockout_risk_pct": stockout_risk_pct,
            "overstock_risk_pct": overstock_risk_pct,
            "high_stockout_skus": inv_summary["high_stockout_count"],
            "high_overstock_skus": inv_summary["high_overstock_count"],
        },
        "revenue_trend": [
            {"month": r["month"], "revenue": round(float(r["revenue"]), 2), "units_sold": int(r["units_sold"])}
            for _, r in monthly.iterrows()
        ],
        "historical_vs_predicted": hist_vs_pred_chart,
        "top_products": [
            {
                "product_id": r["product_id"],
                "product_name": r["product_name"],
                "category": r["category"],
                "revenue": round(float(r["revenue"]), 2),
                "units_sold": int(r["units_sold"]),
            }
            for _, r in top_prods.iterrows()
        ],
        "category_demand": [
            {
                "category": r["category"],
                "units_sold": int(r["units_sold"]),
                "revenue": round(float(r["revenue"]), 2),
            }
            for _, r in cat_demand.iterrows()
        ],
        "inventory_health": {
            "optimal": inv_summary["optimal_count"],
            "stockout_risk": inv_summary["high_stockout_count"],
            "overstock_risk": inv_summary["high_overstock_count"],
            "items": inv_items[:8],
        },
        "alerts": inv_result["alerts"],
    }


def generate_pdf_report(df: pd.DataFrame, model_perf: dict[str, Any] | None = None) -> bytes:
    """Generate a structured PDF executive & inventory report using FPDF2."""
    inv = optimize_inventory(df)
    dash = build_executive_dashboard(df)
    kpis = dash["kpis"]

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 18)
    pdf.cell(0, 12, "IntelliForecast - Demand & Inventory Executive Report", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 8, f"Total Revenue: ${kpis['total_revenue']:,.2f}  |  Total Orders: {kpis['total_orders']:,}  |  SKUs: {kpis['total_products']}", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.cell(0, 8, f"Avg Daily Demand: {kpis['avg_daily_demand']:,} units  |  30-Day Forecast: {kpis['forecasted_demand_30d']:,.1f} units  |  Inventory Value: ${kpis['inventory_value']:,.2f}", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(4)

    if model_perf and model_perf.get("comparison"):
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 10, f"Model Performance Summary (Best: {model_perf.get('best_model_name', 'N/A')})", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        for m in model_perf["comparison"]:
            pdf.cell(
                0,
                7,
                f"- {m['model_name']}: MAE={m['mae']}, RMSE={m['rmse']}, MAPE={m['mape']}%, WAPE={m['wape']}%, R2={m['r2']}",
                new_x=XPos.LMARGIN,
                new_y=YPos.NEXT,
            )
        pdf.ln(4)

    pdf.set_font("Helvetica", "B", 13)
    pdf.cell(0, 10, "Inventory Optimization & Risk Recommendations", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Helvetica", "", 9)
    for item in inv["items"]:
        pdf.cell(
            0,
            7,
            f"{item['product_id']} ({item['product_name']}): Stock={item['current_inventory']:,}, ROP={item['reorder_point']:,.0f}, EOQ={item['eoq']:,.0f}, Days={item['days_of_inventory']}, Risk={item['stockout_risk']} -> {item['action']}",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

    if inv["alerts"]:
        pdf.ln(4)
        pdf.set_font("Helvetica", "B", 13)
        pdf.cell(0, 10, "Active Stockout & Overstock Warnings", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        for al in inv["alerts"]:
            pdf.set_x(pdf.l_margin)
            pdf.multi_cell(pdf.epw, 6, f"[{al['severity']}] {al['message']}")

    buf = BytesIO()
    pdf_bytes = pdf.output()
    buf.write(pdf_bytes)
    return buf.getvalue()
