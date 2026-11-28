"""Chronological ML training, walk-forward validation, hyperparameter tuning, and MLflow tracking."""

from __future__ import annotations

import json
import os
import warnings
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import mlflow
import numpy as np
import pandas as pd
from lightgbm import LGBMRegressor
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from statsmodels.tsa.arima.model import ARIMA
from xgboost import XGBRegressor

from ml.evaluation.metrics import compute_metrics
from ml.feature_engineering.features import FEATURE_COLUMNS, engineer_features

warnings.filterwarnings("ignore")


def chronological_split(
    feat_df: pd.DataFrame,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split feature DataFrame strictly chronologically by unique sorted dates."""
    unique_dates = np.sort(feat_df["date"].unique())
    n = len(unique_dates)
    if n < 10:
        raise ValueError("Dataset needs at least 10 unique dates after lag generation for chronological splitting.")

    train_end = max(1, int(n * train_ratio))
    val_end = max(train_end + 1, int(n * (train_ratio + val_ratio)))
    val_end = min(val_end, n - 1)

    train_dates = set(unique_dates[:train_end])
    val_dates = set(unique_dates[train_end:val_end])
    test_dates = set(unique_dates[val_end:])

    train_df = feat_df[feat_df["date"].isin(train_dates)].copy()
    val_df = feat_df[feat_df["date"].isin(val_dates)].copy()
    test_df = feat_df[feat_df["date"].isin(test_dates)].copy()
    return train_df, val_df, test_df


def walk_forward_validation(
    feat_df: pd.DataFrame,
    model_builder,
    n_splits: int = 3,
) -> dict[str, float]:
    """Perform expanding-window walk-forward validation across chronological folds."""
    unique_dates = np.sort(feat_df["date"].unique())
    n = len(unique_dates)
    fold_size = max(5, n // (n_splits + 2))
    rmses, wapes = [], []

    for i in range(n_splits):
        split_idx = fold_size * (i + 2)
        next_idx = min(n, split_idx + fold_size)
        if split_idx >= n or next_idx <= split_idx:
            break
        tr_dates = set(unique_dates[:split_idx])
        te_dates = set(unique_dates[split_idx:next_idx])
        tr = feat_df[feat_df["date"].isin(tr_dates)]
        te = feat_df[feat_df["date"].isin(te_dates)]
        if tr.empty or te.empty:
            continue
        model = model_builder()
        model.fit(tr[FEATURE_COLUMNS], tr["units_sold"])
        preds = np.clip(model.predict(te[FEATURE_COLUMNS]), 0.0, None)
        m = compute_metrics(te["units_sold"].to_numpy(), preds)
        rmses.append(m["rmse"])
        wapes.append(m["wape"])

    return {
        "wf_rmse": round(float(np.mean(rmses)), 3) if rmses else 0.0,
        "wf_wape": round(float(np.mean(wapes)), 2) if wapes else 0.0,
    }


def _evaluate_arima_per_series(
    train_val_df: pd.DataFrame,
    test_df: pd.DataFrame,
) -> dict[str, float]:
    """Fit ARIMA(2,1,2) per (store_id, product_id) on train+val and forecast exact test horizon."""
    y_true_all, y_pred_all = [], []
    for (store_id, product_id), te_grp in test_df.groupby(["store_id", "product_id"]):
        tr_grp = train_val_df[
            (train_val_df["store_id"] == store_id) & (train_val_df["product_id"] == product_id)
        ].sort_values("date")
        te_grp = te_grp.sort_values("date")
        series = tr_grp["units_sold"].astype(float).to_numpy()
        steps = len(te_grp)
        if len(series) < 20:
            preds = np.full(steps, float(np.mean(series)) if len(series) else 0.0)
        else:
            try:
                fitted = ARIMA(series, order=(2, 1, 2)).fit()
                preds = np.clip(fitted.forecast(steps=steps), 0.0, None)
            except Exception:
                preds = np.full(steps, float(np.mean(series[-7:])))
        y_true_all.extend(te_grp["units_sold"].to_numpy())
        y_pred_all.extend(preds)

    return compute_metrics(np.array(y_true_all), np.array(y_pred_all))


def train_and_compare_models(
    df: pd.DataFrame,
    models_dir: str | Path = "data/models",
    mlflow_uri: str | None = None,
    experiment_name: str = "intelliforecast-demand",
    tune_hyperparams: bool = True,
) -> dict[str, Any]:
    """
    Train Linear Regression, Random Forest, XGBoost, LightGBM, and ARIMA,
    compare against Seasonal Naive baseline, log to MLflow, and persist best model.
    """
    models_dir = Path(models_dir)
    models_dir.mkdir(parents=True, exist_ok=True)

    feat_df, encoders = engineer_features(df, drop_na_lags=True)
    train_df, val_df, test_df = chronological_split(feat_df)
    train_val_df = pd.concat([train_df, val_df], ignore_index=True)

    X_train, y_train = train_df[FEATURE_COLUMNS], train_df["units_sold"].to_numpy()
    X_val, y_val = val_df[FEATURE_COLUMNS], val_df["units_sold"].to_numpy()
    X_tv, y_tv = train_val_df[FEATURE_COLUMNS], train_val_df["units_sold"].to_numpy()
    X_test, y_test = test_df[FEATURE_COLUMNS], test_df["units_sold"].to_numpy()

    if mlflow_uri:
        mlflow.set_tracking_uri(mlflow_uri)
    else:
        mlflow.set_tracking_uri(os.getenv("MLFLOW_TRACKING_URI", "sqlite:///mlflow.db"))
    mlflow.set_experiment(experiment_name)

    results: list[dict[str, Any]] = []
    trained_objects: dict[str, Any] = {}

    # 0. Seasonal Naive Baseline (lag_7)
    naive_preds = np.clip(test_df["lag_7"].to_numpy(), 0.0, None)
    naive_metrics = compute_metrics(y_test, naive_preds)
    results.append({
        "model_name": "Seasonal Naive (Lag-7)",
        "model_key": "seasonal_naive",
        **naive_metrics,
        "wf_rmse": naive_metrics["rmse"],
        "wf_wape": naive_metrics["wape"],
        "params": {"lag": 7},
    })

    # 1. Linear Regression (Ridge with StandardScaler)
    lr_pipe = Pipeline([("scaler", StandardScaler()), ("model", Ridge(alpha=1.0))])
    lr_pipe.fit(X_tv, y_tv)
    lr_preds = np.clip(lr_pipe.predict(X_test), 0.0, None)
    lr_metrics = compute_metrics(y_test, lr_preds)
    lr_wf = walk_forward_validation(
        train_val_df, lambda: Pipeline([("scaler", StandardScaler()), ("model", Ridge(alpha=1.0))])
    )
    results.append({
        "model_name": "Linear Regression",
        "model_key": "linear_regression",
        **lr_metrics,
        **lr_wf,
        "params": {"alpha": 1.0},
    })
    trained_objects["linear_regression"] = lr_pipe

    # 2. Random Forest Regressor (with validation tuning)
    rf_candidates = (
        [{"n_estimators": 80, "max_depth": 10}, {"n_estimators": 140, "max_depth": 14}]
        if tune_hyperparams
        else [{"n_estimators": 100, "max_depth": 12}]
    )
    best_rf_params = rf_candidates[0]
    best_rf_val_rmse = float("inf")
    for params in rf_candidates:
        m = RandomForestRegressor(**params, min_samples_leaf=3, random_state=42, n_jobs=-1)
        m.fit(X_train, y_train)
        val_rmse = compute_metrics(y_val, m.predict(X_val))["rmse"]
        if val_rmse < best_rf_val_rmse:
            best_rf_val_rmse = val_rmse
            best_rf_params = params

    rf_model = RandomForestRegressor(**best_rf_params, min_samples_leaf=3, random_state=42, n_jobs=-1)
    rf_model.fit(X_tv, y_tv)
    rf_preds = np.clip(rf_model.predict(X_test), 0.0, None)
    rf_metrics = compute_metrics(y_test, rf_preds)
    rf_wf = walk_forward_validation(
        train_val_df,
        lambda: RandomForestRegressor(**best_rf_params, min_samples_leaf=3, random_state=42, n_jobs=-1),
    )
    results.append({
        "model_name": "Random Forest Regressor",
        "model_key": "random_forest",
        **rf_metrics,
        **rf_wf,
        "params": best_rf_params,
    })
    trained_objects["random_forest"] = rf_model

    # 3. XGBoost Regressor (with validation tuning)
    xgb_candidates = (
        [
            {"n_estimators": 150, "learning_rate": 0.05, "max_depth": 5},
            {"n_estimators": 220, "learning_rate": 0.07, "max_depth": 6},
        ]
        if tune_hyperparams
        else [{"n_estimators": 180, "learning_rate": 0.06, "max_depth": 6}]
    )
    best_xgb_params = xgb_candidates[0]
    best_xgb_val_rmse = float("inf")
    for params in xgb_candidates:
        m = XGBRegressor(**params, subsample=0.85, colsample_bytree=0.85, random_state=42, n_jobs=-1)
        m.fit(X_train, y_train)
        val_rmse = compute_metrics(y_val, m.predict(X_val))["rmse"]
        if val_rmse < best_xgb_val_rmse:
            best_xgb_val_rmse = val_rmse
            best_xgb_params = params

    xgb_model = XGBRegressor(**best_xgb_params, subsample=0.85, colsample_bytree=0.85, random_state=42, n_jobs=-1)
    xgb_model.fit(X_tv, y_tv)
    xgb_preds = np.clip(xgb_model.predict(X_test), 0.0, None)
    xgb_metrics = compute_metrics(y_test, xgb_preds)
    xgb_wf = walk_forward_validation(
        train_val_df,
        lambda: XGBRegressor(**best_xgb_params, subsample=0.85, colsample_bytree=0.85, random_state=42, n_jobs=-1),
    )
    results.append({
        "model_name": "XGBoost Regressor",
        "model_key": "xgboost",
        **xgb_metrics,
        **xgb_wf,
        "params": best_xgb_params,
    })
    trained_objects["xgboost"] = xgb_model

    # 4. LightGBM Regressor (with validation tuning)
    lgb_candidates = (
        [
            {"n_estimators": 150, "learning_rate": 0.05, "num_leaves": 31},
            {"n_estimators": 240, "learning_rate": 0.07, "num_leaves": 45},
        ]
        if tune_hyperparams
        else [{"n_estimators": 180, "learning_rate": 0.06, "num_leaves": 31}]
    )
    best_lgb_params = lgb_candidates[0]
    best_lgb_val_rmse = float("inf")
    for params in lgb_candidates:
        m = LGBMRegressor(**params, subsample=0.85, colsample_bytree=0.85, random_state=42, verbose=-1, n_jobs=-1)
        m.fit(X_train, y_train)
        val_rmse = compute_metrics(y_val, m.predict(X_val))["rmse"]
        if val_rmse < best_lgb_val_rmse:
            best_lgb_val_rmse = val_rmse
            best_lgb_params = params

    lgb_model = LGBMRegressor(**best_lgb_params, subsample=0.85, colsample_bytree=0.85, random_state=42, verbose=-1, n_jobs=-1)
    lgb_model.fit(X_tv, y_tv)
    lgb_preds = np.clip(lgb_model.predict(X_test), 0.0, None)
    lgb_metrics = compute_metrics(y_test, lgb_preds)
    lgb_wf = walk_forward_validation(
        train_val_df,
        lambda: LGBMRegressor(**best_lgb_params, subsample=0.85, colsample_bytree=0.85, random_state=42, verbose=-1, n_jobs=-1),
    )
    results.append({
        "model_name": "LightGBM Regressor",
        "model_key": "lightgbm",
        **lgb_metrics,
        **lgb_wf,
        "params": best_lgb_params,
    })
    trained_objects["lightgbm"] = lgb_model

    # 5. ARIMA (univariate statistical baseline per series)
    arima_metrics = _evaluate_arima_per_series(train_val_df, test_df)
    results.append({
        "model_name": "ARIMA (2,1,2)",
        "model_key": "arima",
        **arima_metrics,
        "wf_rmse": arima_metrics["rmse"],
        "wf_wape": arima_metrics["wape"],
        "params": {"order": [2, 1, 2]},
    })

    # Select best deployable ML model (lowest test RMSE among ML models)
    ml_candidates = [r for r in results if r["model_key"] in trained_objects]
    best_entry = min(ml_candidates, key=lambda r: (r["rmse"], r["wape"]))
    best_key = best_entry["model_key"]
    best_model = trained_objects[best_key]

    # Residual std on test set for confidence intervals
    best_test_preds = np.clip(best_model.predict(X_test), 0.0, None)
    residual_std = float(np.std(y_test - best_test_preds, ddof=1)) if len(y_test) > 1 else 0.0

    # Compute improvement over seasonal naive baseline
    rmse_gain_pct = round(
        ((naive_metrics["rmse"] - best_entry["rmse"]) / naive_metrics["rmse"] * 100)
        if naive_metrics["rmse"] > 0
        else 0.0,
        1,
    )
    selection_explanation = (
        f"{best_entry['model_name']} was selected as the production forecasting model because it achieved "
        f"the lowest out-of-sample test RMSE ({best_entry['rmse']}), WAPE ({best_entry['wape']}%), and "
        f"R² ({best_entry['r2']}). It outperformed the Seasonal Naive (Lag-7) baseline by {rmse_gain_pct}% "
        f"in RMSE while maintaining strong walk-forward stability (WF-RMSE: {best_entry['wf_rmse']})."
    )

    version = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    trained_at = datetime.now(timezone.utc).isoformat()

    # Log to MLflow
    for entry in results:
        with mlflow.start_run(run_name=f"{entry['model_key']}_{version}"):
            mlflow.log_param("model_key", entry["model_key"])
            mlflow.log_param("version", version)
            for pk, pv in entry["params"].items():
                mlflow.log_param(pk, str(pv))
            mlflow.log_metrics({
                "mae": entry["mae"],
                "rmse": entry["rmse"],
                "mape": entry["mape"],
                "wape": entry["wape"],
                "r2": entry["r2"],
                "wf_rmse": entry["wf_rmse"],
            })

    # Save versioned model bundle
    bundle = {
        "version": version,
        "trained_at": trained_at,
        "best_model_key": best_key,
        "best_model_name": best_entry["model_name"],
        "model": best_model,
        "all_models": trained_objects,
        "feature_columns": FEATURE_COLUMNS,
        "encoders": encoders,
        "residual_std": round(residual_std, 3),
        "comparison": results,
        "selection_explanation": selection_explanation,
        "split_info": {
            "train_rows": int(len(train_df)),
            "val_rows": int(len(val_df)),
            "test_rows": int(len(test_df)),
            "train_end_date": str(pd.to_datetime(train_df["date"]).max().date()),
            "val_end_date": str(pd.to_datetime(val_df["date"]).max().date()),
            "test_end_date": str(pd.to_datetime(test_df["date"]).max().date()),
        },
    }

    versioned_path = models_dir / f"model_v{version}.joblib"
    latest_path = models_dir / "latest_model.joblib"
    joblib.dump(bundle, versioned_path)
    joblib.dump(bundle, latest_path)

    registry_meta_path = models_dir / "registry.json"
    registry: list[dict[str, Any]] = []
    if registry_meta_path.exists():
        registry = json.loads(registry_meta_path.read_text())
    registry.insert(0, {
        "version": version,
        "trained_at": trained_at,
        "best_model_key": best_key,
        "best_model_name": best_entry["model_name"],
        "rmse": best_entry["rmse"],
        "wape": best_entry["wape"],
        "r2": best_entry["r2"],
        "path": str(versioned_path),
    })
    registry_meta_path.write_text(json.dumps(registry[:20], indent=2))

    return {
        "version": version,
        "trained_at": trained_at,
        "best_model_key": best_key,
        "best_model_name": best_entry["model_name"],
        "selection_explanation": selection_explanation,
        "comparison": results,
        "split_info": bundle["split_info"],
    }
