# Machine Learning Methodology

## Leak-Free Time-Series Engineering
- All lag features (`lag_1`, `lag_7`, `lag_14`, `lag_30`) and rolling statistics (`rolling_mean_*`, `rolling_std_*`) are computed per `(store_id, product_id)` using shifted observations (`t - 1` or earlier).
- Calendar features (`day_of_week`, `week_of_year`, `month`, `quarter`, `is_weekend`) and `price_change_pct` use only information available at prediction time.

## Chronological Validation
- **Split**: 70% Train, 15% Validation, 15% Test by sorted unique dates. Random splitting is never used.
- **Walk-Forward Cross-Validation**: Expanding-window chronological folds validate temporal stability (`wf_rmse`, `wf_wape`).
- **Baseline**: Every ML model is benchmarked against a **Seasonal Naive (Lag-7)** baseline and **ARIMA (2,1,2)**.

## Evaluation Metrics
- **MAE** & **RMSE**: Scale-dependent accuracy metrics.
- **MAPE** (computed over non-zero demand days) & **WAPE** (`sum(|y - y_hat|) / sum(|y|) * 100`), ideal for intermittent/zero retail demand.
- **R²**: Explained variance on out-of-sample test data.

