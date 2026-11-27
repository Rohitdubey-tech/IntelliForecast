# REST API Reference

Interactive OpenAPI / Swagger documentation is served at `/docs`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Register a new analyst account |
| `POST` | `/api/auth/login` | Authenticate and receive JWT bearer token |
| `GET` | `/api/auth/me` | Retrieve current authenticated user |
| `GET` | `/api/dashboard/summary` | Executive KPIs, revenue trend, and inventory health |
| `POST` | `/api/data/upload` | Upload CSV/Excel dataset with schema validation |
| `GET` | `/api/data/summary` | Dataset quality, missingness, duplicates, and outliers |
| `GET` | `/api/data/preview` | Paginated dataset preview |
| `POST` | `/api/data/clean` | Run configurable data cleaning pipeline |
| `GET` | `/api/eda` | Automated EDA (trends, seasonality, promo/holiday impact, correlation) |
| `POST` | `/api/models/train` | Train & compare 5 models + baseline with MLflow logging |
| `GET` | `/api/models/performance` | Retrieve latest model leaderboard & selection rationale |
| `POST` | `/api/forecast` | Generate 7–90 day demand forecast with 95% CI |
| `POST` | `/api/inventory/optimize` | Compute EOQ, safety stock, ROP, and risk alerts |
| `POST` | `/api/scenarios/simulate` | Run What-If demand/price/promo/lead-time simulation |
| `GET` | `/api/explainability/{product_id}` | Global & product-level SHAP feature explanations |
| `GET` | `/api/reports/export` | Export Executive PDF or Inventory CSV report |

