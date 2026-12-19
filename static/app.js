(() => {
  "use strict";

  /* ========================================================================
     1. Constants & Domain Metadata
     ======================================================================== */

  const STORAGE_KEYS = {
    moods: "mindsathi_moods_v1",
    journal: "mindsathi_journal_v1",
    activities: "mindsathi_activities_v1",
    prefs: "mindsathi_prefs_v1",
  };

  const VIEW_TITLES = {
    home: "Home",
    companion: "AI Companion",
    moods: "Mood History",
    journal: "Personal Journal",
    activities: "Wellness Activities",
    community: "Community Support",
    settings: "Settings",
  };

  const MOOD_META = {
    Calm: { emoji: "🙂", score: 5, tone: "calm & steady" },
    Okay: { emoji: "😐", score: 4, tone: "neutral & balanced" },
    Stressed: { emoji: "😣", score: 2, tone: "tense or pressured" },
    Low: { emoji: "😔", score: 2, tone: "heavy or low-energy" },
    Overwhelmed: { emoji: "😵", score: 1, tone: "overloaded" },
  };

  const SUGGESTIONS_BY_MOOD = {
    default: {
      title: "Start with a 60-second check-in",
      body: "Choose how you feel today so MindSathi can suggest a grounding, breathing, or reflection step tailored to this moment.",
      cta: "Try 4-4-6 Breathing",
      action: () => navigateTo("activities"),
    },
    Calm: {
      title: "Anchor what is helping you feel steady",
      body: "When things feel calm, noting one small anchor in your journal helps you remember what supports your balance on busier days.",
      cta: "Write a calm note",
      action: () => navigateTo("journal"),
    },
    Okay: {
      title: "Take a gentle midday pause",
      body: "Even on an okay day, a brief daily reflection or short chat can keep stress from quietly piling up.",
      cta: "Open Daily Reflection",
      action: () => navigateTo("activities"),
    },
    Stressed: {
      title: "Slow down with 4-4-6 breathing",
      body: "Longer exhales signal your nervous system that it is safe to soften. Two minutes of paced breathing can create room to think clearly.",
      cta: "Start Guided Breathing",
      action: () => navigateTo("activities"),
    },
    Low: {
      title: "You don't have to carry a low day alone",
      body: "Consider talking through what feels heavy with MindSathi, or sending a simple hello to someone you trust.",
      cta: "Talk with MindSathi",
      action: () => navigateTo("companion"),
    },
    Overwhelmed: {
      title: "Return to your senses with 5-4-3-2-1",
      body: "When everything feels too loud at once, a 5-step sensory grounding reset brings attention gently back to what is right in front of you.",
      cta: "Start Grounding Exercise",
      action: () => navigateTo("activities"),
    },
  };

  const OUTREACH_TEMPLATES = {
    en: "Hey, I've had a heavy day and don't necessarily need advice—just wanted to talk or sit on a quick call for a few minutes if you're free.",
    hinglish: "Hey, aaj thoda heavy aur stressed feel ho raha hai. Solutions ki zaroorat nahi hai, bas 5 minute baat karne ka man tha agar tum free ho.",
    hi: "नमस्ते, आज मन थोड़ा भारी और थका हुआ लग रहा है। मुझे किसी सलाह की ज़रूरत नहीं है, बस अगर आप फ्री हों तो कुछ देर बात करना चाहता/चाहती हूँ।",
  };

  /* ========================================================================
     2. Local Storage Adapter (Designed for future backend API replacement)
     ======================================================================== */

  const Store = {
    read(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch {
        return fallback;
      }
    },
    write(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore storage quota errors gracefully
      }
    },
    clearAll() {
      Object.values(STORAGE_KEYS).forEach((k) => {
        try {
          localStorage.removeItem(k);
        } catch {
          // Ignore
        }
      });
    },
  };

  /* ========================================================================
     3. Application State
     ======================================================================== */

  const state = {
    currentView: "home",
    selectedHomeMood: null,
    selectedPageMood: null,
    activeMood: null,
    chatHistory: [],
    isChatSending: false,
    moods: Store.read(STORAGE_KEYS.moods, []),
    journal: Store.read(STORAGE_KEYS.journal, []),
    activities: Store.read(STORAGE_KEYS.activities, []),
    prefs: {
      name: "",
      language: "auto",
      reduceMotion: false,
      ...Store.read(STORAGE_KEYS.prefs, {}),
    },
  };

  /* ========================================================================
     4. Helpers
     ======================================================================== */

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  function todayDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function formatDateTime(iso) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  }

  function formatTimeOnly(date = new Date()) {
    try {
      return new Intl.DateTimeFormat(undefined, {
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
    } catch {
      return "";
    }
  }

  let toastTimer = null;
  function showToast(message) {
    const el = $("#appToast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3000);
  }

  function createEmptyState(icon, title, description, buttonLabel, onAction) {
    const wrap = document.createElement("div");
    wrap.className = "empty-state";

    const iconEl = document.createElement("span");
    iconEl.className = "empty-state-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.textContent = icon;

    const h3 = document.createElement("h3");
    h3.textContent = title;

    const p = document.createElement("p");
    p.textContent = description;

    wrap.append(iconEl, h3, p);

    if (buttonLabel && typeof onAction === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn btn-secondary btn-sm";
      btn.textContent = buttonLabel;
      btn.addEventListener("click", onAction);
      wrap.appendChild(btn);
    }
    return wrap;
  }

  /* ========================================================================
     5. Navigation & Mobile Sidebar Drawer
     ======================================================================== */

  function openMobileSidebar() {
    const sidebar = $("#sidebar");
    const backdrop = $("#sidebarBackdrop");
    const menuBtn = $("#mobileMenuBtn");
    sidebar.classList.add("open");
    backdrop.hidden = false;
    backdrop.classList.add("visible");
    menuBtn.setAttribute("aria-expanded", "true");
  }

  function closeMobileSidebar() {
    const sidebar = $("#sidebar");
    const backdrop = $("#sidebarBackdrop");
    const menuBtn = $("#mobileMenuBtn");
    sidebar.classList.remove("open");
    backdrop.classList.remove("visible");
    backdrop.hidden = true;
    menuBtn.setAttribute("aria-expanded", "false");
  }

  function navigateTo(viewName) {
    if (!VIEW_TITLES[viewName]) viewName = "home";
    state.currentView = viewName;

    $$(".view").forEach((section) => {
      const isMatch = section.dataset.view === viewName;
      section.hidden = !isMatch;
      section.classList.toggle("active", isMatch);
    });

    $$(".sidebar-nav .nav-item").forEach((btn) => {
      const isMatch = btn.dataset.nav === viewName;
      btn.classList.toggle("active", isMatch);
      if (isMatch) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
    });

    $("#topbarPageTitle").textContent = VIEW_TITLES[viewName];

    if (window.location.hash !== `#${viewName}`) {
      history.replaceState(null, "", `#${viewName}`);
    }

    closeMobileSidebar();
    window.scrollTo({ top: 0, behavior: "auto" });

    if (viewName === "companion") {
      setTimeout(() => $("#chatInput")?.focus(), 40);
    }
    if (viewName === "community" && !$("#resourcesContent").dataset.loaded) {
      fetchResources();
    }
  }

  function initNavigation() {
    $$("[data-nav]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        navigateTo(el.dataset.nav);
      });
    });

    $$("[data-nav-trigger]").forEach((el) => {
      el.addEventListener("click", () => navigateTo(el.dataset.navTrigger));
    });

    $("#mobileMenuBtn").addEventListener("click", openMobileSidebar);
    $("#sidebarClose").addEventListener("click", closeMobileSidebar);
    $("#sidebarBackdrop").addEventListener("click", closeMobileSidebar);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeMobileSidebar();
      }
    });

    const initialHash = window.location.hash.replace("#", "");
    navigateTo(VIEW_TITLES[initialHash] ? initialHash : "home");
  }

  /* ========================================================================
     6. Greeting, Preferences & Language Sync
     ======================================================================== */

  function updateGreeting() {
    const hour = new Date().getHours();
    let base = "Good evening";
    if (hour >= 5 && hour < 12) base = "Good morning";
    else if (hour >= 12 && hour < 17) base = "Good afternoon";

    const name = state.prefs.name.trim();
    $("#homeGreeting").textContent = name ? `${base}, ${name}` : `${base}, friend`;
  }

  function syncLanguageUI(lang) {
    state.prefs.language = lang;
    Store.write(STORAGE_KEYS.prefs, state.prefs);
    $("#globalLanguage").value = lang;
    $("#chatLanguage").value = lang;
    $("#settingsLanguage").value = lang;
  }

  function applyPreferences() {
    document.body.classList.toggle("reduce-motion", Boolean(state.prefs.reduceMotion));
    $("#settingsName").value = state.prefs.name || "";
    $("#settingsReducedMotion").checked = Boolean(state.prefs.reduceMotion);
    syncLanguageUI(state.prefs.language || "auto");
    updateGreeting();
  }

  /* ========================================================================
     7. Backend Health & Resources Integration
     ======================================================================== */

  async function checkBackendHealth() {
    const pill = $("#backendStatusPill");
    const text = $("#backendStatusText");
    const svcVal = $("#healthServiceVal");
    const statusVal = $("#healthStatusVal");
    const geminiVal = $("#healthGeminiVal");

    pill.classList.remove("online", "warn", "offline");

    try {
      const res = await fetch("/health");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      svcVal.textContent = data.service || "MindSathi AI";
      statusVal.textContent = data.status === "ok" ? "Connected (ok)" : String(data.status);

      if (data.gemini_configured) {
        pill.classList.add("online");
        text.textContent = "Gemini AI ready";
        geminiVal.textContent = "Yes (configured)";
      } else {
        pill.classList.add("warn");
        text.textContent = "Gemini key missing";
        geminiVal.textContent = "No (.env GEMINI_API_KEY missing)";
      }
    } catch {
      pill.classList.add("offline");
      text.textContent = "Backend unreachable";
      svcVal.textContent = "Unavailable";
      statusVal.textContent = "Offline";
      geminiVal.textContent = "Unknown";
    }
  }

  async function fetchResources() {
    const container = $("#resourcesContent");
    container.innerHTML = `<p class="muted">Loading guidance from server…</p>`;

    try {
      const res = await fetch("/api/resources");
      if (!res.ok) throw new Error("Failed to load resources");
      const data = await res.json();

      container.innerHTML = "";
      const notice = document.createElement("div");
      notice.className = "resource-notice";
      notice.textContent = data.message || "Verified local directory is not yet connected.";
      container.appendChild(notice);

      if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
        const list = document.createElement("ul");
        list.className = "resource-list";
        data.suggestions.forEach((item) => {
          const li = document.createElement("li");
          li.textContent = item;
          list.appendChild(li);
        });
        container.appendChild(list);
      }
      container.dataset.loaded = "1";
    } catch {
      container.innerHTML = "";
      const fallback = document.createElement("div");
      fallback.className = "resource-notice";
      fallback.textContent =
        "Could not reach /api/resources right now. If you need support, please speak with a trusted person or a qualified mental health professional in your area.";
      container.appendChild(fallback);
    }
  }

  /* ========================================================================
     8. Dashboard, Mood Check-in & Mood History
     ======================================================================== */

  function refreshActiveMoodFromToday() {
    const todayKey = todayDateKey();
    const todayMoods = state.moods.filter((m) => todayDateKey(new Date(m.createdAt)) === todayKey);
    if (todayMoods.length > 0) {
      state.activeMood = todayMoods[0].mood;
    }
  }

  function updateMoodContextUI() {
    const active = state.activeMood;
    const pill = $("#activeMoodPill");
    const pillText = $("#activeMoodPillText");
    const chatLabel = $("#chatMoodContextLabel");

    if (active && MOOD_META[active]) {
      pill.hidden = false;
      pillText.textContent = `${MOOD_META[active].emoji} ${active}`;
      chatLabel.textContent = `Mood context: ${MOOD_META[active].emoji} ${active}`;
    } else {
      pill.hidden = true;
      chatLabel.textContent = "No mood tag selected";
    }

    // Update personalized daily suggestion card
    const suggestion = SUGGESTIONS_BY_MOOD[active] || SUGGESTIONS_BY_MOOD.default;
    $("#suggestionTitle").textContent = suggestion.title;
    $("#suggestionBody").textContent = suggestion.body;
    const btn = $("#suggestionActionBtn");
    btn.textContent = suggestion.cta;
    btn.onclick = suggestion.action;
  }

  function renderDashboardSummary() {
    const todayKey = todayDateKey();
    const todayMoods = state.moods.filter((m) => todayDateKey(new Date(m.createdAt)) === todayKey);
    const todayJournal = state.journal.filter((j) => todayDateKey(new Date(j.createdAt)) === todayKey);
    const todayActivities = state.activities.filter((a) => todayDateKey(new Date(a.createdAt)) === todayKey);

    const latestTodayMood = todayMoods[0];
    if (latestTodayMood && MOOD_META[latestTodayMood.mood]) {
      $("#summaryMoodValue").textContent = `${MOOD_META[latestTodayMood.mood].emoji} ${latestTodayMood.mood}`;
      $("#summaryMoodMeta").textContent = `Logged at ${formatTimeOnly(new Date(latestTodayMood.createdAt))}`;
      $("#todayMoodStatusBadge").textContent = `Today: ${latestTodayMood.mood}`;
    } else if (state.activeMood && MOOD_META[state.activeMood]) {
      $("#summaryMoodValue").textContent = `${MOOD_META[state.activeMood].emoji} ${state.activeMood}`;
      $("#summaryMoodMeta").textContent = "Selected for chat";
      $("#todayMoodStatusBadge").textContent = "Ready to log";
    } else {
      $("#summaryMoodValue").textContent = "—";
      $("#summaryMoodMeta").textContent = "Not checked in yet";
      $("#todayMoodStatusBadge").textContent = "No check-in today";
    }

    $("#summaryCheckinsCount").textContent = String(todayMoods.length);
    $("#summaryActivitiesCount").textContent = String(todayActivities.length);
    $("#summaryJournalCount").textContent = String(todayJournal.length);
  }

  function addMoodCheckin(mood, note = "") {
    if (!mood || !MOOD_META[mood]) return;
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mood,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    state.moods.unshift(entry);
    Store.write(STORAGE_KEYS.moods, state.moods);
    state.activeMood = mood;

    updateMoodContextUI();
    renderDashboardSummary();
    renderMoodHistoryView();
    showToast(`Logged mood check-in: ${MOOD_META[mood].emoji} ${mood}`);
  }

  function deleteMoodCheckin(id) {
    state.moods = state.moods.filter((m) => m.id !== id);
    Store.write(STORAGE_KEYS.moods, state.moods);
    state.activeMood = null;
    state.selectedHomeMood = null;
    $$("[data-mood]").forEach((b) => b.classList.remove("selected"));
    refreshActiveMoodFromToday();
    updateMoodContextUI();
    renderDashboardSummary();
    renderMoodHistoryView();
  }

  function renderMoodHistoryView() {
    const chartContainer = $("#weeklyMoodChartContainer");
    const trendsContainer = $("#emotionalTrendsContainer");
    const listContainer = $("#moodHistoryList");
    const countLabel = $("#moodHistoryCountLabel");

    countLabel.textContent = `${state.moods.length} ${state.moods.length === 1 ? "check-in" : "check-ins"} recorded`;

    // 1. Weekly Mood Visualization
    chartContainer.innerHTML = "";
    if (state.moods.length === 0) {
      chartContainer.appendChild(
        createEmptyState(
          "🌱",
          "No mood check-ins yet",
          "Your 7-day emotional view will appear here as soon as you log your first real check-in. Nothing is fabricated.",
          "Log your first check-in",
          () => {
            $("#inlineMoodLogger").hidden = false;
          }
        )
      );
    } else {
      const chart = document.createElement("div");
      chart.className = "weekly-chart";
      chart.setAttribute("role", "img");
      chart.setAttribute("aria-label", "7-day mood check-in chart");

      const dayFormatter = new Intl.DateTimeFormat(undefined, { weekday: "short" });
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const key = todayDateKey(d);
        const dayEntries = state.moods.filter((m) => todayDateKey(new Date(m.createdAt)) === key);

        const col = document.createElement("div");
        col.className = "chart-day";

        const emojiEl = document.createElement("span");
        emojiEl.className = "chart-day-emoji";

        const wrap = document.createElement("div");
        wrap.className = "chart-bar-wrap";

        const fill = document.createElement("div");
        fill.className = "chart-bar-fill";

        if (dayEntries.length > 0) {
          const avgScore =
            dayEntries.reduce((acc, item) => acc + (MOOD_META[item.mood]?.score || 3), 0) / dayEntries.length;
          const pct = Math.round((avgScore / 5) * 100);
          fill.style.height = `${pct}%`;
          fill.title = `${dayEntries.length} check-in(s): ${dayEntries.map((e) => e.mood).join(", ")}`;
          emojiEl.textContent = MOOD_META[dayEntries[0].mood]?.emoji || "🙂";
        } else {
          fill.classList.add("empty");
          emojiEl.textContent = "·";
        }

        wrap.appendChild(fill);

        const label = document.createElement("span");
        label.className = "chart-day-label";
        label.textContent = i === 0 ? "Today" : dayFormatter.format(d);

        col.append(emojiEl, wrap, label);
        chart.appendChild(col);
      }
      chartContainer.appendChild(chart);
    }

    // 2. Emotional Trends
    trendsContainer.innerHTML = "";
    if (state.moods.length === 0) {
      trendsContainer.appendChild(
        createEmptyState(
          "✨",
          "Trends unlock with your check-ins",
          "Once you record a few moods, MindSathi summarizes your most common feelings and check-in rhythm here."
        )
      );
    } else {
      const counts = {};
      state.moods.forEach((m) => {
        counts[m.mood] = (counts[m.mood] || 0) + 1;
      });
      const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      const [topMood, topCount] = sorted[0];

      const latest = state.moods[0];
      const todayTotal = state.moods.filter((m) => todayDateKey(new Date(m.createdAt)) === todayDateKey()).length;

      const list = document.createElement("div");
      list.className = "trends-list";

      const stats = [
        ["Total logged check-ins", String(state.moods.length)],
        ["Today's check-ins", String(todayTotal)],
        ["Most frequent mood", `${MOOD_META[topMood]?.emoji || ""} ${topMood} (${topCount}×)`],
        ["Most recent state", `${MOOD_META[latest.mood]?.emoji || ""} ${latest.mood}`],
      ];

      stats.forEach(([label, val]) => {
        const row = document.createElement("div");
        row.className = "trend-stat";
        const s = document.createElement("span");
        s.textContent = label;
        const st = document.createElement("strong");
        st.textContent = val;
        row.append(s, st);
        list.appendChild(row);
      });
      trendsContainer.appendChild(list);
    }

    // 3. Mood History Cards
    listContainer.innerHTML = "";
    if (state.moods.length === 0) {
      listContainer.appendChild(
        createEmptyState(
          "🫧",
          "Timeline is empty",
          "Check in from Home or click “+ Log mood check-in” above whenever you want to track how you're feeling."
        )
      );
    } else {
      const grid = document.createElement("div");
      grid.className = "mood-history-items";

      state.moods.forEach((entry) => {
        const card = document.createElement("div");
        card.className = "mood-entry-card";

        const top = document.createElement("div");
        top.className = "mood-entry-top";

        const badge = document.createElement("span");
        badge.className = "mood-entry-badge";
        badge.textContent = `${MOOD_META[entry.mood]?.emoji || "🌿"} ${entry.mood}`;

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "icon-text-btn delete";
        delBtn.textContent = "Remove";
        delBtn.setAttribute("aria-label", `Remove ${entry.mood} check-in`);
        delBtn.addEventListener("click", () => deleteMoodCheckin(entry.id));

        top.append(badge, delBtn);

        const time = document.createElement("span");
        time.className = "mood-entry-time";
        time.textContent = formatDateTime(entry.createdAt);

        card.append(top, time);

        if (entry.note) {
          const note = document.createElement("p");
          note.className = "mood-entry-note";
          note.textContent = entry.note;
          card.appendChild(note);
        }

        grid.appendChild(card);
      });

      listContainer.appendChild(grid);
    }
  }

  function initMoodInteractions() {
    // Home mood selector
    $$("[data-mood]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("[data-mood]").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.selectedHomeMood = btn.dataset.mood;
        state.activeMood = btn.dataset.mood;
        updateMoodContextUI();
        renderDashboardSummary();
      });
    });

    $("#saveHomeMoodBtn").addEventListener("click", () => {
      if (!state.selectedHomeMood) {
        showToast("Tap a mood emoji first to log your check-in.");
        return;
      }
      const noteInput = $("#homeMoodNote");
      addMoodCheckin(state.selectedHomeMood, noteInput.value);
      noteInput.value = "";
    });

    // Mood page inline logger
    $("#moodsQuickAddBtn").addEventListener("click", () => {
      const logger = $("#inlineMoodLogger");
      logger.hidden = !logger.hidden;
    });

    $("#closeInlineMoodBtn").addEventListener("click", () => {
      $("#inlineMoodLogger").hidden = true;
    });

    $$("[data-page-mood]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("[data-page-mood]").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        state.selectedPageMood = btn.dataset.pageMood;
      });
    });

    $("#savePageMoodBtn").addEventListener("click", () => {
      if (!state.selectedPageMood) {
        showToast("Please select a mood first.");
        return;
      }
      const noteEl = $("#pageMoodNote");
      addMoodCheckin(state.selectedPageMood, noteEl.value);
      noteEl.value = "";
      $("#inlineMoodLogger").hidden = true;
    });
  }

  /* ========================================================================
     9. AI Companion Chat (Real FastAPI + Gemini API)
     ======================================================================== */

  function appendChatMessage(text, who = "bot", variant = "") {
    const messagesEl = $("#chatMessages");
    const row = document.createElement("div");
    row.className = `msg-row ${who} ${variant}`.trim();

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.textContent = text;

    const meta = document.createElement("span");
    meta.className = "msg-meta";
    meta.textContent = `${who === "user" ? "You" : "MindSathi AI"} • ${formatTimeOnly()}`;

    row.append(bubble, meta);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function appendTypingIndicator() {
    const messagesEl = $("#chatMessages");
    const row = document.createElement("div");
    row.className = "msg-row bot";

    const bubble = document.createElement("div");
    bubble.className = "typing-bubble";

    const dots = document.createElement("span");
    dots.className = "typing-dots";
    dots.setAttribute("aria-hidden", "true");
    dots.innerHTML = "<span></span><span></span><span></span>";

    const label = document.createElement("span");
    label.textContent = "MindSathi is reflecting…";

    bubble.append(dots, label);
    row.appendChild(bubble);
    messagesEl.appendChild(row);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return row;
  }

  function seedWelcomeChatMessage() {
    const messagesEl = $("#chatMessages");
    messagesEl.innerHTML = "";
    appendChatMessage(
      "Namaste 🌿 I'm MindSathi. You can write in Hindi, English, or Hinglish—whatever feels most natural today. What's on your mind?",
      "bot"
    );
  }

  async function sendChatMessage(rawText) {
    const text = rawText.trim();
    if (!text || state.isChatSending) return;

    const input = $("#chatInput");
    const sendBtn = $("#chatSendBtn");

    appendChatMessage(text, "user");
    input.value = "";
    $("#chatCharCount").textContent = "0 / 4000";

    state.isChatSending = true;
    sendBtn.disabled = true;
    const typingRow = appendTypingIndicator();

    try {
      const payload = {
        message: text,
        language: $("#chatLanguage").value || "auto",
        mood: state.activeMood || null,
        history: state.chatHistory.slice(-10),
      };

      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      typingRow.remove();

      if (!res.ok) {
        throw new Error(data.detail || `Server responded with ${res.status}`);
      }

      appendChatMessage(data.reply, "bot");
      state.chatHistory.push(
        { role: "user", content: text },
        { role: "assistant", content: data.reply }
      );
      state.chatHistory = state.chatHistory.slice(-12);

      if (data.safety_notice) {
        appendChatMessage(`Safety note: ${data.safety_notice}`, "bot", "safety");
      }
    } catch (err) {
      typingRow.remove();
      appendChatMessage(
        err.message || "Could not reach MindSathi backend right now. Please try again.",
        "bot",
        "error"
      );
    } finally {
      state.isChatSending = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  function openChatWithPrompt(promptText, autoSend = false) {
    navigateTo("companion");
    const input = $("#chatInput");
    input.value = promptText;
    $("#chatCharCount").textContent = `${promptText.length} / 4000`;
    if (autoSend) {
      sendChatMessage(promptText);
    } else {
      input.focus();
    }
  }

  function initChat() {
    seedWelcomeChatMessage();

    const form = $("#chatForm");
    const input = $("#chatInput");

    input.addEventListener("input", () => {
      $("#chatCharCount").textContent = `${input.value.length} / 4000`;
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      sendChatMessage(input.value);
    });

    $("#clearChatBtn").addEventListener("click", () => {
      state.chatHistory = [];
      seedWelcomeChatMessage();
      showToast("Conversation cleared.");
    });

    $$("[data-chat-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openChatWithPrompt(btn.dataset.chatPrompt, false);
      });
    });

    $$("[data-starter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openChatWithPrompt(btn.dataset.starter, false);
      });
    });
  }

  /* ========================================================================
     10. Personal Journal
     ======================================================================== */

  function saveJournalEntry(title, body, moodTag = "") {
    const cleanBody = body.trim();
    if (!cleanBody) return false;

    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim() || "Quiet reflection",
      body: cleanBody,
      mood: moodTag || state.activeMood || "",
      createdAt: new Date().toISOString(),
    };

    state.journal.unshift(entry);
    Store.write(STORAGE_KEYS.journal, state.journal);
    renderJournalList();
    renderDashboardSummary();
    showToast("Reflection saved in browser journal.");
    return true;
  }

  function deleteJournalEntry(id) {
    state.journal = state.journal.filter((j) => j.id !== id);
    Store.write(STORAGE_KEYS.journal, state.journal);
    renderJournalList();
    renderDashboardSummary();
  }

  function renderJournalList() {
    const listEl = $("#journalEntriesList");
    const countLabel = $("#journalCountLabel");
    const query = ($("#journalSearch").value || "").trim().toLowerCase();

    const filtered = query
      ? state.journal.filter(
          (j) =>
            j.title.toLowerCase().includes(query) ||
            j.body.toLowerCase().includes(query) ||
            (j.mood && j.mood.toLowerCase().includes(query))
        )
      : state.journal;

    countLabel.textContent = `${state.journal.length} ${state.journal.length === 1 ? "entry" : "entries"}`;
    listEl.innerHTML = "";

    if (state.journal.length === 0) {
      listEl.appendChild(
        createEmptyState(
          "📓",
          "Your journal is waiting quietly",
          "No entries have been saved yet. Write freely on the left — your notes stay strictly in this browser."
        )
      );
      return;
    }

    if (filtered.length === 0) {
      listEl.appendChild(
        createEmptyState("🔍", "No matching entries", "Try clearing or changing your search keyword.")
      );
      return;
    }

    filtered.forEach((entry) => {
      const card = document.createElement("div");
      card.className = "journal-entry-card";

      const head = document.createElement("div");
      head.className = "journal-entry-head";

      const title = document.createElement("h3");
      title.className = "journal-entry-title";
      title.textContent = entry.title;

      const meta = document.createElement("span");
      meta.className = "journal-entry-meta";
      const moodBadge = entry.mood && MOOD_META[entry.mood] ? `${MOOD_META[entry.mood].emoji} ${entry.mood} • ` : "";
      meta.textContent = `${moodBadge}${formatDateTime(entry.createdAt)}`;

      head.append(title, meta);

      const body = document.createElement("p");
      body.className = "journal-entry-body";
      body.textContent = entry.body;

      const actions = document.createElement("div");
      actions.className = "journal-entry-actions";

      const talkBtn = document.createElement("button");
      talkBtn.type = "button";
      talkBtn.className = "icon-text-btn";
      talkBtn.textContent = "Reflect with MindSathi →";
      talkBtn.addEventListener("click", () => {
        openChatWithPrompt(`I wrote this in my journal and would like to gently reflect on it:\n\n"${entry.body}"`, false);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-text-btn delete";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => deleteJournalEntry(entry.id));

      actions.append(talkBtn, delBtn);
      card.append(head, body, actions);
      listEl.appendChild(card);
    });
  }

  function initJournal() {
    $$("[data-journal-prompt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const body = $("#journalBody");
        const prompt = btn.dataset.journalPrompt;
        body.value = body.value ? `${body.value}\n\n${prompt}\n` : `${prompt}\n`;
        body.focus();
      });
    });

    $("#journalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const titleEl = $("#journalTitle");
      const bodyEl = $("#journalBody");
      const moodEl = $("#journalMoodTag");

      if (saveJournalEntry(titleEl.value, bodyEl.value, moodEl.value)) {
        titleEl.value = "";
        bodyEl.value = "";
        moodEl.value = "";
      }
    });

    $("#journalSearch").addEventListener("input", renderJournalList);
  }

  /* ========================================================================
     11. Wellness Activities (Breathing, Grounding, Quick Journal, Reflection)
     ======================================================================== */

  function recordCompletedActivity(type) {
    state.activities.unshift({
      id: `${Date.now()}`,
      type,
      createdAt: new Date().toISOString(),
    });
    Store.write(STORAGE_KEYS.activities, state.activities);
    renderDashboardSummary();
  }

  function initWellnessActivities() {
    // --- A. 4-4-6 Guided Breathing ---
    const phases = [
      { name: "Inhale", cls: "inhale", seconds: 4 },
      { name: "Hold", cls: "hold", seconds: 4 },
      { name: "Exhale", cls: "exhale", seconds: 6 },
    ];
    let breathInterval = null;
    let breathRunning = false;
    let phaseIndex = 0;
    let secondsLeft = phases[0].seconds;
    let completedCycles = 0;

    const orb = $("#breathingOrb");
    const phaseLabel = $("#breathPhaseLabel");
    const timerLabel = $("#breathTimerLabel");
    const cycleLabel = $("#breathCycleCount");
    const statusNote = $("#breathStatusNote");
    const toggleBtn = $("#breathToggleBtn");

    function updateBreathDisplay() {
      const current = phases[phaseIndex];
      phaseLabel.textContent = current.name;
      timerLabel.textContent = `${secondsLeft}s`;
      orb.className = `breathing-ring ${current.cls}`;
    }

    function stopBreathing(reset = false) {
      clearInterval(breathInterval);
      breathInterval = null;
      breathRunning = false;
      toggleBtn.textContent = reset ? "Start breathing" : "Resume breathing";
      if (reset) {
        phaseIndex = 0;
        secondsLeft = phases[0].seconds;
        orb.className = "breathing-ring";
        phaseLabel.textContent = "Ready";
        timerLabel.textContent = "4 • 4 • 6";
        statusNote.textContent = "Press Start when comfortable";
      } else {
        statusNote.textContent = "Paused";
      }
    }

    toggleBtn.addEventListener("click", () => {
      if (breathRunning) {
        stopBreathing(false);
        return;
      }
      breathRunning = true;
      toggleBtn.textContent = "Pause";
      statusNote.textContent = "Follow the circle gently";
      updateBreathDisplay();

      breathInterval = setInterval(() => {
        secondsLeft -= 1;
        if (secondsLeft <= 0) {
          phaseIndex += 1;
          if (phaseIndex >= phases.length) {
            phaseIndex = 0;
            completedCycles += 1;
            cycleLabel.textContent = String(completedCycles);
            if (completedCycles === 1 || completedCycles % 3 === 0) {
              recordCompletedActivity("breathing");
              statusNote.textContent = "Nice steady cycle logged";
            }
          }
          secondsLeft = phases[phaseIndex].seconds;
        }
        updateBreathDisplay();
      }, 1000);
    });

    $("#breathResetBtn").addEventListener("click", () => {
      completedCycles = 0;
      cycleLabel.textContent = "0";
      stopBreathing(true);
    });

    // --- B. 5-4-3-2-1 Grounding ---
    const checks = $$(".grounding-check");
    const progressBar = $("#groundingProgressBar");
    const progressText = $("#groundingProgressText");
    const completeBtn = $("#groundingCompleteBtn");

    function updateGroundingUI() {
      const doneCount = checks.filter((c) => c.checked).length;
      const pct = Math.round((doneCount / checks.length) * 100);
      progressBar.style.width = `${pct}%`;
      progressText.textContent = `${doneCount} of ${checks.length} steps noticed`;
      completeBtn.disabled = doneCount < checks.length;
    }

    checks.forEach((c) => c.addEventListener("change", updateGroundingUI));

    completeBtn.addEventListener("click", () => {
      recordCompletedActivity("grounding");
      showToast("5-4-3-2-1 grounding completed.");
      checks.forEach((c) => {
        c.checked = false;
      });
      updateGroundingUI();
    });

    $("#groundingResetBtn").addEventListener("click", () => {
      checks.forEach((c) => {
        c.checked = false;
      });
      updateGroundingUI();
    });

    // --- C. Quick Brain Unload ---
    $("#quickJournalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#quickJournalInput");
      if (!input.value.trim()) {
        showToast("Write a few words first.");
        return;
      }
      if (saveJournalEntry("3-Minute Brain Unload", input.value)) {
        recordCompletedActivity("quick-journal");
        input.value = "";
      }
    });

    $("#quickJournalDiscussBtn").addEventListener("click", () => {
      const text = $("#quickJournalInput").value.trim();
      const prompt = text
        ? `Here is what's crowding my mind right now:\n\n"${text}"\n\nCan you help me unpack this calmly?`
        : "I'd like to do a quick brain unload with you and sort through my thoughts.";
      openChatWithPrompt(prompt, false);
    });

    // --- D. Daily Reflection ---
    $("#dailyReflectionForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const anchor = $("#reflectionAnchor").value.trim();
      const intention = $("#reflectionIntention").value.trim();
      if (!anchor && !intention) {
        showToast("Fill in at least one reflection line.");
        return;
      }
      const composed = [
        anchor ? `Steady anchor today: ${anchor}` : "",
        intention ? `Gentle intention: ${intention}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      saveJournalEntry("Daily Reflection", composed);
      recordCompletedActivity("daily-reflection");
      $("#reflectionFeedback").textContent = "Saved to your browser journal & counted in today's wellbeing summary.";
      $("#reflectionAnchor").value = "";
      $("#reflectionIntention").value = "";
    });

    $("#reflectionToAIBtn").addEventListener("click", () => {
      const anchor = $("#reflectionAnchor").value.trim();
      const intention = $("#reflectionIntention").value.trim();
      const prompt =
        anchor || intention
          ? `Today's reflection:\n- Anchor: ${anchor || "still looking for one"}\n- Intention: ${intention || "take things gently"}\nCan you encourage me with a brief grounded thought?`
          : "Can you guide me through a gentle 2-question daily reflection?";
      openChatWithPrompt(prompt, false);
    });

    // Dashboard Quick Actions
    $("#qaBreathing").addEventListener("click", () => {
      navigateTo("activities");
      $("#activity-breathing")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    $("#qaJournaling").addEventListener("click", () => navigateTo("journal"));
    $("#qaTalkAI").addEventListener("click", () => navigateTo("companion"));
  }

  /* ========================================================================
     12. Community Support
     ======================================================================== */

  function initCommunitySupport() {
    const box = $("#outreachMessageBox");
    const status = $("#copyOutreachStatus");

    function setTemplate(lang) {
      box.value = OUTREACH_TEMPLATES[lang] || OUTREACH_TEMPLATES.en;
      $$("[data-outreach-lang]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.outreachLang === lang);
      });
    }

    setTemplate("en");

    $$("[data-outreach-lang]").forEach((btn) => {
      btn.addEventListener("click", () => setTemplate(btn.dataset.outreachLang));
    });

    $("#copyOutreachBtn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(box.value);
        status.textContent = "Copied to clipboard";
        setTimeout(() => {
          status.textContent = "";
        }, 2500);
      } catch {
        box.select();
        status.textContent = "Selected text — press Ctrl+C to copy";
      }
    });

    $("#refreshResourcesBtn").addEventListener("click", fetchResources);
  }

  /* ========================================================================
     13. Settings & Language Controls
     ======================================================================== */

  function initSettings() {
    $("#globalLanguage").addEventListener("change", (e) => syncLanguageUI(e.target.value));
    $("#chatLanguage").addEventListener("change", (e) => syncLanguageUI(e.target.value));

    $("#settingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.prefs.name = $("#settingsName").value.trim();
      state.prefs.language = $("#settingsLanguage").value;
      state.prefs.reduceMotion = $("#settingsReducedMotion").checked;
      Store.write(STORAGE_KEYS.prefs, state.prefs);
      applyPreferences();
      $("#settingsSavedStatus").textContent = "Preferences saved";
      setTimeout(() => {
        $("#settingsSavedStatus").textContent = "";
      }, 2500);
      showToast("Preferences updated.");
    });

    $("#recheckHealthBtn").addEventListener("click", () => {
      checkBackendHealth();
      showToast("Checked backend connection.");
    });

    $("#clearLocalDataBtn").addEventListener("click", () => {
      const confirmed = window.confirm(
        "Clear all mood check-ins, journal entries, activity counts, and preferences stored in this browser?"
      );
      if (!confirmed) return;

      Store.clearAll();
      state.moods = [];
      state.journal = [];
      state.activities = [];
      state.activeMood = null;
      state.selectedHomeMood = null;
      state.selectedPageMood = null;
      state.prefs = { name: "", language: "auto", reduceMotion: false };

      $$("[data-mood], [data-page-mood]").forEach((b) => b.classList.remove("selected"));
      applyPreferences();
      updateMoodContextUI();
      renderDashboardSummary();
      renderMoodHistoryView();
      renderJournalList();

      $("#clearDataStatus").textContent = "All local browser data cleared.";
      showToast("Local browser data cleared.");
    });
  }

  /* ========================================================================
     14. Boot
     ======================================================================== */

  function init() {
    applyPreferences();
    refreshActiveMoodFromToday();
    initNavigation();
    initMoodInteractions();
    initChat();
    initJournal();
    initWellnessActivities();
    initCommunitySupport();
    initSettings();

    updateMoodContextUI();
    renderDashboardSummary();
    renderMoodHistoryView();
    renderJournalList();
    checkBackendHealth();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
