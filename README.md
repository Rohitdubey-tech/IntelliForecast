# IntelliForecast – Intelligent Demand Forecasting & Inventory Optimization System

Production-grade end-to-end Machine Learning platform for retail demand forecasting, inventory optimization, what-if scenario simulation, and explainable AI.

## 1. System Architecture

```text
├── backend/                  # Modular FastAPI REST API + SQLAlchemy ORM
│   ├── app/
│   │   ├── api/routes.py     # All REST endpoints (/api/*)
│   │   ├── core/             # Settings & JWT security
│   │   ├── database/         # PostgreSQL / SQLite session management
│   │   ├── inventory/        # EOQ, Safety Stock, ROP & What-If Simulator
│   │   ├── models/           # SQLAlchemy ORM tables
│   │   ├── schemas/          # Pydantic validation schemas
│   │   ├── services/         # Dashboard KPIs & PDF/CSV report generation
│   │   └── main.py           # FastAPI app entrypoint & lifespan seeding
│   └── requirements.txt
├── ml/                       # Reproducible ML & XAI pipelines
│   ├── preprocessing/        # Rossmann dataset adapter, validator, cleaner
│   ├── feature_engineering/  # Leak-free lags (1,7,14,30), rolling stats, calendar
│   ├── training/             # Chronological split, walk-forward CV, MLflow, Joblib
│   ├── evaluation/           # MAE, RMSE, MAPE, WAPE, R2 & Automated EDA
│   ├── forecasting/          # Recursive multi-step forecasting + 95% CI
│   └── explainability/       # SHAP global & product-level explanations
├── frontend/                 # React + Vite + Tailwind CSS + Recharts SaaS UI
│   ├── src/pages/            # 10 interactive SaaS pages
│   ├── src/layouts/          # Sidebar + Notification Center layout
│   └── src/services/         # Axios API client
├── tests/                    # Pytest ML & FastAPI integration tests
├── data/                     # Standardized sample_retail_sales.csv & trained models
├── Dockerfile                # Backend container
├── frontend/Dockerfile       # Frontend Nginx container
└── docker-compose.yml        # PostgreSQL + FastAPI + Nginx stack
```

## 2. Dataset Source

- **Public Dataset**: **Rossmann Store Sales** (`https://files.fast.ai/part2/lesson14/rossmann.tgz`).
- **Ingestion Adapter**: `ml/preprocessing/dataset_adapter.py` adapts raw Rossmann `train.csv` and `store.csv` into IntelliForecast's standardized schema (`date, product_id, product_name, category, store_id, units_sold, unit_price, inventory_level, promotional_flag`) while preserving actual historical sales, customer transactions, basket unit prices, promotions, and holidays.
- **Bundled Sample**: `data/sample_retail_sales.csv` (11,121 rows across 2013-01-01 to 2015-07-31).

## 3. Model Comparison Results (Chronological Out-of-Sample Test Set)

| Model | MAE | RMSE | MAPE | WAPE | R² | WF-RMSE |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **LightGBM Regressor (Selected)** | **72.62** | **119.78** | **7.83%** | **7.30%** | **0.9835** | **146.91** |
| XGBoost Regressor | 75.75 | 124.65 | 8.14% | 7.61% | 0.9822 | 146.60 |
| Random Forest Regressor | 81.34 | 142.29 | 8.16% | 8.17% | 0.9768 | 160.85 |
| Linear Regression | 129.55 | 210.53 | 13.35% | 13.02% | 0.9491 | 187.54 |
| Seasonal Naive (Lag-7 Baseline) | 176.94 | 278.26 | 20.25% | 17.78% | 0.9112 | 278.26 |
| ARIMA (2,1,2) | 225.07 | 313.46 | 18.19% | 22.62% | 0.8873 | 313.46 |

LightGBM Regressor achieved a **57.0% RMSE reduction** over the Seasonal Naive baseline on strictly chronological test data (train: up to `2014-10-30`, validation: up to `2015-03-16`, test: up to `2015-07-31`).

## 4. Local Development Setup

### Backend
```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
uvicorn backend.app.main:app --reload --port 8000
```
- Swagger API Docs: `http://localhost:8000/docs`
- Demo Login: `demo@intelliforecast.ai` / `Demo@1234`

### Frontend
```bash
cd frontend
npm install
npm run dev
```
- App URL: `http://localhost:5173`

## 5. Testing

### Backend & ML Tests
```bash
.venv/bin/pytest -v
```

### Frontend Component Tests
```bash
cd frontend && npm test
```

## 6. Docker & AWS-Ready Deployment

```bash
docker compose up --build -d
```
- **Frontend (Nginx)**: `http://localhost`
- **Backend API**: `http://localhost:8000`
- **PostgreSQL 16**: `localhost:5432`
- **AWS Deployment**: Push backend and frontend images to **AWS ECR**, deploy on **AWS ECS (Fargate)** behind an **Application Load Balancer**, connect `DATABASE_URL` to **Amazon RDS (PostgreSQL)**, and store model artifacts on **Amazon S3 / EFS**.
