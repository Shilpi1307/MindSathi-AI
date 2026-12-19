from __future__ import annotations

import asyncio
import re
import uuid
from datetime import datetime, timezone
from typing import Any

import google.auth
import google.auth.transport.requests
import httpx

from .config import Settings
from .schemas import (
    MOOD_SCORES,
    GoalCreate,
    GoalItem,
    HistoryTurn,
    MoodEntry,
    MoodEntryCreate,
    SyncResponse,
)

CLIENT_ID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
    re.IGNORECASE,
)
SAFE_DOC_ID_RE = re.compile(r"^[a-zA-Z0-9_\-]{1,64}$")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def validate_client_id(client_id: str | None) -> str:
    if not client_id:
        raise ValueError("Missing X-MindSathi-Client-Id header.")
    cleaned = client_id.strip().lower()
    if not CLIENT_ID_RE.match(cleaned):
        raise ValueError("X-MindSathi-Client-Id must be a valid random UUIDv4 token.")
    return cleaned


def sanitize_doc_id(doc_id: str | None) -> str:
    if doc_id and SAFE_DOC_ID_RE.match(doc_id.strip()):
        return doc_id.strip()
    return uuid.uuid4().hex[:16]


def _to_fs_value(val: Any) -> dict[str, Any]:
    if val is None:
        return {"nullValue": None}
    if isinstance(val, bool):
        return {"booleanValue": val}
    if isinstance(val, int):
        return {"integerValue": str(val)}
    if isinstance(val, float):
        return {"doubleValue": val}
    if isinstance(val, str):
        return {"stringValue": val}
    if isinstance(val, list):
        return {"arrayValue": {"values": [_to_fs_value(x) for x in val]}}
    if isinstance(val, dict):
        return {"mapValue": {"fields": {k: _to_fs_value(v) for k, v in val.items()}}}
    return {"stringValue": str(val)}


def _from_fs_value(raw: dict[str, Any]) -> Any:
    if "nullValue" in raw:
        return None
    if "booleanValue" in raw:
        return bool(raw["booleanValue"])
    if "integerValue" in raw:
        return int(raw["integerValue"])
    if "doubleValue" in raw:
        return float(raw["doubleValue"])
    if "stringValue" in raw:
        return str(raw["stringValue"])
    if "arrayValue" in raw:
        vals = raw["arrayValue"].get("values", [])
        return [_from_fs_value(v) for v in vals]
    if "mapValue" in raw:
        fields = raw["mapValue"].get("fields", {})
        return {k: _from_fs_value(v) for k, v in fields.items()}
    return None


def encode_fs_doc(data: dict[str, Any]) -> dict[str, Any]:
    return {"fields": {k: _to_fs_value(v) for k, v in data.items()}}


def decode_fs_doc(doc: dict[str, Any]) -> dict[str, Any]:
    fields = doc.get("fields", {})
    return {k: _from_fs_value(v) for k, v in fields.items()}


class WellnessStorage:
    """Consent-gated persistence supporting Firestore Native REST API and in-memory test mode."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._memory: dict[str, dict[str, Any]] = {}
        self._creds: Any = None

    @property
    def backend_mode(self) -> str:
        if not self.settings.firestore_enabled:
            return "disabled"
        return self.settings.firestore_backend

    def _base_url(self) -> str:
        return (
            f"https://firestore.googleapis.com/v1/projects/{self.settings.gcp_project}"
            "/databases/(default)/documents"
        )

    async def _auth_headers(self) -> dict[str, str]:
        def _refresh() -> str:
            if self._creds is None:
                self._creds, _ = google.auth.default(
                    scopes=["https://www.googleapis.com/auth/cloud-platform"]
                )
            if not self._creds.valid:
                self._creds.refresh(google.auth.transport.requests.Request())
            return str(self._creds.token)

        token = await asyncio.to_thread(_refresh)
        return {
            "Authorization": f"Bearer {token}",
            "x-goog-user-project": self.settings.gcp_project,
            "Content-Type": "application/json",
        }

    def _mem_ws(self, client_id: str) -> dict[str, Any]:
        if client_id not in self._memory:
            self._memory[client_id] = {
                "meta": {"consent_active": False, "updated_at": utc_now_iso()},
                "moods": {},
                "goals": {},
                "chats": {},
            }
        return self._memory[client_id]

    async def _touch_workspace(self, http: httpx.AsyncClient, headers: dict[str, str], client_id: str) -> None:
        url = f"{self._base_url()}/workspaces/{client_id}"
        payload = encode_fs_doc({"consent_active": True, "updated_at": utc_now_iso()})
        resp = await http.patch(url, headers=headers, json=payload, timeout=10.0)
        resp.raise_for_status()

    async def get_sync_bundle(self, client_id: str) -> SyncResponse:
        cid = validate_client_id(client_id)
        if self.backend_mode == "disabled":
            return SyncResponse(consent_active=False, firestore_connected=False)

        if self.backend_mode == "memory":
            ws = self._memory.get(cid)
            if not ws:
                return SyncResponse(consent_active=False, firestore_connected=True)
            moods = sorted(ws["moods"].values(), key=lambda x: x["created_at"], reverse=True)
            goals = sorted(ws["goals"].values(), key=lambda x: x["created_at"], reverse=True)
            chats = ws["chats"].get("latest", [])
            return SyncResponse(
                consent_active=bool(ws["meta"].get("consent_active", False)),
                firestore_connected=True,
                moods=[MoodEntry(**m) for m in moods],
                goals=[GoalItem(**g) for g in goals],
                chat_history=[HistoryTurn(**t) for t in chats],
            )

        headers = await self._auth_headers()
        base = self._base_url()
        async with httpx.AsyncClient() as http:
            ws_resp, moods_resp, goals_resp, chat_resp = await asyncio.gather(
                http.get(f"{base}/workspaces/{cid}", headers=headers, timeout=10.0),
                http.get(f"{base}/workspaces/{cid}/mood_entries?pageSize=100", headers=headers, timeout=10.0),
                http.get(f"{base}/workspaces/{cid}/goals?pageSize=100", headers=headers, timeout=10.0),
                http.get(f"{base}/workspaces/{cid}/chat_sessions/latest", headers=headers, timeout=10.0),
            )

        consent_active = ws_resp.status_code == 200
        moods_list: list[MoodEntry] = []
        if moods_resp.status_code == 200:
            for doc in moods_resp.json().get("documents", []):
                parsed = decode_fs_doc(doc)
                if parsed.get("id") and parsed.get("mood"):
                    moods_list.append(MoodEntry(**parsed))
        moods_list.sort(key=lambda m: m.created_at, reverse=True)

        goals_list: list[GoalItem] = []
        if goals_resp.status_code == 200:
            for doc in goals_resp.json().get("documents", []):
                parsed = decode_fs_doc(doc)
                if parsed.get("id") and parsed.get("title"):
                    goals_list.append(GoalItem(**parsed))
        goals_list.sort(key=lambda g: g.created_at, reverse=True)

        chat_turns: list[HistoryTurn] = []
        if chat_resp.status_code == 200:
            parsed_chat = decode_fs_doc(chat_resp.json())
            for item in parsed_chat.get("messages", []):
                if isinstance(item, dict) and item.get("role") in {"user", "assistant"} and item.get("content"):
                    chat_turns.append(HistoryTurn(role=item["role"], content=item["content"]))

        return SyncResponse(
            consent_active=consent_active,
            firestore_connected=True,
            moods=moods_list,
            goals=goals_list,
            chat_history=chat_turns,
        )

    async def save_mood(self, client_id: str, payload: MoodEntryCreate) -> MoodEntry:
        if not payload.consent:
            raise PermissionError("Explicit user consent (consent=true) is required to store mood data.")
        cid = validate_client_id(client_id)
        entry_id = sanitize_doc_id(payload.id)
        entry = MoodEntry(
            id=entry_id,
            mood=payload.mood,
            score=MOOD_SCORES[payload.mood],
            note=payload.note,
            created_at=payload.created_at or utc_now_iso(),
        )

        if self.backend_mode == "memory":
            ws = self._mem_ws(cid)
            ws["meta"]["consent_active"] = True
            ws["moods"][entry.id] = entry.model_dump()
            return entry

        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            async with httpx.AsyncClient() as http:
                await self._touch_workspace(http, headers, cid)
                url = f"{self._base_url()}/workspaces/{cid}/mood_entries/{entry.id}"
                resp = await http.patch(url, headers=headers, json=encode_fs_doc(entry.model_dump()), timeout=10.0)
                resp.raise_for_status()
            return entry

        raise RuntimeError("Cloud persistence is not enabled on this server.")

    async def delete_mood(self, client_id: str, entry_id: str) -> bool:
        cid = validate_client_id(client_id)
        eid = sanitize_doc_id(entry_id)
        if self.backend_mode == "memory":
            ws = self._memory.get(cid)
            if ws:
                ws["moods"].pop(eid, None)
            return True
        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            async with httpx.AsyncClient() as http:
                resp = await http.delete(
                    f"{self._base_url()}/workspaces/{cid}/mood_entries/{eid}",
                    headers=headers,
                    timeout=10.0,
                )
                if resp.status_code not in {200, 404}:
                    resp.raise_for_status()
            return True
        return False

    async def save_goal(self, client_id: str, payload: GoalCreate) -> GoalItem:
        if not payload.consent:
            raise PermissionError("Explicit user consent (consent=true) is required to store wellbeing goals.")
        cid = validate_client_id(client_id)
        goal_id = sanitize_doc_id(payload.id)
        now = utc_now_iso()
        item = GoalItem(
            id=goal_id,
            title=payload.title,
            category=payload.category,
            completed=payload.completed,
            created_at=payload.created_at or now,
            completed_at=now if payload.completed else None,
        )

        if self.backend_mode == "memory":
            ws = self._mem_ws(cid)
            ws["meta"]["consent_active"] = True
            ws["goals"][item.id] = item.model_dump()
            return item

        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            async with httpx.AsyncClient() as http:
                await self._touch_workspace(http, headers, cid)
                url = f"{self._base_url()}/workspaces/{cid}/goals/{item.id}"
                resp = await http.patch(url, headers=headers, json=encode_fs_doc(item.model_dump()), timeout=10.0)
                resp.raise_for_status()
            return item

        raise RuntimeError("Cloud persistence is not enabled on this server.")

    async def update_goal_status(self, client_id: str, goal_id: str, completed: bool, consent: bool) -> GoalItem:
        if not consent:
            raise PermissionError("Explicit user consent (consent=true) is required to update wellbeing goals.")
        cid = validate_client_id(client_id)
        gid = sanitize_doc_id(goal_id)
        completed_at = utc_now_iso() if completed else None

        if self.backend_mode == "memory":
            ws = self._mem_ws(cid)
            existing = ws["goals"].get(gid)
            if not existing:
                raise KeyError("Goal not found.")
            existing["completed"] = completed
            existing["completed_at"] = completed_at
            return GoalItem(**existing)

        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            url = f"{self._base_url()}/workspaces/{cid}/goals/{gid}"
            async with httpx.AsyncClient() as http:
                get_resp = await http.get(url, headers=headers, timeout=10.0)
                if get_resp.status_code == 404:
                    raise KeyError("Goal not found.")
                get_resp.raise_for_status()
                existing = decode_fs_doc(get_resp.json())
                existing["completed"] = completed
                existing["completed_at"] = completed_at
                patch_resp = await http.patch(url, headers=headers, json=encode_fs_doc(existing), timeout=10.0)
                patch_resp.raise_for_status()
                return GoalItem(**existing)

        raise RuntimeError("Cloud persistence is not enabled on this server.")

    async def delete_goal(self, client_id: str, goal_id: str) -> bool:
        cid = validate_client_id(client_id)
        gid = sanitize_doc_id(goal_id)
        if self.backend_mode == "memory":
            ws = self._memory.get(cid)
            if ws:
                ws["goals"].pop(gid, None)
            return True
        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            async with httpx.AsyncClient() as http:
                resp = await http.delete(
                    f"{self._base_url()}/workspaces/{cid}/goals/{gid}",
                    headers=headers,
                    timeout=10.0,
                )
                if resp.status_code not in {200, 404}:
                    resp.raise_for_status()
            return True
        return False

    async def save_consented_chat(
        self,
        client_id: str,
        turns: list[dict[str, str]],
        mood_context: str | None,
    ) -> None:
        cid = validate_client_id(client_id)
        bounded = turns[-16:]
        if self.backend_mode == "memory":
            ws = self._mem_ws(cid)
            ws["meta"]["consent_active"] = True
            ws["chats"]["latest"] = bounded
            return
        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            doc_data = {
                "messages": bounded,
                "mood_context": mood_context,
                "updated_at": utc_now_iso(),
            }
            async with httpx.AsyncClient() as http:
                await self._touch_workspace(http, headers, cid)
                url = f"{self._base_url()}/workspaces/{cid}/chat_sessions/latest"
                resp = await http.patch(url, headers=headers, json=encode_fs_doc(doc_data), timeout=10.0)
                resp.raise_for_status()

    async def delete_all_user_data(self, client_id: str) -> dict[str, int]:
        cid = validate_client_id(client_id)
        deleted_counts = {"moods": 0, "goals": 0, "chat_sessions": 0}
        if self.backend_mode == "memory":
            ws = self._memory.pop(cid, None)
            if ws:
                deleted_counts["moods"] = len(ws["moods"])
                deleted_counts["goals"] = len(ws["goals"])
                deleted_counts["chat_sessions"] = len(ws["chats"])
            return deleted_counts

        if self.backend_mode == "firestore":
            headers = await self._auth_headers()
            base = self._base_url()
            async with httpx.AsyncClient() as http:
                for subcol, key in (
                    ("mood_entries", "moods"),
                    ("goals", "goals"),
                    ("chat_sessions", "chat_sessions"),
                ):
                    list_resp = await http.get(
                        f"{base}/workspaces/{cid}/{subcol}?pageSize=200",
                        headers=headers,
                        timeout=10.0,
                    )
                    if list_resp.status_code == 200:
                        docs = list_resp.json().get("documents", [])
                        for doc in docs:
                            doc_name = doc.get("name", "")
                            if doc_name:
                                await http.delete(
                                    f"https://firestore.googleapis.com/v1/{doc_name}",
                                    headers=headers,
                                    timeout=10.0,
                                )
                                deleted_counts[key] += 1
                await http.delete(f"{base}/workspaces/{cid}", headers=headers, timeout=10.0)
            return deleted_counts

        return deleted_counts
