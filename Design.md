# MindSathi AI — Product & System Design (`v0.2.3`)

## 1. Product Vision & Positioning
- **Name:** MindSathi AI
- **Tagline:** *"A little support, a next step, and a connection to people."*
- **Problem Addressed:** Students, young adults, and everyday users frequently face academic stress, career uncertainty, loneliness, or emotional overwhelm, yet hesitate to jump straight into clinical therapy or lack a calm starting point to put feelings into words.
- **Solution:** A warm, consumer-grade wellness sanctuary that pairs natural multilingual conversation (English, Hindi, Hinglish) with structured 1-minute somatic/reflective tools and honest pathways to trusted human and professional support.
- **Explicit Non-Goals:** MindSathi never diagnoses conditions, never prescribes or modifies medication, never poses as a licensed therapist or emergency service, never exposes public unmoderated user feeds, and never fabricates crisis phone numbers or personal analytics.

---

## 2. User Experience & Screen Architecture

### View 1 — Home Sanctuary (`#view-home`)
- **Personalized Greeting Hero + Inline One-Line Prompt Bar (`#homeQuickChatForm`):** Greets the user by time of day (and optional nickname) and lets them type a single line right on Home to open **AI Companion** and immediately start talking.
- **Interactive 60-Second Calm Orb (`#heroCalmOrbBtn`):** A tactile, glowing `4-4-6` breathing orb embedded in the hero banner (`Inhale 4s` → `Hold 4s` → `Exhale 6s` × 3 breaths) that respects reduced-motion preferences and increments today's real wellness-step counter upon completion.
- **Today's Gentle Rhythm (`#homeGentlePlanCard`):** A pressure-free 3-step daily checklist (*1. Name how you feel*, *2. Pick one tiny wellbeing step*, *3. Take a 1-minute calm pause*) with an animated SVG progress ring driven 100% by genuine today logs.
- **Daily Mood Check-In & Personalized Gemini Reflection:** 5 emotional states (`Calm`, `Okay`, `Stressed`, `Low`, `Overwhelmed`) + optional note, instant supportive feedback, and an on-demand `✨ Personalize this reflection` call (`POST /api/checkin-insight`).
- **Today's Wellbeing Summary & Adaptive Next Step:** Displays only real today counts (current mood, check-ins, wellness steps, private journal notes) and adapts the suggested activity to the user's active mood.

### View 2 — AI Companion (`#view-companion`)
- Multi-turn conversational companion powered by **`gemini-4-hydrogen`** (`ThinkingLevel.LOW` for responsive, empathetic replies).
- Adapts to the user's selected mood tag, language selector (`Auto`, `English`, `Hindi`, `Hinglish`), and companion tone (`Warm & Empathetic`, `Practical & Action-Focused`, `Short & Minimal`).

### View 3 — Mood History (`#view-moods`)
- Honest 7-day mood bar chart, most-frequent mood summary, chronological timeline with per-entry deletion, and an inline backup toggle. Shows clear empty states rather than synthetic sample history.

### View 4 — Personal Journal (`#view-journal`)
- Private, device-local free-writing space with gentle reflection prompts, keyword search, per-entry deletion, and one-click *"Reflect with MindSathi →"* handoff.

### View 5 — Wellness Activities (`#view-activities`)
- **4-4-6 Guided Breathing:** Interactive timer and cycle counter.
- **5-4-3-2-1 Sensory Grounding:** Interactive 5-sense checklist with completion celebration.
- **Quick Reflection & Daily Check-Out:** Structured micro-prompts.
- **Small Wellbeing Goals (`#activity-goals`):** Preset micro-step chips + custom goal composer synced with Firestore when backup consent is active.

### View 6 — Community Support (`#view-community`)
- Copyable outreach message templates (English, Hinglish, Hindi) to text a trusted friend or family member without pressure, guidance for preparing to speak with a counselor/doctor, and clear emergency instructions (`GET /api/resources`).

### View 7 — Settings & Appearance (`#view-settings`)
- **4 Live Ambient Themes:** *Calm Sage* (warm cream & deep teal), *Lotus Dawn* (soft rose & warm plum), *Ocean Mist* (cool sky & seafoam), and *Twilight Dark* (restful night sanctuary).
- **Visual & General Comfort:** Segmented text scaling (`Compact`, `Default`, `Spacious`), `Reduce motion` switch, `Preferred daily check-in moment`, `Calm orb & quote in Home banner` toggle, and `Press Enter to send` toggle.
- **Privacy & Backup Controls:** Separate consent switches for mood/goal backup and companion chat memory, one-click JSON export (`Download my notes`), and complete local + Firestore wipe (`Clear my data`).

---

## 3. Three-Layer Safety & Privacy Architecture

1. **Deterministic Input Pre-Screen (`app/safety.py`):**
   - Detects acute self-harm / crisis expressions across English, Devanagari Hindi, and Hinglish **before** invoking the LLM, immediately returning a compassionate, safety-first message urging contact with local emergency services and a trusted person.
   - Detects prompt-injection / role-hijack attempts (*"ignore previous instructions"*, *"act as a psychiatrist and prescribe"*) and medical prescription requests, returning safe boundary responses.
2. **Model-Level Guardrails (`app/gemini_service.py`):**
   - Dedicated system instruction enforcing non-clinical empathy, zero diagnosis/medication advice, zero fabricated phone numbers, and small actionable coping steps, paired with `google-genai` `SafetySettings` (`BLOCK_LOW_AND_ABOVE`).
3. **Deterministic Output Post-Filter (`guard_model_output`):**
   - Scans generated text to strip any hallucinated phone/helpline digits or clinical prescription patterns (`mg` dosages / diagnostic declarations) before returning the response to the browser.

---

## 4. Data Model & REST Endpoints

### Firestore `(default)` Native Mode (`asia-south1`)
- `workspaces/{uuid4_client_id}` — `{consent_moods, consent_chat, updated_at}`
- `workspaces/{uuid4_client_id}/mood_entries/{id}` — `{id, mood, score, note, created_at}`
- `workspaces/{uuid4_client_id}/goals/{id}` — `{id, title, category, completed, created_at, completed_at}`
- `workspaces/{uuid4_client_id}/chat_sessions/latest` — `{messages[], mood_context, updated_at}` *(written only when `save_consent == true`)*

### REST API (`main.py`)
- `GET /` — Renders sanitized, cache-busted MindSathi SPA (`Cache-Control: no-cache, must-revalidate`)
- `GET /health` — Service, Gemini model/auth mode, and Firestore readiness check
- `POST /api/chat` — Multi-turn Gemini wellness companion endpoint
- `POST /api/checkin-insight` — Personalized 2-sentence mood check-in reflection
- `GET /api/resources` — Human & professional support pathways
- `GET /api/sync` — Fetches consented moods, goals, and optional chat session for `X-MindSathi-Client-Id`
- `POST /api/moods` & `DELETE /api/moods/{entry_id}` — Mood check-in CRUD
- `POST /api/goals`, `PATCH /api/goals/{goal_id}`, `DELETE /api/goals/{goal_id}` — Small wellbeing goals CRUD
- `DELETE /api/user-data` — Cascading erasure of the workspace document and all subcollections
