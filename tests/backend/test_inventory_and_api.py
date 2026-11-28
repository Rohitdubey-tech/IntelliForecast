"""Unit & integration tests for inventory optimization, scenario simulation, and FastAPI endpoints."""

import math
import pandas as pd
from fastapi.testclient import TestClient

from backend.app.inventory.optimizer import optimize_inventory, simulate_what_if_scenario
from backend.app.main import app


def test_inventory_optimization_formulas():
    dates = pd.date_range("2024-01-01", periods=30, freq="D")
    df = pd.DataFrame(
        {
            "date": dates.strftime("%Y-%m-%d"),
            "product_id": "SKU-1",
            "product_name": "Item 1",
            "category": "Cat A",
            "store_id": "STR-001",
            "units_sold": [100] * 30,
            "unit_price": 10.0,
            "inventory_level": 400,
            "promotional_flag": 0,
        }
    )
    res = optimize_inventory(df, lead_time_days=5, ordering_cost=50.0, holding_cost_per_unit=2.0)
    item = res["items"][0]
    assert item["avg_daily_demand"] == 100.0
    assert item["lead_time_demand"] == 500.0
    expected_eoq = math.sqrt((2 * 100 * 365 * 50) / 2.0)
    assert abs(item["eoq"] - round(expected_eoq, 1)) < 1.0
    assert item["stockout_risk"] == "HIGH"


def test_scenario_simulation_increases_demand():
    df = pd.read_csv("data/sample_retail_sales.csv")
    sim = simulate_what_if_scenario(df, demand_change_pct=30, supplier_delay_days=5)
    assert sim["is_simulation"] is True
    assert sim["simulated"]["avg_daily_demand"] > sim["baseline"]["avg_daily_demand"]
    assert sim["simulated"]["reorder_point"] > sim["baseline"]["reorder_point"]


def test_api_endpoints_end_to_end():
    with TestClient(app) as client:
        assert client.get("/health").status_code == 200

        login = client.post("/api/auth/login", json={"email": "demo@intelliforecast.ai", "password": "Demo@1234"})
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        assert client.get("/api/auth/me", headers=headers).status_code == 200
        assert client.get("/api/dashboard/summary").status_code == 200
        assert client.get("/api/data/summary").status_code == 200
        assert client.get("/api/data/preview?limit=10").status_code == 200
        assert client.get("/api/eda").status_code == 200
        assert client.get("/api/models/performance").status_code == 200
        assert client.post("/api/forecast", json={"horizon_days": 7}).status_code == 200
        assert client.post("/api/inventory/optimize", json={}).status_code == 200
        assert client.post("/api/scenarios/simulate", json={"demand_change_pct": 10}).status_code == 200
        assert client.get("/api/explainability/ALL").status_code == 200

        pdf_resp = client.get("/api/reports/export?format=pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"

        csv_resp = client.get("/api/reports/export?format=csv")
        assert csv_resp.status_code == 200



def test_stockout_probability_reflects_cover():
    dates = pd.date_range("2024-01-01", periods=60, freq="D")
    base = {
        "date": dates.strftime("%Y-%m-%d"),
        "product_name": "Item",
        "category": "Cat",
        "store_id": "STR-001",
        "units_sold": [100 + (i % 7) * 10 for i in range(60)],
        "unit_price": 5.0,
        "promotional_flag": 0,
    }
    lean = pd.DataFrame({**base, "product_id": "SKU-LEAN", "inventory_level": 300})
    deep = pd.DataFrame({**base, "product_id": "SKU-DEEP", "inventory_level": 5000})
    items = {i["product_id"]: i for i in optimize_inventory(pd.concat([lean, deep]), lead_time_days=7)["items"]}
    assert 0.0 <= items["SKU-DEEP"]["stockout_probability_pct"] < 1.0
    assert items["SKU-LEAN"]["stockout_probability_pct"] > 99.0


def test_unchanged_scenario_matches_baseline():
    df = pd.read_csv("data/sample_retail_sales.csv")
    sim = simulate_what_if_scenario(df)
    assert sim["simulated"]["stockout_probability_pct"] == sim["baseline"]["stockout_probability_pct"]
    assert sim["simulated"]["reorder_point"] == sim["baseline"]["reorder_point"]


def test_dashboard_period_comparison_and_eda_window():
    with TestClient(app) as client:
        res = client.get("/api/dashboard/summary?period_days=30")
        assert res.status_code == 200
        period = res.json()["period"]
        assert period["period_days"] == 30
        assert period["current"]["active_days"] <= 30
        assert set(period["change_pct"]) == {"revenue", "units_sold", "inventory_turnover"}
        assert client.get("/api/dashboard/summary?period_days=3").status_code == 422

        eda = client.get("/api/eda?days=30").json()
        span = pd.to_datetime(eda["window"]["end"]) - pd.to_datetime(eda["window"]["start"])
        assert span.days <= 29


def test_model_evaluation_matches_stored_metrics():
    with TestClient(app) as client:
        perf = client.get("/api/models/performance").json()
        if not perf.get("trained"):
            assert client.get("/api/models/evaluation").status_code == 400
            return
        ev = client.get("/api/models/evaluation").json()
        stored = next(m for m in perf["comparison"] if m["model_key"] == perf["best_model_key"])
        assert ev["model_key"] == perf["best_model_key"]
        assert abs(ev["metrics"]["rmse"] - stored["rmse"]) < 1e-6
        assert sum(b["count"] for b in ev["residual_histogram"]) == ev["test_rows"]
        assert client.get("/api/models/evaluation?model_key=arima").status_code == 400
