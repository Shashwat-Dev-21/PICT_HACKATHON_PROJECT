from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1 import (
    access_requests,
    audit,
    auth,
    clinical,
    dashboard,
    datasets,
    health,
    hospitals,
    models as models_router,
    partitions,
    preprocessing,
    users,
    ws,
)
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.database.base import Base
from app.database.seed import seed_initial_data
from app.database.session import SessionLocal, engine
import app.models  # noqa: F401

configure_logging()
logger = logging.getLogger("mednexus.api")


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    if settings.APP_ENV == "development":
        Base.metadata.create_all(bind=engine)
        with SessionLocal() as db:
            seed_initial_data(db)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        description="MEDNEXUS AI Phase 0 Foundation API",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["*"],
    )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.detail},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _: Request, exc: RequestValidationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={"detail": "Validation failed", "errors": exc.errors()},
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled exception: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={"detail": "An unexpected internal error occurred"},
        )

    prefix = settings.API_V1_PREFIX
    app.include_router(health.router, prefix=prefix)
    app.include_router(auth.router, prefix=prefix)
    app.include_router(users.router, prefix=prefix)
    app.include_router(access_requests.router, prefix=prefix)
    app.include_router(hospitals.router, prefix=prefix)
    app.include_router(datasets.router, prefix=prefix)
    app.include_router(preprocessing.router, prefix=prefix)
    app.include_router(partitions.router, prefix=prefix)
    app.include_router(models_router.router, prefix=prefix)
    app.include_router(clinical.router, prefix=prefix)
    app.include_router(dashboard.router, prefix=prefix)
    app.include_router(audit.router, prefix=prefix)
    app.include_router(ws.router, prefix=prefix)

    return app


app = create_app()
