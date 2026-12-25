from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import admin, auth, chat, matches, notifications, predictions, ws
from app.core.config import get_settings
from app.db.session import _get_session_factory
from app.services.match_service import ensure_demo_match
from app.simulator.demo_simulator import demo_simulator

logger = logging.getLogger(__name__)


def create_app(enable_simulator: bool = True) -> FastAPI:
    """Construct and configure the Krikbuzz Live FastAPI application."""
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if enable_simulator:
            session_factory = _get_session_factory()
            db = session_factory()
            try:
                ensure_demo_match(db)
            except Exception:
                logger.warning(
                    "Could not seed 'demo' match on startup (run alembic upgrade head first)."
                )
            finally:
                db.close()

            await demo_simulator.start(session_factory)
        try:
            yield
        finally:
            await demo_simulator.stop()

    app = FastAPI(
        title="Krikbuzz Live API",
        version="1.0.0",
        description="Backend API for Krikbuzz Live with JWT Authentication, RBAC & Live Scoring.",
        lifespan=lifespan,
    )

    allowed_origins = [
        origin.strip()
        for origin in settings.FRONTEND_URL.split(",")
        if origin.strip()
    ]
    if not allowed_origins:
        allowed_origins = ["http://localhost:3000"]

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(auth.router, prefix="/api")
    app.include_router(matches.router, prefix="/api")
    app.include_router(predictions.router, prefix="/api")
    app.include_router(chat.router, prefix="/api")
    app.include_router(notifications.router, prefix="/api")
    app.include_router(admin.router, prefix="/api")
    app.include_router(ws.router)

    return app


app = create_app()
