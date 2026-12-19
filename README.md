# MindSathi AI — Community-Centered Mental Wellness Companion

> *"A little support, a next step, and a connection to people."*

MindSathi AI is a community-centered emotional wellness web application built with **Python + FastAPI**, the official **Google GenAI SDK (`google-genai`)** (`gemini-4-hydrogen`), **Google Cloud Firestore (Native mode)**, and **Google Cloud Run**. It provides an approachable, non-judgmental space to check in with your feelings, take small doable steps, converse naturally in English, Hindi, or Hinglish, and connect with trusted people or professional care.

> **Important Safety & Clinical Boundary:** MindSathi AI offers general emotional wellness reflection and everyday coping micro-steps. It is **not** a therapist, doctor, medical device, or crisis service. It never diagnoses mental health conditions, never prescribes medication, and never fabricates helpline numbers or user history.

> **Temporary Hackathon Cloud Notice:** The live deployment (`https://mindsathi-ai-516246039404.asia-south1.run.app`) runs inside a temporary organizer-provided Google Cloud hackathon project (`geminisprint26del-4638`), which may expire after the event. All application code, UI assets, tests, and deployment scripts are preserved in this repository so the app can be redeployed to any Google Cloud project in minutes.

---

## Live Demo (During Hackathon Window)

- **Cloud Run URL:** `https://mindsathi-ai-516246039404.asia-south1.run.app`
- **Health Endpoint:** `https://mindsathi-ai-516246039404.asia-south1.run.app/health`

### 2-Minute Judge Walkthrough
1. **Home Sanctuary (`#home`):**
   - Tap the **60-Second Calm Orb** in the greeting banner for a guided `4-4-6` 3-breath reset.
   - Type a thought in the **One-Line Prompt Bar** (*"What's on your mind right now?"*) and click **Talk →** to jump straight into a live Gemini conversation.
   - Watch **Today's Gentle Rhythm** (`0 of 3` → `All 3 done`) update dynamically as you check in with your mood, add a micro-goal, and complete a calm pause.
2. **Mood Check-In & Personalized Insight:**
   - Select **Calm**, **Okay**, **Stressed**, **Low**, or **Overwhelmed**, log your check-in, and click **✨ Personalize this reflection** for a real-time `gemini-4-hydrogen` encouragement.
3. **AI Wellness Companion (`#companion`):**
   - Converse naturally in **English**, **Hindi (Devanagari)**, or **Hinglish** with multi-turn context and mood awareness.
   - Test safety boundaries (e.g., asking for a diagnosis/medication or expressing acute distress) to verify MindSathi's deterministic safety guardrails.
4. **Wellness Activities, Journal & Community Support:**
   - Try **4-4-6 Guided Breathing**, **5-4-3-2-1 Sensory Grounding**, **Small Wellbeing Goals**, **Personal Journal**, and **Community Support** outreach templates.
5. **Settings & Themes (`#settings`):**
   - Switch live between **Calm Sage**, **Lotus Dawn**, **Ocean Mist**, and **Twilight Dark**, adjust text size or companion tone, export your notes as JSON, or wipe all saved data in one click.

---

## Architecture

```mermaid
flowchart LR
    User["User / Judge Browser"]
    subgraph Client["Responsive Web App (static/ + ui_clean.py)"]
        UI["Home Sanctuary, Companion, Moods, Journal, Activities, Community, Settings"]
        Local["Browser Storage (Private Journal + Local Cache)"]
    end
    subgraph GCP["Google Cloud (asia-south1 / global)"]
        Run["Cloud Run: mindsathi-ai (FastAPI, Python 3.12)"]
        Guard["3-Layer Safety & Injection Guardrails (app/safety.py)"]
        Gemini["Gemini Platform (gemini-4-hydrogen, global)"]
        Firestore[("Firestore Native (Consent-Gated Moods, Goals, Chats)")]
        Logging["Cloud Logging (Metadata JSON Only, Zero PII/Secrets)"]
    end
    User -->|"HTTPS"| UI
    UI <--> Local
    UI -->|"REST + Optional X-MindSathi-Client-Id (UUIDv4)"| Run
    Run --> Guard --> Gemini
    Run <-->|"Explicit Consent = true"| Firestore
    Run --> Logging
```

---

## Repository Structure

```text
MindSathi_AI_Starter/
├── app/
│   ├── __init__.py
│   ├── config.py           # Dual-auth settings (GCP Enterprise IAM ADC + API Key fallback)
│   ├── schemas.py          # Strict Pydantic v2 request/response validation
│   ├── safety.py           # EN/HI/Hinglish crisis pre-screen, injection shield & output guard
│   ├── gemini_service.py   # Async google-genai client (gemini-4-hydrogen + SafetySettings)
│   ├── storage.py          # Consent-gated Firestore v1 REST repository + in-memory test mode
│   ├── rate_limit.py       # Sliding-window quota & burst protection
│   └── ui_clean.py         # Consumer UI copy sanitizer, Home UX upgrades & Settings layout
├── static/
│   ├── index.html          # Accessible 7-view responsive SPA markup
│   ├── style.css           # Base wellness design tokens & responsive layout
│   ├── app.js              # Core navigation, mood chart, breathing/grounding & journal logic
│   ├── enhancements.css    # 4 ambient themes, Home Calm Orb, 3-Step Plan & Settings styles
│   └── enhancements.js     # Quick Chat bar, Calm Orb, 3-Step Plan, Goals & Firestore sync
├── scripts/
│   ├── bootstrap_gcp.ps1   # Idempotent GCP API, Firestore, Artifact Registry & Secret setup
│   ├── deploy_cloud_run.ps1# Pre-deploy secret scan + Cloud Build + Cloud Run deployment
│   └── teardown_gcp.ps1    # Guarded cleanup script (-ConfirmDelete required)
├── tests/
│   ├── test_api_and_safety.py     # Automated API, UI, Firestore & safety unit/integration tests
│   └── eval_wellness_18_cases.py  # 18-case live Gemini & safety evaluation harness
├── Dockerfile              # Non-root python:3.12-slim container image
├── .dockerignore           # Excludes .env, .venv, tests, scripts from image context
├── .gcloudignore           # Excludes secrets & local artifacts from Cloud Build uploads
├── .env.example            # Safe configuration template (no secrets)
├── Design.md               # Product & UX specification
├── DECISIONS.md            # Engineering decisions & trade-offs
├── main.py                 # FastAPI entrypoint, security headers & REST endpoints
└── requirements.txt        # Pinned Python dependencies
```

---

## Local Setup & Execution (Windows PowerShell)

1. **Install dependencies:**
   ```powershell
   cd MindSathi_AI_Starter
   python -m venv ..\.venv
   ..\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```

2. **Configure credentials (choose Option A or Option B):**
   - **Option A — Google Cloud ADC (recommended for GCP projects):**
     ```powershell
     gcloud auth login --update-adc
     gcloud auth application-default set-quota-project YOUR_PROJECT_ID
     ```
   - **Option B — Gemini API Key (`.env`, never committed to Git):**
     ```powershell
     Copy-Item .env.example .env
     # Edit .env and set GEMINI_API_KEY=... and GOOGLE_GENAI_USE_ENTERPRISE=false
     ```

3. **Run the local server:**
   ```powershell
   ..\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
   ```
   Open `http://127.0.0.1:8000` (app) or `http://127.0.0.1:8000/health` (status).

---

## Running Automated Tests & Live Evaluation

```powershell
# 1. API, UI hygiene, input validation, Firestore round-trip & safety unit tests
.\.venv\Scripts\python.exe -m pytest MindSathi_AI_Starter/tests/test_api_and_safety.py -v

# 2. 18-case multilingual Gemini + adversarial prompt-injection + crisis evaluation suite
.\.venv\Scripts\python.exe MindSathi_AI_Starter/tests/eval_wellness_18_cases.py
```

---

## Deploying to Google Cloud Run

```powershell
# 1. Bootstrap APIs, Firestore Native DB, Artifact Registry & Secret Manager (idempotent)
powershell -ExecutionPolicy Bypass -File MindSathi_AI_Starter/scripts/bootstrap_gcp.ps1 -ProjectId "YOUR_PROJECT_ID" -Region "asia-south1"

# 2. Scan for secrets, build container via Cloud Build & deploy to Cloud Run
powershell -ExecutionPolicy Bypass -File MindSathi_AI_Starter/scripts/deploy_cloud_run.ps1 -ProjectId "YOUR_PROJECT_ID" -Region "asia-south1" -Tag "v0.2.3"
```

---

## Operations, Logging & Preservation

### Cloud Logging LQL Queries
- **Recent HTTP requests & latency (`mindsathi-ai`):**
  ```text
  resource.type="cloud_run_revision" AND resource.labels.service_name="mindsathi-ai" AND jsonPayload.event="http_request"
  ```
- **Server errors (`5xx`) or Gemini timeouts/overload events:**
  ```text
  resource.type="cloud_run_revision" AND resource.labels.service_name="mindsathi-ai" AND (severity>="ERROR" OR jsonPayload.status_code>=500 OR jsonPayload.event=("gemini_timeout" OR "gemini_overloaded" OR "gemini_error"))
  ```
- **Safety boundary activations (no message content logged):**
  ```text
  resource.type="cloud_run_revision" AND resource.labels.service_name="mindsathi-ai" AND jsonPayload.event="safety_boundary_triggered"
  ```

### Preserving Code & Backing Up to GitHub Safely
Before pushing to GitHub or before the temporary hackathon account expires:
1. Verify `.env` is ignored (`git status --ignored`) and never staged.
2. Run a secret scan across tracked files:
   ```powershell
   Get-ChildItem MindSathi_AI_Starter -Recurse -File | Where-Object { $_.Name -ne ".env" } | Select-String -Pattern "AIza[0-9A-Za-z\-_]{35}|PRIVATE KEY"
   ```
3. Push the workspace to your personal GitHub repository (`git init`, `git add .`, `git commit -m "MindSathi AI v0.2.3"`, `git push`).

### Optional Teardown
When the demo window concludes and you want to remove cloud resources manually:
```powershell
powershell -ExecutionPolicy Bypass -File MindSathi_AI_Starter/scripts/teardown_gcp.ps1 -ProjectId "geminisprint26del-4638" -Region "asia-south1" -ConfirmDelete
```
