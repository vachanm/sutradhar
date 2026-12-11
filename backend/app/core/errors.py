"""Friendly, machine-readable errors: {"error": {"code": ..., "message": ...}}.

The app maps `code` to a spoken/translated message; never show stack traces.
"""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, **extra: Any) -> None:
        self.status = status
        self.code = code
        self.message = message
        self.extra = extra


def not_found(what: str = "item") -> AppError:
    return AppError(404, "not_found", f"That {what} was not found.")


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, e: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=e.status,
            content={"error": {"code": e.code, "message": e.message, **e.extra}},
        )

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, e: RequestValidationError) -> JSONResponse:
        fields = [".".join(str(p) for p in err["loc"][1:]) for err in e.errors()]
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "invalid_input",
                    "message": "Some details are missing or not right.",
                    "fields": fields,
                }
            },
        )
