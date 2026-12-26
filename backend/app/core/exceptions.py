import logging
from typing import Any, Dict, Optional

import brexal
from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger("floodsense.exceptions")


def _capture_with_brexal(exc: Exception, path: str, error_code: Optional[str] = None) -> None:
    try:
        brexal.add_breadcrumb(
            "http",
            f"Exception on {path}",
            {"path": path, **({"error_code": error_code} if error_code else {})},
        )
        brexal.capture_exception(exc)
    except Exception as report_exc:
        logger.debug("Failed to report error via brexal SDK: %s", report_exc)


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
            _capture_with_brexal(exc, str(request.url.path), exc.error_code)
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
        _capture_with_brexal(exc, str(request.url.path))
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content=_error_payload(
                error_code="INTERNAL_SERVER_ERROR",
                message="An unexpected internal server error occurred.",
                path=str(request.url.path),
            ),
        )
