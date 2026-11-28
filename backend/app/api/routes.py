"""REST API routes for IntelliForecast."""

from __future__ import annotations

import json
from io import BytesIO
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response, StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from backend.app.database.db import get_db
from backend.app.inventory.optimizer import optimize_inventory, simulate_what_if_scenario
from backend.app.models.db_models import DatasetRecord, ForecastHistory, ModelRun, User
from backend.app.schemas.api_schemas import (
    CleanDataRequest,
    ForecastRequest,
    InventoryOptimizeRequest,
    LoginRequest,
    ScenarioSimulateRequest,
    SignupRequest,
    TrainModelsRequest,
)
from backend.app.services.analytics_service import build_period_comparison, compute_model_evaluation
from backend.app.services.data_service import (
    build_executive_dashboard,
    generate_pdf_report,
    get_filter_options,
    load_active_df,
    save_active_df,
)
from ml.evaluation.eda import run_eda
from ml.explainability.shap_explainer import compute_shap_explanations
from ml.forecasting.forecaster import generate_forecast
from ml.preprocessing.data_processor import (
    DataValidationError,
    clean_dataset,
    compute_dataset_summary,
    load_dataframe_from_bytes,
    validate_schema,
)
from ml.training.trainer import train_and_compare_models

router = APIRouter(prefix="/api")
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if not credentials:
        return None
    email = decode_access_token(credentials.credentials)
    if not email:
        return None
    return db.query(User).filter(User.email == email).first()


# ---------------- Authentication ---------------- #
@router.post("/auth/signup")
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    existing = db.query(User).filter(User.email == payload.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered.")
    user = User(
        email=payload.email,
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="analyst",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")
    token = create_access_token(user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role},
    }


@router.get("/auth/me")
def me(user: User | None = Depends(get_current_user)) -> dict[str, Any]:
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated.")
    return {"id": user.id, "email": user.email, "full_name": user.full_name, "role": user.role}


# ---------------- Executive Dashboard ---------------- #
@router.get("/dashboard/summary")
def dashboard_summary(period_days: int = Query(default=30, ge=7, le=365)) -> dict[str, Any]:
    df = load_active_df()
    data = build_executive_dashboard(df)
    data["filters"] = get_filter_options(df)
    data["period"] = build_period_comparison(df, period_days=period_days, models_dir=settings.MODELS_DIR)
    return data


# ---------------- Data Management ---------------- #
@router.post("/data/upload")
async def upload_dataset(file: UploadFile = File(...), db: Session = Depends(get_db)) -> dict[str, Any]:
    content = await file.read()
    try:
        df = load_dataframe_from_bytes(content, file.filename or "upload.csv")
        errors = validate_schema(df)
        if errors:
            raise DataValidationError(errors)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail={"message": "Schema validation failed", "errors": exc.errors})
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse uploaded file: {exc}")

    save_active_df(df)
    summary = compute_dataset_summary(df)
    record = DatasetRecord(
        filename=file.filename or "uploaded_dataset.csv",
        row_count=summary["row_count"],
        summary_json=json.dumps(summary),
    )
    db.add(record)
    db.commit()
    return {"message": "Dataset uploaded and activated successfully.", "filename": file.filename, "summary": summary}


@router.get("/data/summary")
def data_summary() -> dict[str, Any]:
    df = load_active_df()
    summary = compute_dataset_summary(df)
    summary["filters"] = get_filter_options(df)
    return summary


@router.get("/data/preview")
def data_preview(limit: int = Query(default=50, ge=1, le=500), offset: int = Query(default=0, ge=0)) -> dict[str, Any]:
    df = load_active_df()
    slice_df = df.iloc[offset : offset + limit].fillna("")
    return {
        "total_rows": int(len(df)),
        "offset": offset,
        "limit": limit,
        "columns": list(df.columns),
        "rows": slice_df.to_dict(orient="records"),
    }


@router.get("/data/sample")
def download_sample_dataset() -> StreamingResponse:
    sample_path = Path(settings.SAMPLE_DATA_PATH)
    if not sample_path.exists():
        raise HTTPException(status_code=404, detail="Sample dataset not found.")
    return StreamingResponse(
        open(sample_path, "rb"),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=intelliforecast_sample_retail_sales.csv"},
    )


@router.post("/data/clean")
def clean_active_dataset(payload: CleanDataRequest) -> dict[str, Any]:
    df = load_active_df()
    cleaned, report = clean_dataset(
        df,
        missing_strategy=payload.missing_strategy,
        remove_duplicates=payload.remove_duplicates,
        outlier_strategy=payload.outlier_strategy,
        fill_missing_dates=payload.fill_missing_dates,
    )
    save_active_df(cleaned)
    return {"message": "Dataset cleaned successfully.", "report": report, "summary": compute_dataset_summary(cleaned)}


# ---------------- Exploratory Data Analysis ---------------- #
@router.get("/eda")
def get_eda(days: int | None = Query(default=None, ge=7, le=3650)) -> dict[str, Any]:
    df = load_active_df()
    if days:
        dates = pd.to_datetime(df["date"])
        df = df[dates > dates.max() - pd.Timedelta(days=days)]
    result = run_eda(df)
    dates = pd.to_datetime(df["date"])
    result["window"] = {
        "days": days,
        "start": dates.min().strftime("%Y-%m-%d"),
        "end": dates.max().strftime("%Y-%m-%d"),
    }
    return result


# ---------------- ML Models & Training ---------------- #
@router.post("/models/train")
def train_models(payload: TrainModelsRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    df = load_active_df()
    try:
        result = train_and_compare_models(
            df,
            models_dir=settings.MODELS_DIR,
            mlflow_uri=settings.MLFLOW_TRACKING_URI,
            experiment_name=settings.MLFLOW_EXPERIMENT_NAME,
            tune_hyperparams=payload.tune_hyperparams,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    best = next(m for m in result["comparison"] if m["model_key"] == result["best_model_key"])
    run = ModelRun(
        version=result["version"],
        best_model_key=result["best_model_key"],
        best_model_name=result["best_model_name"],
        rmse=best["rmse"],
        wape=best["wape"],
        r2=best["r2"],
        selection_explanation=result["selection_explanation"],
        comparison_json=json.dumps(result["comparison"]),
    )
    db.add(run)
    db.commit()
    return result


@router.get("/models")
def list_models() -> dict[str, Any]:
    registry_path = Path(settings.MODELS_DIR) / "registry.json"
    versions = json.loads(registry_path.read_text()) if registry_path.exists() else []
    available_algorithms = [
        {"key": "linear_regression", "name": "Linear Regression"},
        {"key": "random_forest", "name": "Random Forest Regressor"},
        {"key": "xgboost", "name": "XGBoost Regressor"},
        {"key": "lightgbm", "name": "LightGBM Regressor"},
        {"key": "arima", "name": "ARIMA (2,1,2)"},
        {"key": "seasonal_naive", "name": "Seasonal Naive (Lag-7)"},
    ]
    return {"versions": versions, "algorithms": available_algorithms}


@router.get("/models/performance")
def get_model_performance() -> dict[str, Any]:
    latest_path = Path(settings.MODELS_DIR) / "latest_model.joblib"
    if not latest_path.exists():
        return {"trained": False, "comparison": [], "selection_explanation": "No models trained yet."}
    bundle = joblib.load(latest_path)
    return {
        "trained": True,
        "version": bundle["version"],
        "trained_at": bundle["trained_at"],
        "best_model_key": bundle["best_model_key"],
        "best_model_name": bundle["best_model_name"],
        "selection_explanation": bundle["selection_explanation"],
        "comparison": bundle["comparison"],
        "split_info": bundle.get("split_info", {}),
    }


@router.get("/models/evaluation")
def get_model_evaluation(model_key: str | None = None) -> dict[str, Any]:
    """Actual vs. predicted and residual analysis for a persisted model on the test split."""
    df = load_active_df()
    active = Path(settings.ACTIVE_DATA_PATH)
    cache_key = active.stat().st_mtime if active.exists() else None
    try:
        return compute_model_evaluation(df, settings.MODELS_DIR, model_key=model_key, cache_key=cache_key)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------- Demand Forecasting ---------------- #
@router.post("/forecast")
def create_forecast(payload: ForecastRequest, db: Session = Depends(get_db)) -> dict[str, Any]:
    df = load_active_df()
    try:
        res = generate_forecast(
            df,
            horizon_days=payload.horizon_days,
            product_id=payload.product_id,
            store_id=payload.store_id,
            category=payload.category,
            models_dir=settings.MODELS_DIR,
            model_key=payload.model_key,
            promo_future=payload.promo_future,
        )
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    hist = ForecastHistory(
        product_id=payload.product_id or "ALL",
        store_id=payload.store_id or "ALL",
        category=payload.category or "ALL",
        horizon_days=payload.horizon_days,
        total_predicted_demand=res["summary"]["total_predicted_demand"],
        model_used=res["model_used"],
        model_version=res["model_version"],
    )
    db.add(hist)
    db.commit()
    return res


@router.get("/forecast/history")
def forecast_history(db: Session = Depends(get_db)) -> dict[str, Any]:
    rows = db.query(ForecastHistory).order_by(ForecastHistory.created_at.desc()).limit(25).all()
    return {
        "history": [
            {
                "id": r.id,
                "product_id": r.product_id,
                "store_id": r.store_id,
                "category": r.category,
                "horizon_days": r.horizon_days,
                "total_predicted_demand": r.total_predicted_demand,
                "model_used": r.model_used,
                "model_version": r.model_version,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]
    }


@router.get("/forecast/export")
def export_forecast_csv(
    product_id: str = "ALL",
    store_id: str = "ALL",
    category: str = "ALL",
    horizon_days: int = 30,
) -> Response:
    df = load_active_df()
    res = generate_forecast(
        df,
        horizon_days=horizon_days,
        product_id=product_id,
        store_id=store_id,
        category=category,
        models_dir=settings.MODELS_DIR,
    )
    csv_bytes = pd.DataFrame(res["daily_forecast"]).to_csv(index=False).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=forecast_{product_id}_{horizon_days}d.csv"},
    )


# ---------------- Inventory Optimization ---------------- #
@router.post("/inventory/optimize")
def run_inventory_optimization(payload: InventoryOptimizeRequest) -> dict[str, Any]:
    df = load_active_df()
    return optimize_inventory(
        df,
        lead_time_days=payload.lead_time_days,
        ordering_cost=payload.ordering_cost,
        holding_cost_per_unit=payload.holding_cost_per_unit,
        service_level=payload.service_level,
    )


@router.get("/inventory/alerts")
def get_inventory_alerts() -> dict[str, Any]:
    df = load_active_df()
    inv = optimize_inventory(df)
    return {"alerts": inv["alerts"], "summary": inv["summary"]}


# ---------------- What-If Scenario Analysis ---------------- #
@router.post("/scenarios/simulate")
def simulate_scenario(payload: ScenarioSimulateRequest) -> dict[str, Any]:
    df = load_active_df()
    try:
        return simulate_what_if_scenario(
            df,
            product_id=payload.product_id,
            demand_change_pct=payload.demand_change_pct,
            price_change_pct=payload.price_change_pct,
            promo_active=payload.promo_active,
            supplier_delay_days=payload.supplier_delay_days,
            seasonal_multiplier=payload.seasonal_multiplier,
            horizon_days=payload.horizon_days,
            base_lead_time_days=payload.base_lead_time_days,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------- Explainable AI (SHAP) ---------------- #
@router.get("/explainability/{product_id}")
def get_explainability(product_id: str) -> dict[str, Any]:
    df = load_active_df()
    try:
        return compute_shap_explanations(df, product_id=product_id, models_dir=settings.MODELS_DIR)
    except (FileNotFoundError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))


# ---------------- Reports & Export ---------------- #
@router.get("/reports/export")
def export_report(format: str = Query(default="pdf", pattern="^(pdf|csv)$")) -> Response:
    df = load_active_df()
    if format == "csv":
        inv = optimize_inventory(df)
        csv_bytes = pd.DataFrame(inv["items"]).to_csv(index=False).encode("utf-8")
        return Response(
            content=csv_bytes,
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=intelliforecast_inventory_report.csv"},
        )

    latest_path = Path(settings.MODELS_DIR) / "latest_model.joblib"
    perf = joblib.load(latest_path) if latest_path.exists() else None
    pdf_bytes = generate_pdf_report(df, model_perf=perf)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=intelliforecast_executive_report.pdf"},
    )

