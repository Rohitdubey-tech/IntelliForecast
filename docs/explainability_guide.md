# Explainable AI (SHAP) Guide

Model predictions are explained globally and per SKU.

## TreeExplainer & LinearExplainer
Uses exact `TreeExplainer` for LightGBM/XGBoost/RF and `Explainer` for Ridge.

## Feature Attribution Groups
- Historical Momentum: `lag_*` and `rolling_mean_*`
- Promotional Uplift: `promotional_flag`
