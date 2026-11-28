"""Inventory optimization and What-If scenario simulation engine."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd

SERVICE_LEVEL_Z = {
    0.90: 1.28,
    0.95: 1.645,
    0.98: 2.05,
    0.99: 2.33,
}


def optimize_inventory(
    df: pd.DataFrame,
    lead_time_days: int = 7,
    ordering_cost: float = 50.0,
    holding_cost_per_unit: float = 2.5,
    service_level: float = 0.95,
) -> dict[str, Any]:
    """
    Compute reorder point, safety stock, EOQ, days of inventory remaining,
    stockout risk, overstock risk, and actionable alerts for every SKU.
    """
    work = df.copy()
    work["date"] = pd.to_datetime(work["date"])
    work = work.sort_values(["product_id", "store_id", "date"])

    z_score = SERVICE_LEVEL_Z.get(round(service_level, 2), 1.645)

    # Aggregate by product_id (summing latest inventory across stores, summing daily demand)
    daily_prod = (
        work.groupby(["product_id", "product_name", "category", "date"], as_index=False)
        .agg(
            units_sold=("units_sold", "sum"),
            unit_price=("unit_price", "mean"),
        )
    )
    latest_inv = (
        work.sort_values("date")
        .groupby(["product_id", "store_id"], as_index=False)
        .last()
        .groupby("product_id", as_index=False)["inventory_level"]
        .sum()
    )
    inv_map = dict(zip(latest_inv["product_id"], latest_inv["inventory_level"]))

    items: list[dict[str, Any]] = []
    alerts: list[dict[str, Any]] = []

    for (p_id, p_name, cat), grp in daily_prod.groupby(["product_id", "product_name", "category"]):
        avg_daily = float(grp["units_sold"].mean())
        std_daily = float(grp["units_sold"].std(ddof=1)) if len(grp) > 1 else 0.0
        avg_price = float(grp["unit_price"].mean())
        current_inv = int(inv_map.get(p_id, 0))

        lead_time_demand = avg_daily * lead_time_days
        safety_stock = z_score * std_daily * math.sqrt(max(1, lead_time_days))
        reorder_point = lead_time_demand + safety_stock

        annual_demand = max(avg_daily * 365.0, 1.0)
        h_cost = max(holding_cost_per_unit, 0.01)
        eoq = math.sqrt((2.0 * annual_demand * max(ordering_cost, 1.0)) / h_cost)

        days_remaining = (current_inv / avg_daily) if avg_daily > 0 else 999.0

        # P(lead-time demand > on-hand stock) under a normal approximation of daily demand
        lt_sigma = std_daily * math.sqrt(max(1, lead_time_days))
        if lt_sigma > 0:
            z_cover = (current_inv - lead_time_demand) / lt_sigma
            stockout_prob = 0.5 * math.erfc(z_cover / math.sqrt(2.0))
        else:
            stockout_prob = 1.0 if current_inv < lead_time_demand else 0.0

        # Risk classification
        if current_inv <= reorder_point or days_remaining <= lead_time_days:
            stockout_risk = "HIGH"
        elif days_remaining <= lead_time_days * 1.6:
            stockout_risk = "MEDIUM"
        else:
            stockout_risk = "LOW"

        if days_remaining > 60 or current_inv > reorder_point + 2.0 * eoq:
            overstock_risk = "HIGH"
        elif days_remaining > 40:
            overstock_risk = "MEDIUM"
        else:
            overstock_risk = "LOW"

        if current_inv <= reorder_point:
            rec_reorder = max(eoq, (reorder_point - current_inv) + eoq)
            action = "REORDER NOW"
        elif stockout_risk == "MEDIUM":
            rec_reorder = eoq
            action = "SCHEDULE REORDER"
        elif overstock_risk == "HIGH":
            rec_reorder = 0.0
            action = "REDUCE / PROMOTE"
        else:
            rec_reorder = 0.0
            action = "OPTIMAL"

        inv_value = current_inv * avg_price

        item = {
            "product_id": p_id,
            "product_name": p_name,
            "category": cat,
            "current_inventory": current_inv,
            "inventory_value": round(inv_value, 2),
            "avg_daily_demand": round(avg_daily, 1),
            "demand_std": round(std_daily, 1),
            "lead_time_demand": round(lead_time_demand, 1),
            "safety_stock": round(safety_stock, 1),
            "reorder_point": round(reorder_point, 1),
            "eoq": round(eoq, 1),
            "recommended_reorder_qty": round(rec_reorder, 0),
            "days_of_inventory": round(min(days_remaining, 999.0), 1),
            "stockout_probability_pct": round(stockout_prob * 100.0, 2),
            "stockout_risk": stockout_risk,
            "overstock_risk": overstock_risk,
            "action": action,
        }
        items.append(item)

        if stockout_risk in {"HIGH", "MEDIUM"}:
            alerts.append({
                "id": f"STK-{p_id}",
                "product_id": p_id,
                "product_name": p_name,
                "type": "STOCKOUT_RISK",
                "severity": stockout_risk,
                "message": (
                    f"{p_name} ({p_id}) has {current_inv:,} units ({round(days_remaining, 1)} days cover), "
                    f"below/near reorder point of {round(reorder_point):,} units."
                ),
                "recommended_qty": int(round(rec_reorder)),
            })
        elif overstock_risk == "HIGH":
            alerts.append({
                "id": f"OVR-{p_id}",
                "product_id": p_id,
                "product_name": p_name,
                "type": "OVERSTOCK_RISK",
                "severity": "MEDIUM",
                "message": (
                    f"{p_name} ({p_id}) has {round(days_remaining, 1)} days of inventory "
                    f"(${round(inv_value):,.0f} tied up). Consider promotional markdown."
                ),
                "recommended_qty": 0,
            })

    items.sort(key=lambda x: (0 if x["stockout_risk"] == "HIGH" else 1 if x["stockout_risk"] == "MEDIUM" else 2, x["days_of_inventory"]))

    high_stockout = sum(1 for x in items if x["stockout_risk"] == "HIGH")
    high_overstock = sum(1 for x in items if x["overstock_risk"] == "HIGH")
    total_inv_value = sum(x["inventory_value"] for x in items)

    return {
        "assumptions": {
            "lead_time_days": lead_time_days,
            "ordering_cost": ordering_cost,
            "holding_cost_per_unit": holding_cost_per_unit,
            "service_level": service_level,
        },
        "summary": {
            "total_skus": len(items),
            "total_inventory_value": round(total_inv_value, 2),
            "high_stockout_count": high_stockout,
            "high_overstock_count": high_overstock,
            "optimal_count": sum(1 for x in items if x["action"] == "OPTIMAL"),
        },
        "items": items,
        "alerts": alerts,
    }


def simulate_what_if_scenario(
    df: pd.DataFrame,
    product_id: str | None = None,
    demand_change_pct: float = 0.0,
    price_change_pct: float = 0.0,
    promo_active: bool = False,
    supplier_delay_days: int = 0,
    seasonal_multiplier: float = 1.0,
    horizon_days: int = 30,
    base_lead_time_days: int = 7,
) -> dict[str, Any]:
    """
    Simulate What-If business scenarios and compare against baseline metrics.
    Clearly separates baseline vs simulated values.
    """
    work = df.copy()
    if product_id and product_id != "ALL":
        work = work[work["product_id"] == product_id]
    if work.empty:
        raise ValueError("No data found for selected product.")

    work["date"] = pd.to_datetime(work["date"])
    daily = work.groupby("date", as_index=False).agg(
        units_sold=("units_sold", "sum"),
        unit_price=("unit_price", "mean"),
    )
    current_inv = int(
        work.sort_values("date").groupby(["store_id", "product_id"]).last()["inventory_level"].sum()
    )

    base_avg_daily = float(daily["units_sold"].mean())
    base_std_daily = float(daily["units_sold"].std(ddof=1)) if len(daily) > 1 else 0.0
    base_price = float(daily["unit_price"].mean())

    # Promo uplift derived from historical data if available
    if "promotional_flag" in work.columns and (work["promotional_flag"] == 1).any() and (work["promotional_flag"] == 0).any():
        p1 = float(work.loc[work["promotional_flag"] == 1, "units_sold"].mean())
        p0 = float(work.loc[work["promotional_flag"] == 0, "units_sold"].mean())
        hist_promo_factor = (p1 / p0) if p0 > 0 else 1.15
    else:
        hist_promo_factor = 1.15

    # Baseline calculations
    base_horizon_demand = base_avg_daily * horizon_days
    base_revenue = base_horizon_demand * base_price
    base_safety_stock = 1.645 * base_std_daily * math.sqrt(base_lead_time_days)
    base_rop = base_avg_daily * base_lead_time_days + base_safety_stock
    base_lost_units = max(0.0, base_horizon_demand - current_inv)
    # Same lead-time stock-out model as the simulated scenario, so an unchanged scenario matches baseline.
    base_lt_std = max(base_std_daily * math.sqrt(base_lead_time_days), 1.0)
    base_z_cover = (current_inv - base_avg_daily * base_lead_time_days) / base_lt_std
    base_stockout_prob = round(float(100.0 / (1.0 + math.exp(1.7 * base_z_cover))), 1)

    # Simulated calculations
    sim_price = base_price * (1.0 + price_change_pct / 100.0)
    # Price elasticity approximation (-0.6) + explicit demand shock + seasonal + promo
    elasticity_factor = 1.0 - 0.6 * (price_change_pct / 100.0)
    promo_mult = hist_promo_factor if promo_active else 1.0
    sim_avg_daily = max(
        0.0,
        base_avg_daily * (1.0 + demand_change_pct / 100.0) * elasticity_factor * promo_mult * seasonal_multiplier,
    )
    sim_lead_time = max(1, base_lead_time_days + supplier_delay_days)
    sim_horizon_demand = sim_avg_daily * horizon_days
    sim_sold_units = min(sim_horizon_demand, float(current_inv))
    sim_lost_units = max(0.0, sim_horizon_demand - current_inv)
    sim_revenue = sim_sold_units * sim_price
    sim_potential_revenue_uncapped = sim_horizon_demand * sim_price

    sim_safety_stock = 1.645 * base_std_daily * math.sqrt(sim_lead_time)
    sim_rop = sim_avg_daily * sim_lead_time + sim_safety_stock
    sim_reorder_qty = max(0.0, sim_rop - current_inv + sim_avg_daily * 14)

    # Stockout probability based on normal z-score of inventory vs lead-time demand
    lt_std = max(base_std_daily * math.sqrt(sim_lead_time), 1.0)
    z_cover = (current_inv - sim_avg_daily * sim_lead_time) / lt_std
    # Logistic approximation of 1 - Phi(z)
    sim_stockout_prob = round(float(100.0 / (1.0 + math.exp(1.7 * z_cover))), 1)

    return {
        "is_simulation": True,
        "scenario_params": {
            "product_id": product_id or "ALL",
            "demand_change_pct": demand_change_pct,
            "price_change_pct": price_change_pct,
            "promo_active": promo_active,
            "supplier_delay_days": supplier_delay_days,
            "seasonal_multiplier": seasonal_multiplier,
            "horizon_days": horizon_days,
        },
        "baseline": {
            "avg_daily_demand": round(base_avg_daily, 1),
            "total_demand": round(base_horizon_demand, 1),
            "projected_revenue": round(base_revenue, 2),
            "reorder_point": round(base_rop, 1),
            "safety_stock": round(base_safety_stock, 1),
            "stockout_probability_pct": base_stockout_prob,
            "potential_lost_units": round(base_lost_units, 1),
            "potential_lost_sales": round(base_lost_units * base_price, 2),
        },
        "simulated": {
            "avg_daily_demand": round(sim_avg_daily, 1),
            "total_demand": round(sim_horizon_demand, 1),
            "projected_revenue": round(sim_potential_revenue_uncapped, 2),
            "fulfilled_revenue": round(sim_revenue, 2),
            "reorder_point": round(sim_rop, 1),
            "safety_stock": round(sim_safety_stock, 1),
            "recommended_reorder_qty": round(sim_reorder_qty, 0),
            "stockout_probability_pct": sim_stockout_prob,
            "potential_lost_units": round(sim_lost_units, 1),
            "potential_lost_sales": round(sim_lost_units * sim_price, 2),
            "current_inventory": current_inv,
        },
        "daily_comparison": [
            {
                "day": f"Day {d}",
                "baseline_demand": round(base_avg_daily, 1),
                "simulated_demand": round(sim_avg_daily, 1),
            }
            for d in range(1, min(horizon_days, 30) + 1)
        ],
    }

