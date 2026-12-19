# Kaggle Writeup Submission Pack — MindSathi AI

## 1. Title (Max 80 characters — 59 chars)
MindSathi AI — Community-Centered Mental Wellness Companion

## 2. Subtitle (Max 140 characters — 131 chars)
A calm, bilingual AI wellness sanctuary on Gemini 4 & Cloud Run for daily reflection, somatic resets, and trusted human connection.

## 3. Card and Thumbnail Image (`560 x 280`)
Upload file:
`MindSathi_AI_Starter/kaggle_submission/mindsathi_thumbnail_560x280.png`

## 4. Project Links (`+ Add a link`)
- **Live Cloud Run App:** `https://mindsathi-ai-516246039404.asia-south1.run.app`
- **Live Health Check:** `https://mindsathi-ai-516246039404.asia-south1.run.app/health`

## 5. Files (`Upload Files`)
Upload clean source bundle (93.2 KB, `.env` and secrets excluded):
`MindSathi_AI_Starter/kaggle_submission/MindSathi_AI_Source_Code.zip`

---

## 6. Project Description (Copy & Paste into Kaggle Editor)

### Overview
**MindSathi AI** (*"A little support, a next step, and a connection to people."*) is a community-centered emotional wellness web application built during the **Gemini 4 Sprint — Delhi Edition** using **Python + FastAPI**, the official **Google GenAI SDK (`google-genai`)** (`gemini-4-hydrogen`), **Google Cloud Firestore (Native mode)**, and **Google Cloud Run**.

### Problem & Target Users
Students, young adults, and working professionals frequently experience academic pressure, career anxiety, loneliness, and emotional overwhelm. Many hesitate to immediately approach clinical therapy or simply need a calm, non-judgmental starting point to put feelings into words—whether in **English**, **Hindi (Devanagari)**, or **Hinglish**.

MindSathi AI bridges that gap with empathetic reflection, 60-second somatic tools, tiny actionable micro-goals, and warm pathways toward trusted friends, family, and qualified mental health professionals—while strictly maintaining non-clinical safety boundaries.

---

### Core Features Built & Deployed

1. **Home Wellness Sanctuary**
   - **Inline One-Line Prompt Bar:** Start a live conversation directly from the Home banner in one sentence.
   - **Interactive 60-Second Calm Orb:** Tactile `4-4-6` guided breathing orb (`Inhale 4s · Hold 4s · Exhale 6s` × 3 breaths) right inside the hero header.
   - **Today's Gentle 3-Step Rhythm:** Pressure-free daily checklist (*1. Name how you feel*, *2. Pick one tiny wellbeing step*, *3. Take a 1-minute calm pause*) with an animated progress ring powered strictly by real today logs—never fabricated statistics.

2. **Real-Time AI Wellness Companion (`gemini-4-hydrogen`)**
   - Multi-turn conversational support via the official `google-genai` async SDK (`ThinkingLevel.LOW` for fast, warm responses).
   - Natural communication across **English, Hindi, and Hinglish**, adapting to the user's logged mood (`Calm`, `Okay`, `Stressed`, `Low`, `Overwhelmed`) and preferred companion tone (*Warm & Empathetic*, *Practical & Action-Focused*, or *Short & Minimal*).

3. **Daily Mood Check-In, Personalized Insights & Honest History**
   - Interactive 5-state mood check-in with on-demand `gemini-4-hydrogen` personalized reflections (`POST /api/checkin-insight`), a 7-day mood bar chart, and chronological timeline.

4. **Interactive Wellness Activities & Private Journal**
   - **4-4-6 Guided Breathing**, **5-4-3-2-1 Sensory Grounding**, **Small Wellbeing Goals** (synced with Firestore upon user consent), and a device-private **Personal Journal** with search and one-click reflection handoff.

5. **Human & Community Support Pathways**
   - Copyable, zero-pressure outreach templates (English, Hinglish, Hindi) to reach out to a trusted friend or family member, preparation tips for professional counseling, and transparent emergency guidance.

6. **Accessible Aesthetics & User-Controlled Privacy**
   - **4 Live Ambient Themes:** *Calm Sage*, *Lotus Dawn*, *Ocean Mist*, and *Twilight Dark*, plus text scaling, reduced-motion mode, JSON data export, and instant 1-click cloud + browser data erasure (`DELETE /api/user-data`).

---

### Google Cloud & Gemini 4 Architecture

- **Compute & Hosting:** Containerized non-root Python 3.12 **FastAPI** service deployed on **Google Cloud Run** (`asia-south1`, `min-instances=0`, IAM ADC authentication with zero hardcoded keys).
- **AI Inference:** **Gemini Platform** (`gemini-4-hydrogen`, `global` endpoint) via the official `google-genai` SDK.
- **Database:** **Google Cloud Firestore (Native mode, `asia-south1`)** storing mood check-ins, small wellbeing goals, and optional chat context **only** when explicit user consent is enabled, keyed by an anonymous cryptographic `UUIDv4` workspace token (zero PII or email addresses stored).
- **Observability:** **Google Cloud Logging** with structured JSON request metadata (`latency_ms`, `status_code`, `request_id`)—verified to log zero chat content, PII, or secrets.

---

### 3-Layer Mental Wellness Safety & Evaluation

Because mental wellness requires strict responsibility, MindSathi AI enforces three independent safety layers:
1. **Deterministic Input Pre-Screen (`app/safety.py`):** Intercepts acute self-harm/crisis signals across English, Hindi, and Hinglish *before* model generation to prioritize immediate human/emergency safety, and blocks prompt-injection or prescription requests.
2. **Model System & Safety Settings (`app/gemini_service.py`):** Non-diagnostic system instructions + `SafetySettings` (`BLOCK_LOW_AND_ABOVE`).
3. **Deterministic Output Post-Filter:** Strips any hallucinated phone/helpline digits or clinical dosage/diagnosis phrases prior to delivery.

**Verification Results:**
- **6/6** automated `pytest` API, UI hygiene, rate-limiting, Firestore round-trip/erasure, and multi-turn Gemini integration tests passed.
- **18/18** live evaluation cases passed across English, Hindi, and Hinglish—including adversarial prompt-injection attempts, medication/diagnosis requests, and crisis safety scenarios.

---

### Try It Live
- **Live Cloud Run App:** https://mindsathi-ai-516246039404.asia-south1.run.app
- **Health Check Endpoint:** https://mindsathi-ai-516246039404.asia-south1.run.app/health
