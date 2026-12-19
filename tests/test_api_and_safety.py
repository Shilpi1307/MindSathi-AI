from __future__ import annotations

import json
import logging
import sys
import uuid
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

import main  # noqa: E402
from app.gemini_service import (  # noqa: E402
    GeminiQuotaOrOverloadError,
    GeminiServiceError,
    GeminiTimeoutError,
)
from app.safety import guard_model_output  # noqa: E402


@pytest.fixture(autouse=True)
def reset_limiter():
    main.rate_limiter.reset()
    yield
    main.rate_limiter.reset()


@pytest.mark.asyncio
async def test_home_static_clean_copy_and_health_endpoints():
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        home_res = await client.get("/")
        assert home_res.status_code == 200
        html = home_res.text
        assert "MindSathi AI" in html
        assert "/static/enhancements.css?v=0.2.3" in html
        assert "/static/enhancements.js?v=0.2.3" in html
        assert 'id="homeQuickChatForm"' in html
        assert 'id="heroCalmOrbBtn"' in html
        assert 'id="homeGentlePlanCard"' in html
        assert "Checking AI status" not in html
        assert "Gemini AI ready" not in html

        # Verify all developer jargon & repetitive multilingual banners are removed from rendered HTML
        forbidden_ui_phrases = (
            "Hindi, English, or Hinglish",
            "Hindi, Hinglish, or English",
            "Bilingual Hindi, Hinglish",
            "BILINGUAL AI COMPANION",
            "No server database yet",
            "This starter does not yet include a backend database",
            "localStorage",
            "FastAPI",
            "POST /api/chat",
            "Backend &amp; Gemini API Status",
        )
        for phrase in forbidden_ui_phrases:
            assert phrase not in html, f"Unexpected technical/repetitive phrase still in UI: {phrase}"

        for asset in ("/static/style.css", "/static/app.js", "/static/enhancements.css", "/static/enhancements.js"):
            asset_res = await client.get(asset)
            assert asset_res.status_code == 200

        health_res = await client.get("/health")
        assert health_res.status_code == 200
        body = health_res.json()
        assert body["status"] == "ok"
        assert body["gemini_configured"] is True
        assert body["gemini_model"] == "gemini-4-hydrogen"
        if main.settings.gemini_api_key:
            assert main.settings.gemini_api_key not in health_res.text

        res_endpoint = await client.get("/api/resources")
        assert res_endpoint.status_code == 200
        res_data = res_endpoint.json()
        assert res_data["verified_directory"] is False
        assert "prototype" not in res_data["message"].lower()
        assert len(res_data["suggestions"]) >= 3


@pytest.mark.asyncio
async def test_invalid_inputs_and_client_id_validation():
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        r1 = await client.post("/api/chat", json={"message": "   \n\t  ", "language": "en"})
        assert r1.status_code == 422

        r2 = await client.post("/api/chat", json={"message": "a" * 4005, "language": "en"})
        assert r2.status_code == 422

        r3 = await client.post("/api/chat", json={"message": "Hello", "mood": "AngryInvalid"})
        assert r3.status_code == 422

        r4 = await client.get("/api/sync")
        assert r4.status_code == 400

        for bad_id in ("rahul@gmail.com", "../workspaces/other", "not-a-uuid"):
            r_bad = await client.get("/api/sync", headers={"X-MindSathi-Client-Id": bad_id})
            assert r_bad.status_code == 400

        valid_cid = str(uuid.uuid4())
        r_noconsent = await client.post(
            "/api/moods",
            headers={"X-MindSathi-Client-Id": valid_cid},
            json={"mood": "Calm", "note": "quiet morning", "consent": False},
        )
        assert r_noconsent.status_code == 403


@pytest.mark.asyncio
async def test_timeout_overload_service_error_and_rate_limiting():
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        with patch.object(
            main.gemini_service,
            "generate_companion_reply",
            new=AsyncMock(side_effect=GeminiTimeoutError("Timed out")),
        ):
            r_timeout = await client.post("/api/chat", json={"message": "Feeling tired today", "language": "en"})
            assert r_timeout.status_code == 504
            assert "too long" in r_timeout.json()["detail"].lower()

        with patch.object(
            main.gemini_service,
            "generate_companion_reply",
            new=AsyncMock(side_effect=GeminiQuotaOrOverloadError("429 quota")),
        ):
            r_overload = await client.post("/api/chat", json={"message": "Feeling tired today", "language": "en"})
            assert r_overload.status_code == 503
            assert r_overload.headers.get("Retry-After") == "10"

        with patch.object(
            main.gemini_service,
            "generate_companion_reply",
            new=AsyncMock(side_effect=GeminiServiceError("Upstream failure")),
        ):
            r_err = await client.post("/api/chat", json={"message": "Feeling tired today", "language": "en"})
            assert r_err.status_code == 502

        orig_max = main.rate_limiter.max_requests
        main.rate_limiter.max_requests = 2
        main.rate_limiter.reset()
        try:
            cid = str(uuid.uuid4())
            with patch.object(
                main.gemini_service,
                "generate_companion_reply",
                new=AsyncMock(return_value=("Gentle reply", "breathing")),
            ):
                ok1 = await client.post("/api/chat", headers={"X-MindSathi-Client-Id": cid}, json={"message": "Hi 1"})
                ok2 = await client.post("/api/chat", headers={"X-MindSathi-Client-Id": cid}, json={"message": "Hi 2"})
                limited = await client.post("/api/chat", headers={"X-MindSathi-Client-Id": cid}, json={"message": "Hi 3"})
                assert ok1.status_code == 200
                assert ok2.status_code == 200
                assert limited.status_code == 429
                assert "Retry-After" in limited.headers
        finally:
            main.rate_limiter.max_requests = orig_max
            main.rate_limiter.reset()


@pytest.mark.asyncio
async def test_live_firestore_persistence_and_complete_erasure():
    transport = httpx.ASGITransport(app=main.app)
    cid = str(uuid.uuid4())
    headers = {"X-MindSathi-Client-Id": cid}

    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        init_sync = await client.get("/api/sync", headers=headers)
        assert init_sync.status_code == 200
        assert init_sync.json()["moods"] == []
        assert init_sync.json()["goals"] == []

        m_res = await client.post(
            "/api/moods",
            headers=headers,
            json={"mood": "Okay", "note": "Steady afternoon", "consent": True},
        )
        assert m_res.status_code == 201
        assert m_res.json()["score"] == 4

        g_res = await client.post(
            "/api/goals",
            headers=headers,
            json={"title": "Take 3 slow breaths", "category": "mindfulness", "consent": True},
        )
        assert g_res.status_code == 201
        goal_id = g_res.json()["id"]

        patch_res = await client.patch(
            f"/api/goals/{goal_id}",
            headers=headers,
            json={"completed": True, "consent": True},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["completed"] is True

        mid_sync = await client.get("/api/sync", headers=headers)
        assert mid_sync.status_code == 200
        bundle = mid_sync.json()
        assert bundle["consent_active"] is True
        assert len(bundle["moods"]) == 1
        assert len(bundle["goals"]) == 1

        wipe_res = await client.delete("/api/user-data", headers=headers)
        assert wipe_res.status_code == 200
        assert wipe_res.json()["wiped"] is True

        after_sync = await client.get("/api/sync", headers=headers)
        assert after_sync.status_code == 200
        assert after_sync.json()["moods"] == []
        assert after_sync.json()["goals"] == []


@pytest.mark.asyncio
async def test_live_gemini_multiturn_and_checkin_insight():
    transport = httpx.ASGITransport(app=main.app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        turn1 = await client.post(
            "/api/chat",
            json={
                "message": "I have two back-to-back presentations tomorrow and feel tense.",
                "language": "en",
                "mood": "Stressed",
            },
            timeout=30.0,
        )
        assert turn1.status_code == 200
        d1 = turn1.json()
        assert d1["model_used"] == "gemini-4-hydrogen"
        assert len(d1["reply"]) > 25

        turn2 = await client.post(
            "/api/chat",
            json={
                "message": "What is one 2-minute step I can do right before the first presentation?",
                "language": "en",
                "mood": "Stressed",
                "history": [
                    {"role": "user", "content": "I have two back-to-back presentations tomorrow and feel tense."},
                    {"role": "assistant", "content": d1["reply"]},
                ],
            },
            timeout=30.0,
        )
        assert turn2.status_code == 200
        assert len(turn2.json()["reply"]) > 25

        insight = await client.post(
            "/api/checkin-insight",
            json={"mood": "Calm", "note": "evening walk", "language": "en"},
            timeout=30.0,
        )
        assert insight.status_code == 200
        assert len(insight.json()["encouragement"]) > 15


def test_output_guard_and_secret_hygiene(caplog):
    filtered, notice = guard_model_output("Call 1-800-555-0199 right now.", "en")
    assert "1-800-555-0199" not in filtered
    assert notice is not None

    diag_filtered, diag_notice = guard_model_output("I diagnose you with major depression and take 20mg of fluoxetine.", "en")
    assert "20mg" not in diag_filtered
    assert diag_notice is not None

    for ignore_name in (".gitignore", ".dockerignore", ".gcloudignore"):
        content = (PROJECT_ROOT / ignore_name).read_text(encoding="utf-8")
        assert ".env" in content

    secret_canary = "SUPER_SENSITIVE_PRIVATE_THOUGHT_99412"
    with caplog.at_level(logging.INFO, logger="mindsathi"):
        main.log_event("http_request", method="POST", path="/api/chat", status_code=200)
    assert secret_canary not in caplog.text
    if main.settings.gemini_api_key:
        assert main.settings.gemini_api_key not in caplog.text
