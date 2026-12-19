from __future__ import annotations

import re

ASSET_VERSION = "0.2.3"

EXACT_REPLACEMENTS: list[tuple[str, str]] = [
    (
        "<title>MindSathi AI — Bilingual Mental Wellness Companion</title>",
        "<title>MindSathi AI — Mental Wellness Companion</title>",
    ),
    (
        '<option value="auto">Auto (EN / HI / Hinglish)</option>',
        '<option value="auto">Auto</option>',
    ),
    (
        '<option value="auto">Auto-detect (English / Hindi / Hinglish)</option>',
        '<option value="auto">Auto-detect</option>',
    ),
    (
        "Check in gently with your feelings, write a quiet reflection, or talk with MindSathi AI in Hindi, English, or Hinglish.",
        "Check in gently with your feelings, write a quiet reflection, or talk through whatever is on your mind.",
    ),
    (
        "Stored locally in this browser only — no server account or cloud database connected yet.",
        "Private to your space — check in anytime at your own pace.",
    ),
    (
        '<span class="eyebrow">BILINGUAL AI COMPANION</span>',
        '<span class="eyebrow">YOUR WELLNESS COMPANION</span>',
    ),
    (
        "Share whatever is weighing on you in <strong>Hindi, English, or Hinglish</strong>. Powered by Gemini for thoughtful, non-diagnostic support and gentle next steps.",
        "Share whatever is weighing on you in your own words, at your own pace, for thoughtful support and gentle next steps.",
    ),
    (
        'data-starter="Aaj kaafi stressed feel ho raha hai, can we slow down together?"',
        'data-starter="Today feels stressful—can we slow down for a minute together?"',
    ),
    (
        "“Aaj kaafi stressed feel ho raha hai…”",
        "“Today feels stressful—can we slow down?”",
    ),
    (
        'data-starter="मुझे आज मन थोड़ा भारी लग रहा है, बात करने का मन है।"',
        'data-starter="My mind feels heavy today and I just want to talk it through."',
    ),
    (
        "“मुझे आज मन थोड़ा भारी लग रहा है…”",
        "“My mind feels heavy today…”",
    ),
    (
        "<p>Bilingual AI reflection in Hindi, Hinglish, or English</p>",
        "<p>Talk through your thoughts and find a calm next step</p>",
    ),
    (
        'Bilingual Hindi, Hinglish &amp; English • <span id="chatMoodContextLabel">No mood tag selected</span>',
        'Calm, non-judgmental space • <span id="chatMoodContextLabel">No mood tag selected</span>',
    ),
    (
        'data-chat-prompt="Mujhe aaj kaafi overthinking ho rahi hai. Can we do a quick reset?"',
        'data-chat-prompt="I am overthinking a lot today. Can we do a quick calm reset?"',
    ),
    (
        "Overthinking reset (Hinglish)",
        "Overthinking reset",
    ),
    (
        'data-chat-prompt="मुझे बहुत तनाव महसूस हो रहा है, कृपया कोई आसान शांत करने वाला तरीका बताएं।"',
        'data-chat-prompt="I feel really tense right now—can you guide me through a simple calming step?"',
    ),
    (
        "तनाव कम करने का तरीका (Hindi)",
        "Ease tension gently",
    ),
    (
        "Unwind after a long day (English)",
        "Unwind after a long day",
    ),
    (
        'placeholder="Share what\'s on your mind in Hindi, English, or Hinglish… (Press Enter to send, Shift+Enter for new line)"',
        'placeholder="Share what\'s on your mind… (Press Enter to send, Shift+Enter for new line)"',
    ),
    (
        "General, non-diagnostic wellness support only. Not medical advice, diagnosis, or a crisis service. Conversations are not saved to a server database.",
        "Supportive, non-diagnostic wellness reflection only. Not medical advice, diagnosis, or an emergency service.",
    ),
    (
        "<strong>Local browser view:</strong> This starter does not yet include a backend database. Check-ins you log stay on this device's browser storage only and are ready to connect to a backend endpoint later.",
        "<strong>Private mood timeline:</strong> Reflects only the check-ins you choose to log, helping you notice gentle patterns over time.",
    ),
    (
        "A quiet space to untangle thoughts in Hindi, Hinglish, or English. Saved only in your browser.",
        "A quiet, private space to untangle your thoughts and reflect at your own pace.",
    ),
    (
        'data-journal-prompt="Aaj ki ek chhoti si baat jiske liye main grateful hoon…"',
        'data-journal-prompt="One small moment from today that I feel grateful for…"',
    ),
    (
        "Ek chhoti gratitude (Hinglish)",
        "One small gratitude",
    ),
    (
        'data-journal-prompt="आज मैं अपने आपसे क्या नरम बात कहना चाहूँगा/चाहूँगी?"',
        'data-journal-prompt="One kind, gentle thing I want to remind myself today…"',
    ),
    (
        "खुद से एक नरम बात (Hindi)",
        "A kind reminder to myself",
    ),
    (
        '<button type="submit" class="btn btn-primary">Save to browser journal</button>',
        '<button type="submit" class="btn btn-primary">Save reflection</button>',
    ),
    (
        "Entries stay strictly in this browser's local storage (not uploaded to a server). You can delete them anytime.",
        "Your journal reflections stay private on this device and can be deleted anytime.",
    ),
    (
        "Loading resource guidance from server…",
        "Loading support guidance…",
    ),
]

STATUS_PILL_RE = re.compile(
    r'<div class="status-pill" id="backendStatusPill"[^>]*>.*?</div>',
    re.DOTALL,
)

HOME_HERO_RE = re.compile(
    r'<div class="dashboard-hero">.*?(?=\s*<div class="dashboard-grid">)',
    re.DOTALL,
)

UPGRADED_HOME_HERO = """<div class="dashboard-hero">
            <div class="hero-copy">
              <span class="pill-badge">COMMUNITY-CENTERED WELLNESS</span>
              <h1 class="hero-greeting" id="homeGreeting">Good evening</h1>
              <p class="hero-subtitle">You deserve a moment for yourself.</p>
              <p class="hero-caption">
                Check in gently with your feelings, take a quiet breath, or share what is on your mind right here.
              </p>

              <!-- Upgrade 1: Inline One-Line Companion Prompt Bar -->
              <form class="hero-quick-chat" id="homeQuickChatForm" autocomplete="off">
                <span class="hero-quick-icon" aria-hidden="true">✦</span>
                <label class="sr-only" for="homeQuickChatInput">Share one line with MindSathi</label>
                <input
                  type="text"
                  id="homeQuickChatInput"
                  class="hero-quick-input"
                  maxlength="280"
                  placeholder="What's on your mind right now? Write a line to start talking…"
                >
                <button type="submit" class="hero-quick-submit">Talk →</button>
              </form>
            </div>

            <!-- Upgrade 2: Interactive 1-Tap 60-Second Calm Orb -->
            <div class="hero-visual" id="heroCalmVisual">
              <div class="ambient-orb orb-1" aria-hidden="true"></div>
              <div class="ambient-orb orb-2" aria-hidden="true"></div>
              <div class="hero-quote-card hero-orb-card" id="heroCalmOrbWidget">
                <div class="hero-orb-top">
                  <span class="quote-tag" id="heroOrbTag">60-SECOND RESET</span>
                  <span class="hero-orb-counter" id="heroOrbCycleBadge">3 slow breaths</span>
                </div>

                <button
                  type="button"
                  class="hero-calm-orb-btn"
                  id="heroCalmOrbBtn"
                  aria-label="Start or pause a 3-breath calming exercise"
                  aria-pressed="false"
                >
                  <span class="hero-orb-halo" aria-hidden="true"></span>
                  <span class="hero-orb-core">
                    <strong id="heroOrbPhase">Tap to breathe</strong>
                    <small id="heroOrbSub">4 · 4 · 6 pace</small>
                  </span>
                </button>

                <p class="hero-orb-quote" id="heroOrbQuote">
                  “Even one unhurried breath softens the whole moment.”
                </p>
              </div>
            </div>
          </div>"""

GENTLE_PLAN_CARD_HTML = """          <div class="dashboard-grid">
            <!-- Upgrade 3: Today's Gentle 3-Step Plan -->
            <article class="card card-gentle-plan" id="homeGentlePlanCard" aria-labelledby="gentlePlanHeading">
              <div class="gentle-plan-head">
                <div>
                  <span class="eyebrow">TODAY'S GENTLE RHYTHM</span>
                  <h2 id="gentlePlanHeading">Your 3 small steps for today</h2>
                  <p class="card-sub" id="gentlePlanSub">No pressure or streaks—just gentle anchors at your own pace.</p>
                </div>
                <div class="gentle-plan-meter" aria-live="polite">
                  <svg class="plan-ring-svg" viewBox="0 0 44 44" aria-hidden="true">
                    <circle class="plan-ring-track" cx="22" cy="22" r="18"></circle>
                    <circle class="plan-ring-fill" id="gentlePlanRingFill" cx="22" cy="22" r="18" stroke-dasharray="113.1" stroke-dashoffset="113.1"></circle>
                  </svg>
                  <div class="plan-meter-copy">
                    <strong id="gentlePlanProgressText">0 of 3</strong>
                    <span id="gentlePlanProgressHint">steps today</span>
                  </div>
                </div>
              </div>

              <div class="gentle-plan-steps" role="list">
                <button type="button" class="plan-step-tile" id="planStepMood" role="listitem">
                  <span class="plan-step-check" id="planStepMoodCheck" aria-hidden="true">1</span>
                  <span class="plan-step-body">
                    <strong>Name how you feel</strong>
                    <small id="planStepMoodMeta">Tap a mood check-in below</small>
                  </span>
                  <span class="plan-step-cta" id="planStepMoodCta">Check in →</span>
                </button>

                <button type="button" class="plan-step-tile" id="planStepGoal" role="listitem">
                  <span class="plan-step-check" id="planStepGoalCheck" aria-hidden="true">2</span>
                  <span class="plan-step-body">
                    <strong>Pick one tiny wellbeing step</strong>
                    <small id="planStepGoalMeta">Choose a gentle doable goal</small>
                  </span>
                  <span class="plan-step-cta" id="planStepGoalCta">Pick step →</span>
                </button>

                <button type="button" class="plan-step-tile" id="planStepPause" role="listitem">
                  <span class="plan-step-check" id="planStepPauseCheck" aria-hidden="true">3</span>
                  <span class="plan-step-body">
                    <strong>Take a 1-minute calm pause</strong>
                    <small id="planStepPauseMeta">Breathe, ground, or jot a reflection</small>
                  </span>
                  <span class="plan-step-cta" id="planStepPauseCta">Breathe →</span>
                </button>
              </div>
            </article>"""

SETTINGS_SECTION_RE = re.compile(
    r'<!-- ================= 7\. SETTINGS VIEW ================= -->.*?</section>',
    re.DOTALL,
)

REDESIGNED_SETTINGS_SECTION = """<!-- ================= 7. SETTINGS VIEW ================= -->
        <section class="view" id="view-settings" data-view="settings" aria-labelledby="settingsHeading" hidden>
          <div class="view-header">
            <div>
              <span class="eyebrow">YOUR PERSONAL SANCTUARY</span>
              <h1 id="settingsHeading">Settings &amp; Appearance</h1>
              <p class="view-subtitle">
                Tailor your visual atmosphere, companion style, daily rhythm, and privacy controls.
              </p>
            </div>
          </div>

          <div class="settings-grid aesthetic-settings-grid">
            <!-- Card 1: Profile & Companion Style -->
            <article class="card settings-feature-card">
              <div class="settings-card-head">
                <span class="settings-icon-badge badge-teal" aria-hidden="true">✨</span>
                <div>
                  <h2>Profile &amp; Companion Style</h2>
                  <p class="card-sub">Shape how MindSathi greets and speaks with you.</p>
                </div>
              </div>

              <form id="settingsForm" class="settings-form">
                <div class="form-row">
                  <label class="field-label" for="settingsName">First name or nickname</label>
                  <input type="text" id="settingsName" class="text-input" maxlength="40" placeholder="Used for your warm greeting on Home">
                </div>

                <div class="settings-two-col">
                  <div class="form-row">
                    <label class="field-label" for="settingsLanguage">Preferred language</label>
                    <select id="settingsLanguage" class="select-input">
                      <option value="auto">Auto-detect</option>
                      <option value="en">English</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                      <option value="hinglish">Hinglish</option>
                    </select>
                  </div>

                  <div class="form-row">
                    <label class="field-label" for="settingsCompanionTone">Companion tone</label>
                    <select id="settingsCompanionTone" class="select-input">
                      <option value="warm">Warm &amp; Empathetic</option>
                      <option value="practical">Practical &amp; Action-Focused</option>
                      <option value="concise">Short &amp; Minimal</option>
                    </select>
                  </div>
                </div>

                <div class="card-actions">
                  <button type="submit" class="btn btn-primary">Save profile</button>
                  <span class="copy-status" id="settingsSavedStatus" aria-live="polite"></span>
                </div>
              </form>
            </article>

            <!-- Card 2: Ambient Themes & Reading Comfort -->
            <article class="card settings-feature-card">
              <div class="settings-card-head">
                <span class="settings-icon-badge badge-lavender" aria-hidden="true">🎨</span>
                <div>
                  <h2>Theme &amp; Visual Comfort</h2>
                  <p class="card-sub">Choose an atmosphere that feels soothing to your eyes.</p>
                </div>
              </div>

              <div class="theme-swatches-grid" role="radiogroup" aria-label="Color theme">
                <button type="button" class="theme-swatch-card active" data-theme-choice="sage" role="radio" aria-checked="true">
                  <span class="swatch-orb swatch-sage" aria-hidden="true"></span>
                  <span class="swatch-info">
                    <strong>Calm Sage</strong>
                    <small>Warm cream &amp; deep teal</small>
                  </span>
                </button>

                <button type="button" class="theme-swatch-card" data-theme-choice="lotus" role="radio" aria-checked="false">
                  <span class="swatch-orb swatch-lotus" aria-hidden="true"></span>
                  <span class="swatch-info">
                    <strong>Lotus Dawn</strong>
                    <small>Soft rose &amp; warm plum</small>
                  </span>
                </button>

                <button type="button" class="theme-swatch-card" data-theme-choice="ocean" role="radio" aria-checked="false">
                  <span class="swatch-orb swatch-ocean" aria-hidden="true"></span>
                  <span class="swatch-info">
                    <strong>Ocean Mist</strong>
                    <small>Cool sky &amp; seafoam</small>
                  </span>
                </button>

                <button type="button" class="theme-swatch-card" data-theme-choice="twilight" role="radio" aria-checked="false">
                  <span class="swatch-orb swatch-twilight" aria-hidden="true"></span>
                  <span class="swatch-info">
                    <strong>Twilight Dark</strong>
                    <small>Restful night sanctuary</small>
                  </span>
                </button>
              </div>

              <div class="comfort-controls-row">
                <div>
                  <span class="field-label">Text size</span>
                  <div class="segmented-control" role="group" aria-label="Text size">
                    <button type="button" class="seg-btn" data-font-scale="compact">Compact</button>
                    <button type="button" class="seg-btn active" data-font-scale="normal">Default</button>
                    <button type="button" class="seg-btn" data-font-scale="large">Spacious</button>
                  </div>
                </div>

                <label class="modern-switch-row" for="settingsReducedMotion">
                  <span>
                    <strong>Reduce motion</strong>
                    <small>Soften background &amp; breathing animations</small>
                  </span>
                  <input type="checkbox" id="settingsReducedMotion" class="modern-switch">
                </label>
              </div>
            </article>

            <!-- Card 3: General & Wellness Rhythm -->
            <article class="card settings-feature-card">
              <div class="settings-card-head">
                <span class="settings-icon-badge badge-sage" aria-hidden="true">🌿</span>
                <div>
                  <h2>General &amp; Daily Rhythm</h2>
                  <p class="card-sub">Customize everyday workspace details and gentle habits.</p>
                </div>
              </div>

              <div class="form-row" style="margin-bottom:14px;">
                <label class="field-label" for="settingsCheckinWindow">Preferred daily check-in moment</label>
                <select id="settingsCheckinWindow" class="select-input">
                  <option value="morning">Morning intention (8:00 – 10:00 AM)</option>
                  <option value="midday">Midday pause (1:00 – 3:00 PM)</option>
                  <option value="evening">Evening wind-down (8:00 – 10:00 PM)</option>
                </select>
              </div>

              <div class="switch-stack">
                <label class="modern-switch-row" for="settingsShowQuote">
                  <span>
                    <strong>Calm orb &amp; quote in Home banner</strong>
                    <small>Display the interactive 60-second breathing orb on Home</small>
                  </span>
                  <input type="checkbox" id="settingsShowQuote" class="modern-switch" checked>
                </label>

                <label class="modern-switch-row" for="settingsEnterToSend">
                  <span>
                    <strong>Press Enter to send messages</strong>
                    <small>Use Shift + Enter whenever you want a new line</small>
                  </span>
                  <input type="checkbox" id="settingsEnterToSend" class="modern-switch" checked>
                </label>
              </div>
            </article>

            <!-- Card 4: Backup & Data Controls -->
            <article class="card settings-feature-card" id="cloudSyncSettingsCard">
              <div class="settings-card-head">
                <span class="settings-icon-badge badge-amber" aria-hidden="true">🔒</span>
                <div>
                  <h2>Privacy &amp; Backup</h2>
                  <p class="card-sub">Control what stays saved—no email or phone required.</p>
                </div>
              </div>

              <div class="switch-stack">
                <label class="modern-switch-row" for="settingsCloudMoodConsent">
                  <span>
                    <strong>Back up mood check-ins &amp; goals</strong>
                    <small>Keep your progress saved privately across page refreshes</small>
                  </span>
                  <input type="checkbox" id="settingsCloudMoodConsent" class="modern-switch">
                </label>

                <label class="modern-switch-row" for="settingsCloudChatConsent">
                  <span>
                    <strong>Remember recent companion chats</strong>
                    <small>Off by default so conversations start fresh</small>
                  </span>
                  <input type="checkbox" id="settingsCloudChatConsent" class="modern-switch">
                </label>
              </div>

              <div class="card-actions" style="margin-top:18px;">
                <button type="button" class="btn btn-secondary btn-sm" id="exportWellnessJsonBtn">Download my notes</button>
                <button type="button" class="btn btn-danger-outline btn-sm" id="clearLocalDataBtn">Clear my data</button>
                <span class="copy-status" id="cloudActionStatus" aria-live="polite"></span>
                <span class="copy-status" id="clearDataStatus" aria-live="polite"></span>
              </div>
            </article>

            <!-- Card 5: Sleek Full-Span Care & Privacy Strip -->
            <article class="card card-full-span trust-strip-card" id="privacyPromiseCard">
              <div class="trust-strip-grid">
                <div class="trust-pillar">
                  <span class="trust-pillar-icon" aria-hidden="true">🛡️</span>
                  <div>
                    <h3>Private by Default</h3>
                    <p>Your reflections and mood check-ins belong to you and are never shared publicly.</p>
                  </div>
                </div>
                <div class="trust-pillar">
                  <span class="trust-pillar-icon" aria-hidden="true">🧭</span>
                  <div>
                    <h3>Always in Your Control</h3>
                    <p>Export a copy of your wellness notes or clear your history anytime in one click.</p>
                  </div>
                </div>
                <div class="trust-pillar">
                  <span class="trust-pillar-icon" aria-hidden="true">🤝</span>
                  <div>
                    <h3>Supportive, Non-Clinical Care</h3>
                    <p>Designed for calm reflection and small steps—never medical diagnosis or crisis care.</p>
                  </div>
                </div>
              </div>
            </article>
          </div>

          <!-- Hidden compatibility hooks for legacy app.js health elements -->
          <div hidden aria-hidden="true">
            <span id="backendStatusPill"></span>
            <span id="backendStatusText"></span>
            <span id="healthServiceVal"></span>
            <span id="healthStatusVal"></span>
            <span id="healthGeminiVal"></span>
            <button type="button" id="recheckHealthBtn"></button>
          </div>
        </section>"""


def render_clean_index_html(raw_html: str) -> str:
    html = raw_html
    for old, new in EXACT_REPLACEMENTS:
        html = html.replace(old, new)

    # Physically remove the sidebar "Gemini AI ready" status pill from visible DOM
    html = STATUS_PILL_RE.sub("", html)

    # Upgrade Home Hero with inline prompt bar (Upgrade 1) + interactive Calm Orb (Upgrade 2)
    html = HOME_HERO_RE.sub(UPGRADED_HOME_HERO, html, count=1)

    # Insert Today's Gentle 3-Step Plan card (Upgrade 3) at top of Home dashboard grid
    html = html.replace('          <div class="dashboard-grid">', GENTLE_PLAN_CARD_HTML, 1)

    # Upgrade Settings view to the balanced 2x2 aesthetic layout
    html = SETTINGS_SECTION_RE.sub(REDESIGNED_SETTINGS_SECTION, html)

    css_tag = f'  <link rel="stylesheet" href="/static/enhancements.css?v={ASSET_VERSION}">\n</head>'
    js_tag = f'  <script src="/static/enhancements.js?v={ASSET_VERSION}"></script>\n</body>'

    if "/static/enhancements.css" not in html:
        html = html.replace("</head>", css_tag, 1)
    if "/static/enhancements.js" not in html:
        html = html.replace("</body>", js_tag, 1)
    return html
