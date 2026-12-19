# MindSathi AI — Architectural Decisions & Trade-Offs (`DECISIONS.md`)

This document records the key engineering, security, UX, and Google Cloud infrastructure decisions made during the Gemini Sprint build of **MindSathi AI**.

---

## ADR-01: Gemini-Powered FastAPI Web App Instead of Multi-Agent ADK
- **Context:** We needed to choose between (a) a plain CRUD web app, (b) a FastAPI web app with structured Gemini API features, or (c) an autonomous multi-agent ADK orchestration system.
- **Decision:** Build a single-service **FastAPI + Vanilla JS SPA** powered by the official `google-genai` SDK (`AsyncClient`).
- **Rationale & Trade-Offs:** Mental wellness conversations require predictable latency, strict deterministic crisis/medical safety pre- and post-checks, and zero autonomous side effects. Avoiding multi-agent hops keeps p95 latency low, simplifies Cloud Run cold starts, and ensures every AI response passes through `app/safety.py`.

---

## ADR-02: Selecting `gemini-4-hydrogen` with `ThinkingLevel.LOW`
- **Context:** Legacy `gemini-2.5-*` and `gemini-2.0-*` models are deprecated. Live verification on `geminisprint26del-4638` (`enterprise=True, location="global"`) confirmed **`gemini-4-hydrogen`** is available and responsive, but defaults to `ThinkingLevel.HIGH`, which consumed token budgets on internal reasoning.
- **Decision:** Standardize on `gemini-4-hydrogen` with `ThinkingConfig(thinking_level=types.ThinkingLevel.LOW)`, `max_output_tokens=2048`, `HttpOptions(timeout=25000)` (milliseconds), and a 1-attempt transient `503`/`504` retry.
- **Rationale & Trade-Offs:** `ThinkingLevel.LOW` preserves empathetic nuance across English, Hindi, and Hinglish while cutting response latency to ~1.5–3s and preventing output truncation.

---

## ADR-03: Consent-Based Anonymous `UUIDv4` Workspace Token Instead of Plaintext Gmail ID
- **Context:** We evaluated identifying returning users by asking them to type their Gmail ID without full OAuth login vs. generating a consent-gated anonymous `UUIDv4` token (`X-MindSathi-Client-Id`).
- **Decision:** Reject unverified plaintext email identifiers (`validate_client_id` strictly enforces `UUIDv4` regex and returns `400 Bad Request` on emails or path strings) and use a browser-generated cryptographic `UUIDv4` only after explicit user consent.
- **Rationale & Trade-Offs:**
  1. **Security:** Typing an unverified Gmail address would let anyone read or wipe another person's private emotional check-ins simply by guessing their email.
  2. **Zero PII Storage:** Emotional states and wellness goals are decoupled from real-world identity inside the temporary hackathon GCP project.
  3. **Judge Usability:** Judges can test persistence and one-click deletion (`DELETE /api/user-data`) immediately with zero sign-up wall. Trade-off: cross-device sync across two separate laptops requires full Firebase Auth OAuth in a post-hackathon release.

---

## ADR-04: Pure-Python Async Firestore v1 REST Client Over `grpcio` C-Extension
- **Context:** On the Windows development workstation, Windows Application Control (`Smart App Control / WDAC`) blocked `grpc._cython.cygrpc` inside the user-writable virtual environment (`ImportError: DLL load failed while importing cygrpc`), which prevented importing `google-cloud-firestore`.
- **Decision:** Implement `app/storage.py` directly against the official **Google Cloud Firestore v1 REST API** using `google.auth` ADC bearer tokens and `httpx.AsyncClient`, plus an in-memory backend mode for isolated unit tests.
- **Rationale & Trade-Offs:** Eliminates native C-extension portability issues on locked-down Windows hosts, trims container image size and startup time on Cloud Run, and works identically locally and in `asia-south1`.

---

## ADR-05: Cloud Run Service Identity Under GCPLab IAM Constraints
- **Context:** Following least-privilege best practices, we created dedicated service account `mindsathi-run-sa@geminisprint26del-4638.iam.gserviceaccount.com` and granted secret-level `roles/secretmanager.secretAccessor` on `gemini-api-key`. However, `devstar4638@gcplab.me` does not hold `resourcemanager.projects.setIamPolicy` in the organizer's sandbox, preventing project-level `aiplatform` and `datastore` bindings on new custom service accounts.
- **Decision:** Script `bootstrap_gcp.ps1` to attempt least-privilege bindings on `mindsathi-run-sa` first (succeeding in standard user-owned GCP projects) and fall back cleanly in the GCPLab sandbox to the organizer's pre-authorized runtime service account (`516246039404-compute@developer.gserviceaccount.com`) with ADC IAM (zero exported service-account JSON keys).

---

## ADR-06: Non-Destructive Consumer UI Enhancement Layer (`ui_clean.py` + `enhancements.*`)
- **Context:** Early user testing highlighted that technical indicators (`"Gemini AI ready"`, `"localStorage"`, `"FastAPI"`, `"No server database yet"`) and repetitive `"in Hindi, English, or Hinglish"` labels made the interface feel like a developer demo rather than a soothing consumer wellness app.
- **Decision:** Keep the starter `static/index.html`, `static/style.css`, and `static/app.js` intact for stability, while performing deterministic server-side HTML transformations in `app/ui_clean.py` and layering 4 live color themes, redesigned Settings, and the 3 interactive Home Sanctuary widgets via versioned `enhancements.css?v=0.2.3` and `enhancements.js?v=0.2.3`.
- **Rationale & Trade-Offs:** Preserves 100% of existing tested frontend flows while delivering a polished consumer experience and eliminating stale browser-cache issues via query-string cache busting and `Cache-Control: no-cache, must-revalidate`.
