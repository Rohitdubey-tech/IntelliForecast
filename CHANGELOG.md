# Changelog

All notable changes to IntelliForecast are documented in this file.

## [1.0.0] - 2026-11-28
### Added
- End-to-end Rossmann retail dataset ingestion adapter.
- Automated EDA module with seasonality, promo, and correlation analytics.
- Leak-free lag and shifted rolling feature engineering pipeline.
- Multi-model training (Linear, RF, XGBoost, LightGBM, ARIMA, Naive).
- Chronological 70/15/15 split and walk-forward cross-validation.
- MLflow experiment tracking and Joblib model version registry.
- Recursive 7-90 day demand forecasting with 95% confidence intervals.
- Inventory optimization engine (EOQ, Safety Stock, ROP, Risk Alerts).
- What-If scenario simulator for demand, price, promo, and lead-time shocks.
- SHAP global and product-level explainable AI endpoints.
- FPDF2 executive PDF and CSV report export endpoints.
- 10-page dark-navy React SaaS dashboard with Recharts visualizations.
- Docker Compose stack with PostgreSQL 16, FastAPI, and Nginx.
- GitHub Actions CI pipeline and 16 pytest + Vitest automated tests.
- Verified end-to-end Rossmann dataset ingestion and schema validation.
