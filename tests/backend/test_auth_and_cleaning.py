"""Tests for authentication, signup/login, and dataset cleaning endpoints."""

from fastapi.testclient import TestClient

from backend.app.main import app


def test_signup_and_login_flow():
    with TestClient(app) as client:
        email = "pytest_analyst@intelliforecast.ai"
        client.post(
            "/api/auth/signup",
            json={"email": email, "full_name": "Pytest Analyst", "password": "Password123"},
        )
        login_res = client.post(
            "/api/auth/login",
            json={"email": email, "password": "Password123"},
        )
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me_res.status_code == 200
        assert me_res.json()["email"] == email


def test_data_clean_endpoint():
    with TestClient(app) as client:
        res = client.post(
            "/api/data/clean",
            json={
                "missing_strategy": "median",
                "remove_duplicates": True,
                "outlier_strategy": "none",
                "fill_missing_dates": False,
            },
        )
        assert res.status_code == 200
        assert "report" in res.json()

