# Troubleshooting Guide

Common setup and runtime tips for IntelliForecast.

## MLflow Tracking URI
MLflow 3.x uses `sqlite:///mlflow.db` by default instead of legacy file store.

## Port Conflicts
Backend defaults to `8000` and Vite frontend defaults to `5173`.
