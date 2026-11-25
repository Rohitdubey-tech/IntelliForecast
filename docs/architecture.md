# IntelliForecast Architecture Overview

IntelliForecast separates offline/on-demand ML training, real-time REST inference, and interactive SaaS analytics:

1. **Presentation Layer (`frontend/`)**: React 18 SPA with Tailwind CSS, Recharts, Lucide icons, and Axios. Served via Vite in development and Nginx in Docker production.
2. **API Layer (`backend/app/`)**: FastAPI application with Pydantic v2 validation, JWT authentication, SQLAlchemy ORM, and FPDF2 reporting.
3. **ML & XAI Layer (`ml/`)**:
   - `preprocessing/`: Rossmann dataset adapter, schema validator, and missing/outlier/calendar-gap cleaner.
   - `feature_engineering/`: Strictly leak-free lag (`1, 7, 14, 30`) and shifted rolling statistics (`7, 14, 30`).
   - `training/`: Chronological 70/15/15 split, walk-forward CV, hyperparameter tuning, MLflow tracking, and Joblib versioning.
   - `forecasting/`: Recursive multi-step forecasting (7–90 days) with expanding 95% confidence bands.
   - `explainability/`: SHAP `TreeExplainer` and `LinearExplainer` for global & product-level feature attribution.
4. **Persistence Layer**: PostgreSQL 16 (production / Docker Compose) with automatic SQLite fallback for zero-config local development.

