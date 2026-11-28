"""FastAPI application entrypoint for IntelliForecast."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.api.routes import router
from backend.app.core.config import settings
from backend.app.core.security import hash_password
from backend.app.database.db import Base, SessionLocal, engine
from backend.app.models.db_models import User
from backend.app.services.data_service import ensure_active_dataset

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("intelliforecast")


def _seed_demo_user() -> None:
    db = SessionLocal()
    try:
        demo_email = "demo@intelliforecast.ai"
        if not db.query(User).filter(User.email == demo_email).first():
            db.add(
                User(
                    email=demo_email,
                    full_name="Alex Rivera (Supply Chain Lead)",
                    hashed_password=hash_password("Demo@1234"),
                    role="admin",
                )
            )
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing IntelliForecast database and active dataset...")
    Base.metadata.create_all(bind=engine)
    _seed_demo_user()
    ensure_active_dataset()
    yield
    logger.info("Shutting down IntelliForecast API.")


app = FastAPI(
    title="IntelliForecast API",
    description="Intelligent Demand Forecasting & Inventory Optimization System",
    version="1.0.0",
    lifespan=lifespan,
)

origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "healthy", "service": settings.APP_NAME}

