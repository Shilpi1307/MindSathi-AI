(() => {
  "use strict";

  const CLOUD_PREFS_KEY = "mindsathi_cloud_consent_v1";
  const UI_SETTINGS_KEY = "mindsathi_ui_settings_v1";
  const GOALS_KEY = "mindsathi_goals_v1";
  const MOODS_KEY = "mindsathi_moods_v1";
  const JOURNAL_KEY = "mindsathi_journal_v1";
  const ACTIVITIES_KEY = "mindsathi_activities_v1";
  const ORB_PAUSES_KEY = "mindsathi_orb_pauses_v1";

  const CLEAN_WELCOME_GREETING =
    "Hi 🌿 I'm MindSathi—a calm, supportive space whenever you want to pause, reflect, or work through a stressful moment. What's on your mind today?";

  const TONE_HINTS = {
    warm: "",
    practical: "[Style preference: Be practical, structured, and focus on 2 clear doable micro-steps.]\n",
    concise: "[Style preference: Keep your reply brief, calm, and concise—around 3 to 4 sentences.]\n",
  };

  const RHYTHM_SUBTITLES = {
    morning: "Morning intention — gentle small anchors to begin your day steadily.",
    midday: "Midday pause — unhurried micro-steps to reset your focus and energy.",
    evening: "Evening wind-down — soft small steps to release today's tension.",
  };

  const CURATED_CHECKIN_FEEDBACK = {
    Calm: {
      en: "Glad you're feeling calm right now. Noting one small anchor supporting your steadiness can help on busier days.",
      hinglish: "Achha laga sunke ki aap abhi calm feel kar rahe hain. Ek chhota anchor note karna aage ke busy dinon mein kaam aayega.",
      hi: "यह जानकर अच्छा लगा कि आप अभी शांत महसूस कर रहे हैं। आज की स्थिरता देने वाली एक छोटी बात लिखना आगे मददगार रहेगा।",
    },
    Okay: {
      en: "Checking in on an okay day matters too. A glass of water or a short reflection keeps your pace gentle.",
      hinglish: "Okay din par bhi ruk kar check-in karna achhi aadat hai. Ek gilaas paani ya chhota reflection aapka pace gentle rakhega.",
      hi: "सामान्य दिन पर भी खुद का हाल पूछना अच्छी आदत है। थोड़ा पानी पिएँ या एक छोटा चिंतन लिखें।",
    },
    Stressed: {
      en: "Thank you for noticing the stress early. Three slow 4-4-6 breaths help signal safety to your nervous system.",
      hinglish: "Stress ko notice karne ke liye shukriya. 3 dheemi 4-4-6 breaths aapki body ko relax hone ka signal deti hain.",
      hi: "तनाव को पहचानने के लिए धन्यवाद। तीन धीमी 4-4-6 साँसें शरीर को शांत होने में मदद करती हैं।",
    },
    Low: {
      en: "Low days feel heavy, and you don't have to fix everything today. Consider sending a simple hello to someone you trust.",
      hinglish: "Low days bhaari lag sakte hain—aaj sab kuch solve karna zaroori nahi. Kisi trusted insaan ko ek chhota 'hi' bhejein.",
      hi: "उदास दिन भारी लग सकते हैं—आज सब कुछ सुलझाना ज़रूरी नहीं है। किसी भरोसेमंद व्यक्ति को एक छोटा संदेश भेजें।",
    },
    Overwhelmed: {
      en: "When everything feels loud at once, shrink focus to the next 2 minutes with the 5-4-3-2-1 grounding reset.",
      hinglish: "Jab sab kuch ek saath zyada lage, toh agle 2 minute ke liye 5-4-3-2-1 grounding reset try karein.",
      hi: "जब सब कुछ एक साथ बहुत ज़्यादा लगे, तो अगले दो मिनट के लिए 5-4-3-2-1 ग्राउंडिंग अभ्यास आज़माएँ।",
    },
  };

  const rawSetItem = Storage.prototype.setItem;

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      rawSetItem.call(localStorage, key, JSON.stringify(val));
    } catch {
      // Ignore quota errors
    }
  }

  function todayKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isTodayIso(iso) {
    if (!iso) return false;
    const d = new Date(iso);
    return !Number.isNaN(d.getTime()) && todayKey(d) === todayKey();
  }

  function generateUuidV4() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  const uiSettings = {
    theme: "sage",
    fontScale: "normal",
    companionTone: "warm",
    checkinWindow: "evening",
    showQuote: true,
    enterToSend: true,
    ...readJson(UI_SETTINGS_KEY, {}),
  };

  // Apply saved theme & font scale immediately before paint
  document.documentElement.setAttribute("data-theme", uiSettings.theme || "sage");
  document.documentElement.setAttribute("data-font-scale", uiSettings.fontScale || "normal");

  const cloudState = {
    consentMoodsAndGoals: true,
    consentChat: false,
    clientId: null,
    ...readJson(CLOUD_PREFS_KEY, {}),
  };

  let goals = readJson(GOALS_KEY, []);
  let orbPauses = readJson(ORB_PAUSES_KEY, []);
  let suppressMoodSync = false;

  function saveUiSettings() {
    writeJson(UI_SETTINGS_KEY, uiSettings);
  }

  function saveCloudState() {
    writeJson(CLOUD_PREFS_KEY, {
      consentMoodsAndGoals: cloudState.consentMoodsAndGoals,
      consentChat: cloudState.consentChat,
      clientId: cloudState.clientId,
    });
  }

  function ensureClientId() {
    if (!cloudState.clientId) {
      cloudState.clientId = generateUuidV4();
      saveCloudState();
    }
    return cloudState.clientId;
  }

  function activeLang() {
    const sel = document.getElementById("globalLanguage");
    const val = sel ? sel.value : "auto";
    return val === "auto" ? "en" : val;
  }

  /* ------------------------------------------------------------------------
     1. Attach workspace header & companion tone preference to /api/chat
     ------------------------------------------------------------------------ */
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async function (input, init = {}) {
    const url = typeof input === "string" ? input : input?.url || "";

    if (url.endsWith("/api/chat") && init && init.method === "POST" && typeof init.body === "string") {
      const headers = new Headers(init.headers || {});
      if (cloudState.consentMoodsAndGoals || cloudState.consentChat) {
        headers.set("X-MindSathi-Client-Id", ensureClientId());
      }
      try {
        const bodyObj = JSON.parse(init.body);
        bodyObj.save_consent = Boolean(cloudState.consentChat);
        const tonePrefix = TONE_HINTS[uiSettings.companionTone] || "";
        if (tonePrefix && bodyObj.message && !bodyObj.message.startsWith("[Style preference:")) {
          bodyObj.message = `${tonePrefix}${bodyObj.message}`;
        }
        init = { ...init, headers, body: JSON.stringify(bodyObj) };
      } catch {
        init = { ...init, headers };
      }
    }

    return nativeFetch(input, init);
  };

  /* ------------------------------------------------------------------------
     2. Observe Storage Mutations for Mood Sync + Live Home Ritual Updates
     ------------------------------------------------------------------------ */
  Storage.prototype.setItem = function (key, value) {
    let prevMoods = [];
    if (this === localStorage && key === MOODS_KEY && !suppressMoodSync) {
      prevMoods = readJson(MOODS_KEY, []);
    }
    rawSetItem.call(this, key, value);

    if (this === localStorage && key === MOODS_KEY && !suppressMoodSync) {
      try {
        const nextMoods = JSON.parse(value) || [];
        handleMoodDelta(prevMoods, nextMoods);
      } catch {
        // Ignore parse error
      }
    }

    if (this === localStorage && (key === MOODS_KEY || key === JOURNAL_KEY || key === ACTIVITIES_KEY)) {
      setTimeout(renderHomeRitualAndMetrics, 0);
    }
  };

  async function handleMoodDelta(prevMoods, nextMoods) {
    if (nextMoods.length > prevMoods.length && nextMoods[0]) {
      const newest = nextMoods[0];
      renderCheckinSupportBanner(newest);
      if (cloudState.consentMoodsAndGoals) {
        try {
          await nativeFetch("/api/moods", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-MindSathi-Client-Id": ensureClientId(),
            },
            body: JSON.stringify({
              id: newest.id,
              mood: newest.mood,
              note: newest.note || "",
              created_at: newest.createdAt,
              consent: true,
            }),
          });
        } catch {
          // Offline fallback preserved
        }
      }
    } else if (nextMoods.length < prevMoods.length && cloudState.consentMoodsAndGoals && cloudState.clientId) {
      const nextIds = new Set(nextMoods.map((m) => m.id));
      const removed = prevMoods.filter((m) => !nextIds.has(m.id));
      for (const item of removed) {
        nativeFetch(`/api/moods/${encodeURIComponent(item.id)}`, {
          method: "DELETE",
          headers: { "X-MindSathi-Client-Id": cloudState.clientId },
        }).catch(() => {});
      }
    }
  }

  /* ------------------------------------------------------------------------
     3. Home UX Upgrades (1: Quick Chat Bar, 2: Calm Orb, 3: 3-Step Plan)
     ------------------------------------------------------------------------ */
  let heroOrbTimer = null;
  let heroOrbRunning = false;

  function initHomeHeroQuickChat() {
    const form = document.getElementById("homeQuickChatForm");
    const input = document.getElementById("homeQuickChatInput");
    if (!form || !input) return;

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      document.querySelector('[data-nav="companion"]')?.click();
      const chatInput = document.getElementById("chatInput");
      const chatForm = document.getElementById("chatForm");
      if (!chatInput) return;

      if (text) {
        input.value = "";
        chatInput.value = text;
        chatInput.dispatchEvent(new Event("input"));
        if (chatForm && typeof chatForm.requestSubmit === "function") {
          chatForm.requestSubmit();
        } else {
          document.getElementById("chatSendBtn")?.click();
        }
      } else {
        chatInput.focus();
      }
    });
  }

  function startOrToggleHeroCalmOrb() {
    const btn = document.getElementById("heroCalmOrbBtn");
    const phaseEl = document.getElementById("heroOrbPhase");
    const subEl = document.getElementById("heroOrbSub");
    const badgeEl = document.getElementById("heroOrbCycleBadge");
    const quoteEl = document.getElementById("heroOrbQuote");
    if (!btn || !phaseEl || !subEl || !badgeEl) return;

    const phases = [
      { label: "Inhale", cls: "phase-inhale", seconds: 4 },
      { label: "Hold", cls: "phase-hold", seconds: 4 },
      { label: "Exhale", cls: "phase-exhale", seconds: 6 },
    ];

    function stopOrb(completed = false) {
      clearInterval(heroOrbTimer);
      heroOrbTimer = null;
      heroOrbRunning = false;
      btn.classList.remove("phase-inhale", "phase-hold", "phase-exhale");
      btn.setAttribute("aria-pressed", "false");

      if (completed) {
        phaseEl.textContent = "Paused & steady";
        subEl.textContent = "Tap anytime";
        badgeEl.textContent = "3 / 3 complete ✨";
        if (quoteEl) {
          quoteEl.textContent = "“Nice pause—unclench your jaw and let your shoulders drop.”";
        }
        orbPauses.unshift({ id: `orb-${Date.now()}`, createdAt: new Date().toISOString() });
        writeJson(ORB_PAUSES_KEY, orbPauses);
        renderHomeRitualAndMetrics();
      } else {
        phaseEl.textContent = "Tap to breathe";
        subEl.textContent = "4 · 4 · 6 pace";
        badgeEl.textContent = "3 slow breaths";
      }
    }

    if (heroOrbRunning) {
      stopOrb(false);
      return;
    }

    heroOrbRunning = true;
    btn.setAttribute("aria-pressed", "true");
    let phaseIdx = 0;
    let secLeft = phases[0].seconds;
    let breathNum = 1;

    function paintTick() {
      const cur = phases[phaseIdx];
      btn.classList.remove("phase-inhale", "phase-hold", "phase-exhale");
      btn.classList.add(cur.cls);
      phaseEl.textContent = cur.label;
      subEl.textContent = `${secLeft}s • tap to pause`;
      badgeEl.textContent = `Breath ${breathNum} of 3`;
    }

    paintTick();
    heroOrbTimer = setInterval(() => {
      secLeft -= 1;
      if (secLeft <= 0) {
        phaseIdx += 1;
        if (phaseIdx >= phases.length) {
          if (breathNum >= 3) {
            stopOrb(true);
            return;
          }
          breathNum += 1;
          phaseIdx = 0;
        }
        secLeft = phases[phaseIdx].seconds;
      }
      paintTick();
    }, 1000);
  }

  function initHomeCalmOrb() {
    const btn = document.getElementById("heroCalmOrbBtn");
    if (!btn) return;
    btn.addEventListener("click", startOrToggleHeroCalmOrb);
  }

  function pulseElement(el) {
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("card-pulse-focus");
    setTimeout(() => el.classList.remove("card-pulse-focus"), 1500);
  }

  function initHomeGentlePlanActions() {
    document.getElementById("planStepMood")?.addEventListener("click", () => {
      const moodCard = document.querySelector(".card-mood-checkin");
      pulseElement(moodCard);
      moodCard?.querySelector("[data-mood]")?.focus();
    });

    document.getElementById("planStepGoal")?.addEventListener("click", () => {
      document.querySelector('[data-nav="activities"]')?.click();
      setTimeout(() => {
        pulseElement(document.getElementById("activity-goals"));
        document.getElementById("goalTitleInput")?.focus();
      }, 60);
    });

    document.getElementById("planStepPause")?.addEventListener("click", () => {
      const heroVisual = document.getElementById("heroCalmVisual");
      if (heroVisual && !heroVisual.hidden) {
        pulseElement(heroVisual);
        if (!heroOrbRunning) startOrToggleHeroCalmOrb();
      } else {
        document.querySelector('[data-nav="activities"]')?.click();
      }
    });
  }

  function renderHomeRitualAndMetrics() {
    const moods = readJson(MOODS_KEY, []);
    const journal = readJson(JOURNAL_KEY, []);
    const activities = readJson(ACTIVITIES_KEY, []);

    const todayMoods = moods.filter((m) => isTodayIso(m.createdAt));
    const todayJournal = journal.filter((j) => isTodayIso(j.createdAt));
    const todayActs = activities.filter((a) => isTodayIso(a.createdAt));
    const todayOrb = orbPauses.filter((o) => isTodayIso(o.createdAt));

    // Keep Home summary's Wellness Steps count inclusive of Hero Calm Orb pauses
    const summaryActEl = document.getElementById("summaryActivitiesCount");
    if (summaryActEl) {
      summaryActEl.textContent = String(todayActs.length + todayOrb.length);
    }

    const step1Done = todayMoods.length > 0;
    const todayGoals = goals.filter((g) => isTodayIso(g.created_at) || isTodayIso(g.completed_at));
    const completedGoalsToday = goals.filter((g) => g.completed && (isTodayIso(g.completed_at) || isTodayIso(g.created_at)));
    const step2Done = todayGoals.length > 0 || completedGoalsToday.length > 0;
    const step3Done = todayActs.length + todayOrb.length + todayJournal.length > 0;

    const doneTotal = [step1Done, step2Done, step3Done].filter(Boolean).length;

    const subEl = document.getElementById("gentlePlanSub");
    if (subEl) {
      subEl.textContent =
        RHYTHM_SUBTITLES[uiSettings.checkinWindow] ||
        "No pressure or streaks—just gentle anchors at your own pace.";
    }

    const progText = document.getElementById("gentlePlanProgressText");
    const progHint = document.getElementById("gentlePlanProgressHint");
    const ringFill = document.getElementById("gentlePlanRingFill");

    if (progText) progText.textContent = doneTotal === 3 ? "All 3 done ✨" : `${doneTotal} of 3`;
    if (progHint) progHint.textContent = doneTotal === 3 ? "gentle rhythm complete" : "steps today";
    if (ringFill) {
      const circumference = 113.1;
      ringFill.style.strokeDashoffset = String((circumference * (1 - doneTotal / 3)).toFixed(1));
    }

    const paintStep = (tileId, checkId, metaId, ctaId, num, isDone, doneMeta, todoMeta, doneCta, todoCta) => {
      const tile = document.getElementById(tileId);
      const chk = document.getElementById(checkId);
      const meta = document.getElementById(metaId);
      const cta = document.getElementById(ctaId);
      if (!tile || !chk || !meta || !cta) return;
      tile.classList.toggle("done", isDone);
      chk.textContent = isDone ? "✓" : String(num);
      meta.textContent = isDone ? doneMeta : todoMeta;
      cta.textContent = isDone ? doneCta : todoCta;
    };

    paintStep(
      "planStepMood",
      "planStepMoodCheck",
      "planStepMoodMeta",
      "planStepMoodCta",
      1,
      step1Done,
      `Checked in as ${todayMoods[0]?.mood || "today"}`,
      "Tap a mood check-in below",
      "Done",
      "Check in →"
    );

    paintStep(
      "planStepGoal",
      "planStepGoalCheck",
      "planStepGoalMeta",
      "planStepGoalCta",
      2,
      step2Done,
      completedGoalsToday.length > 0 ? `${completedGoalsToday.length} goal completed` : `${todayGoals[0]?.title || "Goal set for today"}`,
      "Choose a gentle doable goal",
      "Open",
      "Pick step →"
    );

    paintStep(
      "planStepPause",
      "planStepPauseCheck",
      "planStepPauseMeta",
      "planStepPauseCta",
      3,
      step3Done,
      todayJournal.length > 0 ? "Reflection saved today" : "Calm pause completed",
      "Breathe, ground, or jot a reflection",
      "Again",
      "Breathe →"
    );
  }

  /* ------------------------------------------------------------------------
     4. Clean Welcome Greeting & Appearance / Theme Controls
     ------------------------------------------------------------------------ */
  function normalizeWelcomeBubble() {
    const firstBubble = document.querySelector("#chatMessages .msg-row.bot .msg-bubble");
    if (firstBubble && firstBubble.textContent.includes("Hindi, English, or Hinglish")) {
      firstBubble.textContent = CLEAN_WELCOME_GREETING;
    }
  }

  function applyVisualSettings() {
    document.documentElement.setAttribute("data-theme", uiSettings.theme || "sage");
    document.documentElement.setAttribute("data-font-scale", uiSettings.fontScale || "normal");

    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      const isMatch = btn.dataset.themeChoice === uiSettings.theme;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-checked", isMatch ? "true" : "false");
    });

    document.querySelectorAll("[data-font-scale]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.fontScale === uiSettings.fontScale);
    });

    const quoteCard = document.querySelector(".hero-visual");
    if (quoteCard) {
      quoteCard.hidden = !uiSettings.showQuote;
    }

    const toneSel = document.getElementById("settingsCompanionTone");
    if (toneSel) toneSel.value = uiSettings.companionTone || "warm";

    const winSel = document.getElementById("settingsCheckinWindow");
    if (winSel) winSel.value = uiSettings.checkinWindow || "evening";

    const quoteChk = document.getElementById("settingsShowQuote");
    if (quoteChk) quoteChk.checked = Boolean(uiSettings.showQuote);

    const enterChk = document.getElementById("settingsEnterToSend");
    if (enterChk) enterChk.checked = Boolean(uiSettings.enterToSend);

    renderHomeRitualAndMetrics();
  }

  function initThemeAndGeneralSettings() {
    document.querySelectorAll("[data-theme-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiSettings.theme = btn.dataset.themeChoice;
        saveUiSettings();
        applyVisualSettings();
      });
    });

    document.querySelectorAll("[data-font-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        uiSettings.fontScale = btn.dataset.fontScale;
        saveUiSettings();
        applyVisualSettings();
      });
    });

    const motionToggle = document.getElementById("settingsReducedMotion");
    if (motionToggle) {
      motionToggle.addEventListener("change", () => {
        document.body.classList.toggle("reduce-motion", motionToggle.checked);
      });
    }

    document.getElementById("settingsCompanionTone")?.addEventListener("change", (e) => {
      uiSettings.companionTone = e.target.value;
      saveUiSettings();
    });

    document.getElementById("settingsCheckinWindow")?.addEventListener("change", (e) => {
      uiSettings.checkinWindow = e.target.value;
      saveUiSettings();
      renderHomeRitualAndMetrics();
    });

    document.getElementById("settingsShowQuote")?.addEventListener("change", (e) => {
      uiSettings.showQuote = e.target.checked;
      saveUiSettings();
      applyVisualSettings();
    });

    document.getElementById("settingsEnterToSend")?.addEventListener("change", (e) => {
      uiSettings.enterToSend = e.target.checked;
      saveUiSettings();
    });

    const chatInput = document.getElementById("chatInput");
    if (chatInput) {
      chatInput.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "Enter" && !e.shiftKey && !uiSettings.enterToSend) {
            e.stopImmediatePropagation();
          }
        },
        true
      );
    }

    applyVisualSettings();
  }

  /* ------------------------------------------------------------------------
     5. Mood Check-In Supportive Response & Personal Reflection Button
     ------------------------------------------------------------------------ */
  function renderCheckinSupportBanner(entry) {
    const moodCard = document.querySelector(".card-mood-checkin");
    if (!moodCard) return;

    let box = document.getElementById("checkinSupportBox");
    if (!box) {
      box = document.createElement("div");
      box.id = "checkinSupportBox";
      box.className = "checkin-support-box";
      box.setAttribute("aria-live", "polite");
      moodCard.appendChild(box);
    }

    const lang = activeLang();
    const bucket = CURATED_CHECKIN_FEEDBACK[entry.mood] || CURATED_CHECKIN_FEEDBACK.Okay;
    const msg = bucket[lang] || bucket.en;

    box.innerHTML = "";
    const p = document.createElement("p");
    p.className = "checkin-support-text";
    p.id = "checkinSupportText";
    p.textContent = msg;

    const actions = document.createElement("div");
    actions.className = "checkin-support-actions";

    const aiBtn = document.createElement("button");
    aiBtn.type = "button";
    aiBtn.className = "btn btn-secondary btn-sm";
    aiBtn.textContent = "✨ Personalize this reflection";
    aiBtn.addEventListener("click", async () => {
      aiBtn.disabled = true;
      aiBtn.textContent = "Reflecting…";
      try {
        const headers = { "Content-Type": "application/json" };
        if (cloudState.clientId) headers["X-MindSathi-Client-Id"] = cloudState.clientId;
        const res = await nativeFetch("/api/checkin-insight", {
          method: "POST",
          headers,
          body: JSON.stringify({
            mood: entry.mood,
            note: entry.note || "",
            language: document.getElementById("globalLanguage")?.value || "auto",
          }),
        });
        if (res.ok) {
          const data = await res.json();
          p.textContent = data.encouragement;
          aiBtn.textContent = "Updated for you";
          return;
        }
      } catch {
        // Keep curated text
      }
      aiBtn.disabled = false;
      aiBtn.textContent = "✨ Personalize this reflection";
    });

    actions.appendChild(aiBtn);
    box.append(p, actions);
  }

  /* ------------------------------------------------------------------------
     6. Interactive Small Wellbeing Goals
     ------------------------------------------------------------------------ */
  function injectGoalsActivityAndQuickAction() {
    const grid = document.querySelector(".activities-grid");
    if (grid && !document.getElementById("activity-goals")) {
      const card = document.createElement("article");
      card.className = "card activity-card activity-goals";
      card.id = "activity-goals";
      card.innerHTML = `
        <div class="activity-head">
          <span class="activity-pill pill-teal">Micro-Steps</span>
          <h2>Small Wellbeing Goals</h2>
          <p>Tiny, pressure-free actions build steady momentum—pick a suggestion or add your own.</p>
        </div>
        <div class="goals-preset-bar" aria-label="Suggested small wellbeing goals">
          <button type="button" class="chip-btn" data-goal-preset="Drink a glass of water & unclench shoulders (2m)" data-goal-cat="rest">+ Sip water &amp; relax</button>
          <button type="button" class="chip-btn" data-goal-preset="Take a 5-minute screen-free window or walk break" data-goal-cat="movement">+ 5m screen break</button>
          <button type="button" class="chip-btn" data-goal-preset="Send a warm hello to a trusted friend or family member" data-goal-cat="connection">+ Check in with a friend</button>
          <button type="button" class="chip-btn" data-goal-preset="Finish just 1 small, manageable task calmly" data-goal-cat="focus">+ 1 gentle focus step</button>
        </div>
        <form id="wellbeingGoalForm" class="goal-compose-form">
          <label class="sr-only" for="goalTitleInput">Add a small wellbeing goal</label>
          <input type="text" id="goalTitleInput" class="text-input" maxlength="140" placeholder="Add a small doable step for today…" required>
          <select id="goalCategorySelect" class="select-input" aria-label="Goal category">
            <option value="mindfulness">Mindfulness</option>
            <option value="rest">Rest</option>
            <option value="connection">Connection</option>
            <option value="movement">Movement</option>
            <option value="focus">Focus</option>
          </select>
          <button type="submit" class="btn btn-primary btn-sm">Add goal</button>
        </form>
        <ul class="goals-list" id="wellbeingGoalsList" aria-live="polite"></ul>
        <div class="breathing-stats">
          <span id="goalsProgressLabel">0 of 0 goals completed</span>
          <button type="button" class="icon-text-btn" id="goalsAskAiBtn">Plan a small step together →</button>
        </div>
      `;
      grid.appendChild(card);

      card.querySelectorAll("[data-goal-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
          addGoal(btn.dataset.goalPreset, btn.dataset.goalCat || "mindfulness");
        });
      });

      document.getElementById("wellbeingGoalForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("goalTitleInput");
        const cat = document.getElementById("goalCategorySelect").value;
        if (input.value.trim()) {
          addGoal(input.value.trim(), cat);
          input.value = "";
        }
      });

      document.getElementById("goalsAskAiBtn").addEventListener("click", () => {
        document.querySelector('[data-nav="companion"]')?.click();
        const chatInput = document.getElementById("chatInput");
        if (chatInput) {
          chatInput.value = "Can you suggest 2 tiny, zero-pressure wellbeing steps I can do in the next 10 minutes?";
          chatInput.dispatchEvent(new Event("input"));
          chatInput.focus();
        }
      });
    }

    const qaGrid = document.querySelector(".quick-actions-grid");
    if (qaGrid && !document.getElementById("qaSmallGoals")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-action-card qa-teal";
      btn.id = "qaSmallGoals";
      btn.innerHTML = `
        <div class="qa-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
          </svg>
        </div>
        <div class="qa-text">
          <h3>Small Wellbeing Goals</h3>
          <p>Pick or check off one gentle, doable micro-step</p>
        </div>
        <span class="qa-arrow" aria-hidden="true">→</span>
      `;
      btn.addEventListener("click", () => {
        document.querySelector('[data-nav="activities"]')?.click();
        setTimeout(() => {
          document.getElementById("activity-goals")?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
      });
      qaGrid.appendChild(btn);
    }

    renderGoals();
  }

  async function addGoal(title, category = "mindfulness") {
    const item = {
      id: `goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      category,
      completed: false,
      created_at: new Date().toISOString(),
      completed_at: null,
    };
    goals.unshift(item);
    writeJson(GOALS_KEY, goals);
    renderGoals();
    renderHomeRitualAndMetrics();

    if (cloudState.consentMoodsAndGoals) {
      nativeFetch("/api/goals", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-MindSathi-Client-Id": ensureClientId(),
        },
        body: JSON.stringify({ ...item, consent: true }),
      }).catch(() => {});
    }
  }

  async function toggleGoal(id, completed) {
    const target = goals.find((g) => g.id === id);
    if (!target) return;
    target.completed = completed;
    target.completed_at = completed ? new Date().toISOString() : null;
    writeJson(GOALS_KEY, goals);
    renderGoals();
    renderHomeRitualAndMetrics();

    if (cloudState.consentMoodsAndGoals && cloudState.clientId) {
      nativeFetch(`/api/goals/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-MindSathi-Client-Id": cloudState.clientId,
        },
        body: JSON.stringify({ completed, consent: true }),
      }).catch(() => {});
    }
  }

  async function removeGoal(id) {
    goals = goals.filter((g) => g.id !== id);
    writeJson(GOALS_KEY, goals);
    renderGoals();
    renderHomeRitualAndMetrics();

    if (cloudState.consentMoodsAndGoals && cloudState.clientId) {
      nativeFetch(`/api/goals/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "X-MindSathi-Client-Id": cloudState.clientId },
      }).catch(() => {});
    }
  }

  function renderGoals() {
    const listEl = document.getElementById("wellbeingGoalsList");
    const progEl = document.getElementById("goalsProgressLabel");
    if (!listEl || !progEl) return;

    const doneCount = goals.filter((g) => g.completed).length;
    progEl.textContent = `${doneCount} of ${goals.length} goals completed`;
    listEl.innerHTML = "";

    if (goals.length === 0) {
      const li = document.createElement("li");
      li.className = "storage-hint";
      li.textContent = "No goals added yet. Tap a suggestion above or write one small step for today.";
      listEl.appendChild(li);
      return;
    }

    goals.forEach((g) => {
      const li = document.createElement("li");
      li.className = `goal-item-row ${g.completed ? "completed" : ""}`.trim();

      const label = document.createElement("label");
      label.className = "goal-check-label";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(g.completed);
      checkbox.addEventListener("change", () => toggleGoal(g.id, checkbox.checked));

      const span = document.createElement("span");
      span.className = "goal-title-text";
      span.textContent = g.title;

      label.append(checkbox, span);

      const badge = document.createElement("span");
      badge.className = "goal-cat-badge";
      badge.textContent = g.category || "step";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-text-btn delete";
      delBtn.textContent = "Remove";
      delBtn.addEventListener("click", () => removeGoal(g.id));

      li.append(label, badge, delBtn);
      listEl.appendChild(li);
    });
  }

  /* ------------------------------------------------------------------------
     7. Backup & Privacy Controls Wiring
     ------------------------------------------------------------------------ */
  function updatePrivacyCopyUI() {
    const homeHint = document.querySelector(".card-mood-checkin .storage-hint");
    if (homeHint) {
      homeHint.textContent = cloudState.consentMoodsAndGoals
        ? "Saved privately to your wellness space — delete anytime."
        : "Saved on this browser only — private to you.";
    }

    const bannerText = document.querySelector("#view-moods .persistence-banner span");
    if (bannerText) {
      bannerText.innerHTML = cloudState.consentMoodsAndGoals
        ? "<strong>Private mood timeline:</strong> Your check-ins are backed up privately so you don't lose track across refreshes."
        : "<strong>Browser-only mode:</strong> Check-ins are kept strictly on this browser until you turn on backup.";
    }

    const moodToggle = document.getElementById("inlineCloudConsentToggle");
    if (moodToggle) moodToggle.checked = Boolean(cloudState.consentMoodsAndGoals);
    const settingsMoodToggle = document.getElementById("settingsCloudMoodConsent");
    if (settingsMoodToggle) settingsMoodToggle.checked = Boolean(cloudState.consentMoodsAndGoals);
    const settingsChatToggle = document.getElementById("settingsCloudChatConsent");
    if (settingsChatToggle) settingsChatToggle.checked = Boolean(cloudState.consentChat);
  }

  async function syncFromCloud() {
    if (!cloudState.consentMoodsAndGoals && !cloudState.consentChat) return;
    const cid = ensureClientId();
    try {
      const res = await nativeFetch("/api/sync", {
        headers: { "X-MindSathi-Client-Id": cid },
      });
      if (!res.ok) return;
      const bundle = await res.json();

      if (cloudState.consentMoodsAndGoals) {
        const localMoods = readJson(MOODS_KEY, []);
        if (Array.isArray(bundle.moods) && bundle.moods.length > 0 && localMoods.length === 0) {
          suppressMoodSync = true;
          writeJson(
            MOODS_KEY,
            bundle.moods.map((m) => ({
              id: m.id,
              mood: m.mood,
              note: m.note || "",
              createdAt: m.created_at,
            }))
          );
          suppressMoodSync = false;
          window.location.reload();
          return;
        } else if (localMoods.length > 0 && Array.isArray(bundle.moods) && bundle.moods.length === 0) {
          for (const m of localMoods.slice(0, 25)) {
            await nativeFetch("/api/moods", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-MindSathi-Client-Id": cid },
              body: JSON.stringify({
                id: m.id,
                mood: m.mood,
                note: m.note || "",
                created_at: m.createdAt,
                consent: true,
              }),
            });
          }
        }

        if (Array.isArray(bundle.goals) && bundle.goals.length > 0 && goals.length === 0) {
          goals = bundle.goals;
          writeJson(GOALS_KEY, goals);
          renderGoals();
          renderHomeRitualAndMetrics();
        } else if (goals.length > 0 && Array.isArray(bundle.goals) && bundle.goals.length === 0) {
          for (const g of goals.slice(0, 25)) {
            await nativeFetch("/api/goals", {
              method: "POST",
              headers: { "Content-Type": "application/json", "X-MindSathi-Client-Id": cid },
              body: JSON.stringify({ ...g, consent: true }),
            });
          }
        }
      }
    } catch {
      // Graceful offline fallback
    }
  }

  function initBackupControls() {
    const moodBanner = document.querySelector("#view-moods .persistence-banner");
    if (moodBanner && !document.getElementById("inlineCloudConsentToggle")) {
      const wrap = document.createElement("div");
      wrap.className = "cloud-consent-banner-actions";
      wrap.innerHTML = `
        <label class="consent-pill-label">
          <input type="checkbox" id="inlineCloudConsentToggle">
          <span>Auto-save timeline</span>
        </label>
      `;
      moodBanner.appendChild(wrap);
      document.getElementById("inlineCloudConsentToggle").addEventListener("change", async (e) => {
        cloudState.consentMoodsAndGoals = e.target.checked;
        if (cloudState.consentMoodsAndGoals) ensureClientId();
        saveCloudState();
        updatePrivacyCopyUI();
        if (cloudState.consentMoodsAndGoals) await syncFromCloud();
      });
    }

    document.getElementById("settingsCloudMoodConsent")?.addEventListener("change", async (e) => {
      cloudState.consentMoodsAndGoals = e.target.checked;
      if (cloudState.consentMoodsAndGoals) ensureClientId();
      saveCloudState();
      updatePrivacyCopyUI();
      if (cloudState.consentMoodsAndGoals) await syncFromCloud();
    });

    document.getElementById("settingsCloudChatConsent")?.addEventListener("change", (e) => {
      cloudState.consentChat = e.target.checked;
      if (cloudState.consentChat) ensureClientId();
      saveCloudState();
      updatePrivacyCopyUI();
    });

    document.getElementById("exportWellnessJsonBtn")?.addEventListener("click", () => {
      const snapshot = {
        exported_at: new Date().toISOString(),
        app: "MindSathi AI",
        moods: readJson(MOODS_KEY, []),
        wellbeing_goals: goals,
        journal: readJson(JOURNAL_KEY, []),
        activities: readJson(ACTIVITIES_KEY, []),
        calm_orb_pauses: orbPauses,
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mindsathi-notes-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      const statusEl = document.getElementById("cloudActionStatus");
      if (statusEl) statusEl.textContent = "Downloaded.";
    });

    document.getElementById("clearLocalDataBtn")?.addEventListener("click", () => {
      if (cloudState.clientId) {
        nativeFetch("/api/user-data", {
          method: "DELETE",
          headers: { "X-MindSathi-Client-Id": cloudState.clientId },
        }).catch(() => {});
      }
      goals = [];
      orbPauses = [];
      writeJson(GOALS_KEY, []);
      writeJson(ORB_PAUSES_KEY, []);
      renderGoals();
      renderHomeRitualAndMetrics();
    });

    updatePrivacyCopyUI();
  }

  document.addEventListener("DOMContentLoaded", () => {
    normalizeWelcomeBubble();
    document.getElementById("clearChatBtn")?.addEventListener("click", () => {
      setTimeout(normalizeWelcomeBubble, 10);
    });
    initHomeHeroQuickChat();
    initHomeCalmOrb();
    initHomeGentlePlanActions();
    initThemeAndGeneralSettings();
    injectGoalsActivityAndQuickAction();
    initBackupControls();
    renderHomeRitualAndMetrics();
    syncFromCloud();
  });
})();
