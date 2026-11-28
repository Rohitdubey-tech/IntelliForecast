"""Pytest session fixtures to ensure a trained model bundle exists on fresh CI runners."""

from pathlib import Path

import pandas as pd
import pytest

from ml.training.trainer import train_and_compare_models


@pytest.fixture(scope="session", autouse=True)
def ensure_trained_model_for_tests():
    """Train a fast baseline model bundle if none exists (e.g., fresh CI environment)."""
    latest_model = Path("data/models/latest_model.joblib")
    if not latest_model.exists():
        df = pd.read_csv("data/sample_retail_sales.csv")
        train_and_compare_models(df, tune_hyperparams=False)

