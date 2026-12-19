from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEPRECATED_MODELS = {
    "gemini-2.5-flash",
    "gemini-2.5-pro",
    "gemini-2.0-flash",
    "gemini-1.5-flash",
    "gemini-1.5-pro",
}


def has_adc_credentials() -> bool:
    try:
        import google.auth

        creds, _ = google.auth.default(scopes=["https://www.googleapis.com/auth/cloud-platform"])
        return creds is not None
    except Exception:
        return False


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_version: str
    gcp_project: str
    gcp_location: str
    use_enterprise_gemini: bool
    gemini_api_key: str
    gemini_model: str
    gemini_timeout_ms: int
    firestore_backend: str  # "firestore" | "memory" | "disabled"
    rate_limit_max_requests: int
    rate_limit_window_seconds: int

    @property
    def gemini_configured(self) -> bool:
        if self.use_enterprise_gemini:
            return bool(self.gcp_project) and has_adc_credentials()
        return bool(self.gemini_api_key)

    @property
    def gemini_mode(self) -> str:
        if self.use_enterprise_gemini and bool(self.gcp_project) and has_adc_credentials():
            return "gcp_enterprise_iam"
        if self.gemini_api_key:
            return "api_key"
        return "unconfigured"

    @property
    def firestore_enabled(self) -> bool:
        if self.firestore_backend == "memory":
            return True
        if self.firestore_backend == "firestore":
            return bool(self.gcp_project) and has_adc_credentials()
        return False


def load_settings() -> Settings:
    gcp_project = os.getenv("GOOGLE_CLOUD_PROJECT", "geminisprint26del-4638").strip()
    gcp_location = os.getenv("GOOGLE_CLOUD_LOCATION", "global").strip() or "global"

    raw_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if raw_api_key == "replace_with_your_api_key":
        raw_api_key = ""

    adc_ok = has_adc_credentials()
    enterprise_env = os.getenv("GOOGLE_GENAI_USE_ENTERPRISE", "auto").strip().lower()
    if enterprise_env == "auto":
        use_enterprise = bool(gcp_project and adc_ok)
    else:
        use_enterprise = enterprise_env in {"1", "true", "yes", "on"}

    raw_model = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    if raw_model in DEPRECATED_MODELS:
        raw_model = "gemini-4-hydrogen"

    fs_mode = os.getenv("FIRESTORE_BACKEND", "auto").strip().lower()
    if fs_mode == "auto":
        firestore_backend = "firestore" if (gcp_project and adc_ok) else "disabled"
    elif fs_mode in {"firestore", "memory", "disabled"}:
        firestore_backend = fs_mode
    else:
        firestore_backend = "disabled"

    return Settings(
        app_name="MindSathi AI",
        app_version="0.2.0",
        gcp_project=gcp_project,
        gcp_location=gcp_location,
        use_enterprise_gemini=use_enterprise,
        gemini_api_key=raw_api_key,
        gemini_model=raw_model,
        gemini_timeout_ms=int(os.getenv("GEMINI_TIMEOUT_MS", "25000")),
        firestore_backend=firestore_backend,
        rate_limit_max_requests=int(os.getenv("RATE_LIMIT_MAX_REQUESTS", "25")),
        rate_limit_window_seconds=int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "300")),
    )
