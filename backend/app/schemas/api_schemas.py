"""Pydantic request and response schemas for IntelliForecast API."""

from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field


class SignupRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class CleanDataRequest(BaseModel):
    missing_strategy: str = Field(default="median", pattern="^(median|forward_fill|zero|drop)$")
    remove_duplicates: bool = True
    outlier_strategy: str = Field(default="iqr_clip", pattern="^(none|iqr_clip|zscore_clip)$")
    fill_missing_dates: bool = True


class TrainModelsRequest(BaseModel):
    tune_hyperparams: bool = True


class ForecastRequest(BaseModel):
    product_id: str | None = "ALL"
    store_id: str | None = "ALL"
    category: str | None = "ALL"
    horizon_days: int = Field(default=30, ge=7, le=90)
    model_key: str | None = None
    promo_future: int = Field(default=0, ge=0, le=1)


class InventoryOptimizeRequest(BaseModel):
    lead_time_days: int = Field(default=7, ge=1, le=90)
    ordering_cost: float = Field(default=50.0, gt=0)
    holding_cost_per_unit: float = Field(default=2.5, gt=0)
    service_level: float = Field(default=0.95, ge=0.90, le=0.99)


class ScenarioSimulateRequest(BaseModel):
    product_id: str | None = "ALL"
    demand_change_pct: float = Field(default=0.0, ge=-50.0, le=100.0)
    price_change_pct: float = Field(default=0.0, ge=-50.0, le=100.0)
    promo_active: bool = False
    supplier_delay_days: int = Field(default=0, ge=0, le=60)
    seasonal_multiplier: float = Field(default=1.0, ge=0.5, le=2.5)
    horizon_days: int = Field(default=30, ge=7, le=90)
    base_lead_time_days: int = Field(default=7, ge=1, le=60)

