<div align="center">

# IntelliForecast
### Intelligent Demand Forecasting & Inventory Optimization Platform

[![CI](https://github.com/Rohitdubey-tech/IntelliForecast/actions/workflows/ci.yml/badge.svg)](https://github.com/Rohitdubey-tech/IntelliForecast/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![LightGBM](https://img.shields.io/badge/ML-LightGBM%20%7C%20XGBoost%20%7C%20SHAP-orange)
![Docker](https://img.shields.io/badge/Docker-Compose%20Ready-2496ED?logo=docker&logoColor=white)

Production-grade end-to-end Machine Learning application for **multi-horizon retail demand forecasting**, **supply chain inventory optimization**, **what-if scenario planning**, and **SHAP explainable AI**.

</div>

---

## Screenshots

### Executive Overview
![Executive Overview](docs/screenshots/overview.png)

### Demand Forecasting (Multi-Horizon & 95% Confidence Intervals)
![Demand Forecasting](docs/screenshots/forecasting.png)

### Inventory Optimization (EOQ, Safety Stock, Reorder Point & Risk Alerts)
![Inventory Optimization](docs/screenshots/inventory.png)

### Model Performance, Walk-Forward CV & SHAP Attribution
![Model Performance](docs/screenshots/model_performance.png)

---

## Key Capabilities

- **Executive Analytics**: Period-over-period revenue, unit demand, inventory turnover, 30-day demand projection, category mix, and top-performing SKUs.
- **Data Ingestion & Quality**: CSV/Excel upload with schema validation, Rossmann dataset adaptation, duplicate removal, IQR/Z-score outlier winsorization, and calendar gap filling.
- **Automated EDA**: Daily/weekly/monthly demand trends, day-of-week and monthly seasonality, promotion uplift, holiday effects, demand volatility (CV), and correlation matrix.
- **Leak-Free Feature Engineering**: Strictly chronological lag features (`1, 7, 14, 30` days), shifted rolling mean/std (`7, 14, 30` days), calendar indicators, and price-change signals.
- **ML Benchmarking & MLOps**: Trains and compares **LightGBM**, **XGBoost**, **Random Forest**, **Linear Regression**, **ARIMA (2,1,2)**, and a **Seasonal Naive (Lag-7)** baseline using chronological splits, walk-forward CV, MLflow experiment tracking, and Joblib model versioning.
- **Inventory Optimization & What-If Simulation**: Computes Safety Stock, Reorder Point (ROP), Economic Order Quantity (EOQ), days of cover, stockout/overstock risk, and simulates demand/price/promo/lead-time shocks.
- **Explainable AI & Reporting**: Global and product-level SHAP attribution plus one-click Executive PDF and Inventory CSV exports.

---

## Model Comparison Results (Chronological Out-of-Sample Test Set)

Evaluated strictly chronologically on **Rossmann Store Sales** (`data/sample_retail_sales.csv`, 11,121 rows spanning `2013-01-01` to `2015-07-31`; Train: `7,534` rows to `2014-10-30`, Val: `1,582` rows to `2015-03-16`, Test: `1,644` rows to `2015-07-31`):

| Model | MAE | RMSE | MAPE | WAPE | R² | WF-RMSE |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LightGBM Regressor (Selected)** | **72.62** | **119.78** | **7.83%** | **7.30%** | **0.9835** | **146.91** |
| XGBoost Regressor | 75.75 | 124.65 | 8.14% | 7.61% | 0.9822 | 146.60 |
| Random Forest Regressor | 81.34 | 142.29 | 8.16% | 8.17% | 0.9768 | 160.85 |
| Linear Regression | 129.55 | 210.53 | 13.35% | 13.02% | 0.9491 | 187.54 |
| Seasonal Naive (Lag-7 Baseline) | 176.94 | 278.26 | 20.25% | 17.78% | 0.9112 | 278.26 |
| ARIMA (2,1,2) | 225.07 | 313.46 | 18.19% | 22.62% | 0.8873 | 313.46 |

LightGBM Regressor achieved a **57.0% RMSE reduction** over the Seasonal Naive baseline.

---

## System Architecture

```text
├── backend/                  # Modular FastAPI REST API + SQLAlchemy ORM
│   ├── app/
│   │   ├── api/routes.py     # REST endpoints (/api/*)
│   │   ├── core/             # Pydantic Settings & JWT security
│   │   ├── database/         # PostgreSQL / SQLite session management
│   │   ├── inventory/        # EOQ, Safety Stock, ROP & What-If Simulator
│   │   ├── models/           # SQLAlchemy ORM tables
│   │   ├── schemas/          # Pydantic validation schemas
│   │   ├── services/         # Dashboard KPIs, Analytics & PDF/CSV reports
│   │   └── main.py           # FastAPI entrypoint & lifespan seeding
│   └── requirements.txt
├── ml/                       # Reproducible ML & XAI pipelines
│   ├── preprocessing/        # Rossmann adapter, schema validator, cleaner
│   ├── feature_engineering/  # Leak-free lags (1,7,14,30) & rolling stats
│   ├── training/             # Chronological split, walk-forward CV, MLflow, Joblib
│   ├── evaluation/           # MAE, RMSE, MAPE, WAPE, R² & Automated EDA
│   ├── forecasting/          # Recursive multi-step forecasting + 95% CI
│   └── explainability/       # SHAP global & product-level explanations
├── frontend/                 # React 18 + Vite + Tailwind CSS + Recharts SaaS UI
├── tests/                    # Pytest ML & FastAPI integration tests
├── docs/                     # Architecture, ML methodology, API & AWS guides
├── Dockerfile                # Backend container
├── frontend/Dockerfile       # Frontend Nginx container
└── docker-compose.yml        # PostgreSQL 16 + FastAPI + Nginx stack
```

---

## Quick Start

### Option 1: Docker Compose (Recommended)
```bash
docker compose up --build -d
```
- **Web App**: `http://localhost`
- **API & Swagger Docs**: `http://localhost:8000/docs`
- **Demo Account**: `demo@intelliforecast.ai` / `Demo@1234`

### Option 2: Local Development

**Backend**
```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
uvicorn backend.app.main:app --reload --port 8000
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and click **1-Click Demo Login**.

---

## Testing

```bash
# Backend & ML suite (16 tests)
.venv/bin/pytest -v

# Frontend component & helper tests
cd frontend && npm test
```

---

## Documentation
- [System Architecture](docs/architecture.md)
- [ML Methodology](docs/ml_methodology.md)
- [REST API Reference](docs/api_reference.md)
- [AWS Production Deployment Guide](docs/aws_deployment.md)
- [Inventory Optimization Formulas](docs/inventory_formulas.md)
