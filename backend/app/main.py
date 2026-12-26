from contextlib import asynccontextmanager
import logging

import brexal
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.auth import hash_password
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import setup_logging
from app.db.database import Base, SessionLocal, engine
from app.db.models import User
from app.services.scheduler_service import start_scheduler, stop_scheduler

settings = get_settings()
setup_logging(debug=settings.DEBUG)
logger = logging.getLogger("floodsense.main")

if settings.NEXVORA_ENABLED and settings.NEXVORA_API_KEY:
    brexal.init(
        api_key=settings.NEXVORA_API_KEY,
        endpoint=settings.BREXAL_ENDPOINT,
        environment=settings.APP_ENV,
        release=settings.BREXAL_RELEASE,
    )

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle."""
    logger.info("Starting %s (%s)", settings.APP_NAME, settings.APP_ENV)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        admin_exists = db.query(User).filter(User.role == "admin").first()
        if not admin_exists:
            db.add(
                User(
                    full_name="SDMA Disaster Officer",
                    email=settings.DEFAULT_ADMIN_EMAIL.strip().lower(),
                    password_hash=hash_password(settings.DEFAULT_ADMIN_PASSWORD),
                    role="admin",
                    is_active=True,
                )
            )
            db.commit()
            logger.info("Seeded default admin account (%s)", settings.DEFAULT_ADMIN_EMAIL)
    start_scheduler(settings)
    yield
    stop_scheduler()
    logger.info("Shutting down %s", settings.APP_NAME)

def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description="Machine Learning-based Flood Early Warning System for Maharashtra, India.",
        version="0.1.0",
        debug=settings.DEBUG,
        lifespan=lifespan,
    )

    if settings.NEXVORA_ENABLED and settings.NEXVORA_API_KEY:
        app.add_middleware(brexal.BrexalMiddleware)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization"],
    )

    @app.middleware("http")
    async def add_security_headers(request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    register_exception_handlers(app)

    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    return app

app = create_app()
