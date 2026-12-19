from __future__ import annotations

import json
import logging
import time
import uuid
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import BASE_DIR, load_settings
from app.gemini_service import (
    GeminiConfigurationError,
    GeminiQuotaOrOverloadError,
    GeminiServiceError,
    GeminiTimeoutError,
    GeminiWellnessService,
    curated_checkin_message,
)
from app.rate_limit import SlidingWindowRateLimiter
from app.safety import detect_effective_language, evaluate_input_safety, guard_model_output
from app.schemas import (
    ChatRequest,
    ChatResponse,
    CheckinInsightRequest,
    CheckinInsightResponse,
    GoalCreate,
    GoalItem,
    GoalUpdate,
    MoodEntry,
    MoodEntryCreate,
    SyncResponse,
)
from app.storage import WellnessStorage, validate_client_id
from app.ui_clean import render_clean_index_html

logging.basicConfig(level=logging.INFO, format="%(message)s")
logger = logging.getLogger("mindsathi")

settings = load_settings()
gemini_service = GeminiWellnessService(settings)
storage = WellnessStorage(settings)
rate_limiter = SlidingWindowRateLimiter(
    max_requests=settings.rate_limit_max_requests,
    window_seconds=settings.rate_limit_window_seconds,
)

STATIC_DIR: Path = BASE_DIR / "static"

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Community-centered mental wellness companion on Google Cloud Run.",
)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


def log_event(event: str, **fields: object) -> None:
    """Structured JSON metadata logging — never logs chat text, journal text, or API keys."""
    payload = {"event": event, "service": settings.app_name, **fields}
    logger.info(json.dumps(payload, default=str))


def _rate_key(request: Request, client_id: str | None = None) -> str:
    if client_id:
        return f"cid:{client_id[:36]}"
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    host = forwarded or (request.client.host if request.client else "local")
    return f"ip:{host}"


def _enforce_rate_limit(request: Request, client_id: str | None = None) -> None:
    allowed, retry_after = rate_limiter.allow(_rate_key(request, client_id))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Please pause a moment and retry in {retry_after}s.",
            headers={"Retry-After": str(retry_after)},
        )


@app.middleware("http")
async def request_telemetry_middleware(request: Request, call_next):
    req_id = uuid.uuid4().hex[:12]
    start = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
    response.headers["X-Request-Id"] = req_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request.url.path == "/" or request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    if request.url.path.startswith("/api") or request.url.path == "/health":
        log_event(
            "http_request",
            request_id=req_id,
            method=request.method,
            path=request.url.path,
            status_code=response.status_code,
            latency_ms=elapsed_ms,
        )
    return response


@app.get("/", response_class=HTMLResponse)
async def home() -> HTMLResponse:
    raw_html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
    return HTMLResponse(content=render_clean_index_html(raw_html))


@app.get("/health")
async def health() -> dict[str, object]:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "gemini_configured": settings.gemini_configured,
        "gemini_mode": settings.gemini_mode,
        "gemini_model": settings.gemini_model,
        "firestore_enabled": settings.firestore_enabled,
        "firestore_backend": storage.backend_mode,
    }


@app.post("/api/chat", response_model=ChatResponse)
async def chat(
    req: ChatRequest,
    request: Request,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> ChatResponse:
    _enforce_rate_limit(request, x_mindsathi_client_id)

    precheck = evaluate_input_safety(req.message, req.language)
    if precheck.blocked and precheck.reply:
        log_event(
            "safety_boundary_triggered",
            kind=precheck.kind,
            language=precheck.language_used,
        )
        return ChatResponse(
            reply=precheck.reply,
            safety_triggered=True,
            safety_notice=precheck.notice,
            language_used=precheck.language_used,
            model_used=None,
            suggested_activity="community" if precheck.kind == "crisis" else "breathing",
        )

    if not settings.gemini_configured:
        raise HTTPException(
            status_code=503,
            detail="MindSathi companion is temporarily unavailable. Please try again shortly.",
        )

    try:
        raw_reply, suggested_activity = await gemini_service.generate_companion_reply(
            message=req.message,
            effective_language=precheck.language_used,
            mood=req.mood,
            history=req.history,
        )
    except GeminiConfigurationError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiTimeoutError as exc:
        log_event("gemini_timeout", model=settings.gemini_model)
        raise HTTPException(
            status_code=504,
            detail="MindSathi took too long to respond right now. Please try again in a moment.",
        ) from exc
    except GeminiQuotaOrOverloadError as exc:
        log_event("gemini_overloaded", model=settings.gemini_model)
        return JSONResponse(
            status_code=503,
            content={
                "detail": "MindSathi is experiencing high demand right now. Please wait a few seconds and retry."
            },
            headers={"Retry-After": "10"},
        )
    except GeminiServiceError as exc:
        log_event("gemini_error", error_type=type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="MindSathi could not complete that reply right now. Please try again shortly.",
        ) from exc

    safe_reply, post_notice = guard_model_output(raw_reply, precheck.language_used)

    if req.save_consent and x_mindsathi_client_id and settings.firestore_enabled:
        try:
            turns = [{"role": t.role, "content": t.content} for t in req.history[-10:]]
            turns.append({"role": "user", "content": req.message})
            turns.append({"role": "assistant", "content": safe_reply})
            await storage.save_consented_chat(x_mindsathi_client_id, turns, req.mood)
        except Exception as exc:
            log_event("chat_sync_warning", error_type=type(exc).__name__)

    return ChatResponse(
        reply=safe_reply,
        safety_triggered=bool(post_notice),
        safety_notice=post_notice,
        language_used=precheck.language_used,
        model_used=settings.gemini_model,
        suggested_activity=suggested_activity,
    )


@app.post("/api/checkin-insight", response_model=CheckinInsightResponse)
async def checkin_insight(
    req: CheckinInsightRequest,
    request: Request,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> CheckinInsightResponse:
    _enforce_rate_limit(request, x_mindsathi_client_id)
    lang = detect_effective_language(req.note or req.mood, req.language)
    safety = evaluate_input_safety(req.note, req.language) if req.note else None
    if safety and safety.blocked and safety.reply:
        return CheckinInsightResponse(
            encouragement=safety.reply,
            recommended_activity="community",
            source="curated",
        )

    activity_map = {
        "Calm": "journal",
        "Okay": "daily-reflection",
        "Stressed": "breathing",
        "Low": "companion",
        "Overwhelmed": "grounding",
    }
    if settings.gemini_configured:
        text = await gemini_service.generate_checkin_encouragement(req.mood, req.note, lang)
        clean_text, _ = guard_model_output(text, lang)
        return CheckinInsightResponse(
            encouragement=clean_text,
            recommended_activity=activity_map.get(req.mood, "breathing"),
            source="gemini",
        )
    return CheckinInsightResponse(
        encouragement=curated_checkin_message(req.mood, lang),
        recommended_activity=activity_map.get(req.mood, "breathing"),
        source="curated",
    )


@app.get("/api/resources")
async def resources() -> dict[str, object]:
    return {
        "verified_directory": False,
        "message": (
            "MindSathi encourages real human connection alongside quiet reflection. "
            "Because clinical and crisis services vary by area, please connect with trusted people or qualified professionals near you."
        ),
        "emergency_guidance": (
            "If you or someone near you is in immediate danger or considering self-harm, please contact local "
            "emergency services immediately, visit the nearest hospital emergency department, and ask a trusted "
            "person to stay with you."
        ),
        "suggestions": [
            "Reach out to a trusted friend, family member, teacher, or mentor—even a short message helps break isolation.",
            "Consult a qualified psychologist, counselor, psychiatrist, or campus/workplace wellness center for professional support.",
            "If you are in immediate danger, contact your local emergency services or go to the nearest hospital emergency department right away.",
            "Before an appointment, you can jot down key thoughts in your Personal Journal so they are easier to share.",
        ],
    }


def _require_valid_client_id(raw_client_id: str | None) -> str:
    try:
        return validate_client_id(raw_client_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/sync", response_model=SyncResponse)
async def sync_workspace(x_mindsathi_client_id: str | None = Header(default=None)) -> SyncResponse:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    try:
        return await storage.get_sync_bundle(cid)
    except Exception as exc:
        log_event("firestore_sync_error", error_type=type(exc).__name__)
        raise HTTPException(status_code=503, detail="Sync is temporarily unavailable.") from exc


@app.post("/api/moods", response_model=MoodEntry, status_code=201)
async def create_mood(
    payload: MoodEntryCreate,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> MoodEntry:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    if not settings.firestore_enabled:
        raise HTTPException(status_code=503, detail="Sync is not enabled.")
    try:
        return await storage.save_mood(cid, payload)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        log_event("firestore_mood_write_error", error_type=type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not save mood entry.") from exc


@app.delete("/api/moods/{entry_id}")
async def remove_mood(
    entry_id: str,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> dict[str, bool]:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    await storage.delete_mood(cid, entry_id)
    return {"deleted": True}


@app.post("/api/goals", response_model=GoalItem, status_code=201)
async def create_goal(
    payload: GoalCreate,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> GoalItem:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    if not settings.firestore_enabled:
        raise HTTPException(status_code=503, detail="Sync is not enabled.")
    try:
        return await storage.save_goal(cid, payload)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        log_event("firestore_goal_write_error", error_type=type(exc).__name__)
        raise HTTPException(status_code=503, detail="Could not save wellbeing goal.") from exc


@app.patch("/api/goals/{goal_id}", response_model=GoalItem)
async def patch_goal(
    goal_id: str,
    payload: GoalUpdate,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> GoalItem:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    if not settings.firestore_enabled:
        raise HTTPException(status_code=503, detail="Sync is not enabled.")
    try:
        return await storage.update_goal_status(cid, goal_id, payload.completed, payload.consent)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Wellbeing goal not found.") from exc


@app.delete("/api/goals/{goal_id}")
async def remove_goal(
    goal_id: str,
    x_mindsathi_client_id: str | None = Header(default=None),
) -> dict[str, bool]:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    await storage.delete_goal(cid, goal_id)
    return {"deleted": True}


@app.delete("/api/user-data")
async def wipe_user_data(
    x_mindsathi_client_id: str | None = Header(default=None),
) -> dict[str, object]:
    cid = _require_valid_client_id(x_mindsathi_client_id)
    deleted = await storage.delete_all_user_data(cid)
    log_event("user_cloud_data_wiped", deleted_counts=deleted)
    return {"wiped": True, "deleted_counts": deleted}
