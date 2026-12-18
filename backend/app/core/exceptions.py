import asyncio
import logging
from typing import Any, Dict, Optional

import httpx
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.config import get_settings

logger = logging.getLogger("floodsense.exceptions")


def _build_brexal_payload(error_message: str, path: str = "/") -> Dict[str, str]:
    settings = get_settings()
    return {
        "level": "ERROR",
        "message": error_message,
        "url": path,
        "environment": settings.APP_ENV,
    }


def report_error_to_brexal(error_message: str, path: str = "/") -> None:
    """Report an error synchronously to the Brexal/Nexvora ingest endpoint."""
    settings = get_settings()
    if not settings.NEXVORA_ENABLED or not settings.NEXVORA_API_KEY:
        return
    try:
        httpx.post(
            settings.NEXVORA_INGEST_URL,
            headers={"X-Nexvora-Key": settings.NEXVORA_API_KEY},
            json=_build_brexal_payload(error_message, path),
            timeout=3.0,
        )
    except Exception as exc:
        logger.debug("Failed to report error to Brexal/Nexvora: %s", exc)


async def report_error_to_brexal_async(error_message: str, path: str = "/") -> None:
    """Report an error asynchronously to the Brexal/Nexvora ingest endpoint."""
    settings = get_settings()
    if not settings.NEXVORA_ENABLED or not settings.NEXVORA_API_KEY:
        return
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            await client.post(
                settings.NEXVORA_INGEST_URL,
                headers={"X-Nexvora-Key": settings.NEXVORA_API_KEY},
                json=_build_brexal_payload(error_message, path),
            )
    except Exception as exc:
        logger.debug("Failed to report error to Brexal/Nexvora: %s", exc)


class FloodSenseException(Exception):
    """Base application exception for FloodSense."""

    def __init__(
        self,
        message: str = "An unexpected application error occurred.",
        status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR,
        error_code: str = "INTERNAL_ERROR",
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.details = details or {}
        super().__init__(self.message)


class ExternalServiceError(FloodSenseException):
    """Raised when an external API (e.g. Open-Meteo, Twilio) fails."""

    def __init__(
        self,
        service_name: str,
        message: str = "External service request failed.",
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=f"{service_name}: {message}",
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="EXTERNAL_SERVICE_ERROR",
            details=details,
        )


class ModelInferenceError(FloodSenseException):
    """Raised when PyTorch GRU inference fails or model is unavailable."""

    def __init__(
        self,
        message: str = "Flood prediction model inference failed.",
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=message,
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            error_code="MODEL_INFERENCE_ERROR",
            details=details,
        )


class ResourceNotFoundError(FloodSenseException):
    """Raised when a requested resource (e.g. district, alert) is not found."""

    def __init__(
        self,
        message: str = "Requested resource was not found.",
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(
            message=message,
            status_code=status.HTTP_404_NOT_FOUND,
            error_code="NOT_FOUND",
            details=details,
        )


def _error_payload(
    error_code: str,
    message: str,
    path: str,
    details: Optional[Any] = None,
) -> Dict[str, Any]:
    return {
        "success": False,
        "error": {
            "code": error_code,
            "message": message,
            "details": details,
        },
        "path": path,
    }


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers on the FastAPI application."""

    @app.exception_handler(FloodSenseException)
    async def floodsense_exception_handler(
        request: Request, exc: FloodSenseException
    ) -> JSONResponse:
        logger.warning("FloodSenseException [%s]: %s", exc.error_code, exc.message)
        if exc.status_code >= status.HTTP_500_INTERNAL_SERVER_ERROR:
            asyncio.create_task(
                report_error_to_brexal_async(
                    f"[{exc.error_code}] {exc.message}",
                    str(request.url.path),
                )
            )
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(
                error_code=exc.error_code,
                message=exc.message,
                path=str(request.url.path),
                details=exc.details,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        logger.warning("Validation error on %s: %s", request.url.path, exc.errors())
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content=_error_payload(
                error_code="VALIDATION_ERROR",
                message="Request validation failed.",
                path=str(request.url.path),
                details=exc.errors(),
            ),
        )

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        logger.exception("Unhandled exception on %s", request.url.path, exc_info=exc)
        asyncio.create_task(
            report_error_to_brexal_async(
                f"{type(exc).__name__}: {exc}",
                str(request.url.path),
            )
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload(
                error_code="INTERNAL_SERVER_ERROR",
                message="An unexpected internal server error occurred.",
                path=str(request.url.path),
            ),
        )
