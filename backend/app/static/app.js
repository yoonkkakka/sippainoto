const SUPABASE_URL = "https://zvxggmvwrqbntywpbcso.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_nLN5GjNJ5MEPY83o46UQVA_hm_pHsAV";

const authView = document.getElementById("authView");
const mainView = document.getElementById("mainView");
const authError = document.getElementById("authError");
const entryError = document.getElementById("entryError");
const crisisModal = document.getElementById("crisisModal");
const depressionModal = document.getElementById("depressionModal");
const confirmModal = document.getElementById("confirmModal");

let confirmDialogBusy = false;

function confirmDialog(message) {
  if (confirmDialogBusy) return Promise.resolve(false);
  confirmDialogBusy = true;
  document.getElementById("confirmMessage").textContent = message;
  confirmModal.classList.remove("hidden");
  return new Promise((resolve) => {
    const cleanup = (result) => {
      confirmModal.classList.add("hidden");
      okBtn.removeEventListener("click", onOk);
      cancelBtn.removeEventListener("click", onCancel);
      confirmDialogBusy = false;
      resolve(result);
    };
    const okBtn = document.getElementById("confirmOkBtn");
    const cancelBtn = document.getElementById("confirmCancelBtn");
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    okBtn.addEventListener("click", onOk);
    cancelBtn.addEventListener("click", onCancel);
  });
}

function getToken() {
  return localStorage.getItem("access_token");
}

function setToken(token) {
  if (token) localStorage.setItem("access_token", token);
  else localStorage.removeItem("access_token");
}

function showError(el, message) {
  el.textContent = message;
  el.classList.remove("hidden");
}

function hideError(el) {
  el.classList.add("hidden");
}

async function supabaseAuth(path, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.msg || data.error_description || data.message || "인증에 실패했습니다.");
  }
  return data;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    setToken(null);
    renderAuthView();
    throw new Error("세션이 만료됐어요. 다시 로그인해주세요.");
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // 서버가 JSON이 아닌 오류(예: 500 플레인 텍스트)를 보낸 경우
  }
  if (!res.ok) {
    throw new Error((data && data.detail) || `요청에 실패했습니다. (${res.status})`);
  }
  return data;
}

function renderAuthView() {
  authView.classList.remove("hidden");
  mainView.classList.add("hidden");
}

const viewLoaders = {
  today: () => {
    loadToday();
    loadEntries();
    renderComfortQuote();
  },
  notebooks: loadNotebooks,
  pet: loadPetView,
  stats: loadStats,
  exports: loadExportsView,
  settings: loadSettings,
};

function switchView(name) {
  document.querySelectorAll(".tabBtn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === name);
  });
  document.querySelectorAll(".view").forEach((section) => {
    section.classList.toggle("hidden", section.id !== `view-${name}`);
  });
  viewLoaders[name]();
}

document.querySelectorAll(".tabBtn").forEach((btn) => {
  btn.addEventListener("click", () => switchView(btn.dataset.view));
});

function renderMainView() {
  authView.classList.add("hidden");
  mainView.classList.remove("hidden");
  switchView("today");
}

document.getElementById("loginBtn").addEventListener("click", async () => {
  hideError(authError);
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  try {
    const data = await supabaseAuth("/token?grant_type=password", { email, password });
    setToken(data.access_token);
    renderMainView();
  } catch (e) {
    showError(authError, e.message);
  }
});

document.getElementById("signupBtn").addEventListener("click", async () => {
  hideError(authError);
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  try {
    const data = await supabaseAuth("/signup", { email, password });
    if (data.access_token) {
      setToken(data.access_token);
      renderMainView();
    } else {
      showError(authError, "가입 완료! 이메일 확인 후 로그인해주세요.");
    }
  } catch (e) {
    showError(authError, e.message);
  }
});

document.getElementById("logoutBtn").addEventListener("click", () => {
  setToken(null);
  renderAuthView();
});

document.getElementById("crisisCloseBtn").addEventListener("click", () => {
  crisisModal.classList.add("hidden");
});

document.getElementById("depressionCloseBtn").addEventListener("click", () => {
  depressionModal.classList.add("hidden");
});

async function loadToday() {
  try {
    const status = await api("/entries/today");
    document.getElementById("todayCount").textContent = `${status.today_count}/${status.daily_limit}`;
    const submitBtn = document.getElementById("submitEntryBtn");
    submitBtn.disabled = status.today_count >= status.daily_limit;
  } catch (e) {
    console.error(e);
  }
}

async function loadEntries() {
  const list = document.getElementById("entryList");
  try {
    const entries = await api("/entries");
    if (entries.length === 0) {
      list.innerHTML = '<div style="color:#a79f8f;font-size:13px;">아직 쓴 글이 없어요.</div>';
      return;
    }
    list.innerHTML = entries
      .map(
        (e) => `
      <div class="entry ${e.is_manual_emotion_tag ? "emotion" : "failure"}">
        <div class="entry-date">${e.is_manual_emotion_tag ? ICON_BUBBLE : ICON_HEART} ${e.entry_date}</div>
        <div class="entry-title">${e.title || "(제목 없음)"}
          <span class="tag ${e.is_manual_emotion_tag ? "emotion" : "failure"}">
            ${e.is_manual_emotion_tag ? "감정" : "실패"}
          </span>
        </div>
        <div class="entry-content">${escapeHtml(e.content)}</div>
        <button class="secondary delete-btn" data-entry-id="${e.id}" style="margin-top:6px;">삭제</button>
      </div>`
      )
      .join("");
    bindDeleteButtons(loadEntries);
  } catch (e) {
    list.innerHTML = `<div class="error">${e.message}</div>`;
  }
}

function bindDeleteButtons(onDeleted) {
  document.querySelectorAll(".delete-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ok = await confirmDialog("이 글을 삭제할까요? 삭제하면 되돌릴 수 없어요.");
      if (!ok) return;
      btn.disabled = true;
      try {
        await api(`/entries/${btn.dataset.entryId}`, { method: "DELETE" });
        onDeleted();
      } catch (e) {
        alert(e.message);
        btn.disabled = false;
      }
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

const ICON_HEART =
  '<svg class="icon" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.4-8.8C1 8.3 2.6 5 6 5c2 0 3.3 1 4 2.2C10.7 6 12 5 14 5c3.4 0 5 3.3 3.4 6.2C19 15.6 12 20 12 20Z" fill="currentColor"/><path d="M12.3 7.2 11 10l2.1 1.6-1.8 2.4 1.5 2.7" fill="none" stroke="#dba94e" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/></svg>';
const ICON_BANDAGE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.8" y="9" width="18.4" height="6" rx="3" transform="rotate(-35 12 12)"/><circle cx="9.3" cy="10.6" r="0.55" fill="currentColor" stroke="none" transform="rotate(-35 12 12)"/><circle cx="11.6" cy="12.2" r="0.55" fill="currentColor" stroke="none" transform="rotate(-35 12 12)"/><circle cx="13.9" cy="13.8" r="0.55" fill="currentColor" stroke="none" transform="rotate(-35 12 12)"/></svg>';
const ICON_BUBBLE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v10H9l-4 3.5v-3.5H4Z"/></svg>';
const ICON_BADGE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="5.5"/><path d="M9 13.5 7.5 20l4.5-2.5 4.5 2.5-1.5-6.5"/></svg>';
const ICON_PENCIL =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const ICON_WAVE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/><path d="M3 17c2-3 4-3 6 0s4 3 6 0 4-3 6 0"/></svg>';
const ICON_SPARKLE =
  '<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8Z"/></svg>';

document.getElementById("submitEntryBtn").addEventListener("click", async () => {
  hideError(entryError);
  const title = document.getElementById("entryTitle").value.trim();
  const content = document.getElementById("entryContent").value.trim();
  const isManualEmotionTag = document.getElementById("emotionTag").checked;
  if (!content) {
    showError(entryError, "내용을 입력해주세요.");
    return;
  }
  try {
    const result = await api("/entries", {
      method: "POST",
      body: JSON.stringify({ title, content, is_manual_emotion_tag: isManualEmotionTag }),
    });
    document.getElementById("entryTitle").value = "";
    document.getElementById("entryContent").value = "";
    document.getElementById("emotionTag").checked = false;
    if (result.crisis && result.crisis.is_crisis) {
      crisisModal.classList.remove("hidden");
    } else {
      setTimeout(maybeShowDepressionPrescription, 1800);
    }
    loadToday();
    loadEntries();
    checkMilestone();
  } catch (e) {
    showError(entryError, e.message);
  }
});

const MILESTONE_MESSAGES = {
  1: "첫 기록을 남겼어요. 여기까지 온 것만으로도 잘한 거예요.",
  10: "벌써 10장째예요. 꾸준히 쓰고 있네요.",
  30: "30장 달성. 한 달치 실패가 쌓였어요.",
  50: "50장이에요. 절반을 향해 가고 있어요.",
  100: "100장 돌파. 이 정도면 책 한 권이에요.",
  155: "155장, 한 권을 가득 채웠어요. 수고했어요.",
};

const MILESTONE_ICONS = {
  1: ICON_SPARKLE,
  10: ICON_BANDAGE,
  30: ICON_HEART,
  50: ICON_BANDAGE,
  100: ICON_HEART,
  155: ICON_SPARKLE,
};

async function checkMilestone() {
  try {
    const stats = await api("/stats/overview");
    const message = MILESTONE_MESSAGES[stats.total_entries];
    if (message) showMilestoneToast(message, MILESTONE_ICONS[stats.total_entries]);
  } catch (e) {
    console.error(e);
  }
}

function showMilestoneToast(message, icon) {
  const toast = document.createElement("div");
  toast.className = "milestone-toast";
  toast.innerHTML = `${icon || ICON_SPARKLE} <span>${escapeHtml(message)}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3200);
}

const DEPRESSION_PRESCRIPTIONS = [
  "지금 숨을 한 번 깊게 쉬어볼까요. 그거면 충분해요, 지금은.",
  "아무것도 안 해도 괜찮아요. 오늘은 그냥 버티기만 해도 충분한 날이에요.",
  "물 한 잔만 마셔볼래요? 몸이 먼저 조금 편해지면, 마음도 따라올 거예요.",
  "지금 이 기분, 영원하지 않아요. 지나가는 중이에요. 제가 옆에 있을게요.",
  "불 끄고 잠깐 누워있는 것도 좋은 선택이에요. 도망치는 게 아니라 쉬는 거예요.",
  "누구한테 연락 안 해도 돼요. 그냥 오늘 하루만 버텨줘요.",
  "당신은 지금 최선을 다하고 있어요. 아무도 몰라줘도, 저는 알아요.",
  "힘들다고 느끼는 것 자체가 증거예요. 당신이 그만큼 오래 버텨왔다는.",
  "창문 좀 열고 바람 한 번 느껴볼래요. 아주 잠깐이면 돼요.",
  "오늘 하루, 당신이 그냥 버텨준 것만으로 충분해요.",
];
const DEPRESSION_TONE_THRESHOLD = 8;

async function maybeShowDepressionPrescription() {
  try {
    const entries = await api("/entries");
    const latest = entries && entries[0];
    if (!latest) return;
    const scores = latest.tone_scores || {};
    const depressionScore = scores.tone_depression || 0;
    if (depressionScore < DEPRESSION_TONE_THRESHOLD) return;
    const otherMax = Math.max(
      scores.tone_helplessness || 0,
      scores.tone_self_deprecation || 0,
      scores.tone_anger || 0
    );
    if (depressionScore < otherMax) return;

    const message = DEPRESSION_PRESCRIPTIONS[Math.floor(Math.random() * DEPRESSION_PRESCRIPTIONS.length)];
    document.getElementById("depressionMessage").textContent = `루나: "${message}"`;
    depressionModal.classList.remove("hidden");
  } catch (e) {
    console.error(e);
  }
}

const NOTEBOOK_TYPE_LABEL = { failure: "실패작 노트", emotion: "감정 노트" };
const NOTEBOOK_STATUS_LABEL = { in_progress: "작성 중", completed: "완결" };
const TONE_LABEL = {
  tone_depression: "우울",
  tone_helplessness: "무기력",
  tone_self_deprecation: "자책",
  tone_anger: "분노",
};
const TONE_COLORS = {
  tone_depression: { bg: "#e4defc", fg: "#5b4aa0" },
  tone_helplessness: { bg: "#d9ecff", fg: "#3d6fa8" },
  tone_self_deprecation: { bg: "#ffd9ec", fg: "#b23d72" },
  tone_anger: { bg: "#ffdada", fg: "#b8443f" },
};

async function loadNotebooks() {
  const containers = {
    failure: document.getElementById("notebookList-failure"),
    emotion: document.getElementById("notebookList-emotion"),
  };
  try {
    const [notebooks, failureEntries, emotionEntries] = await Promise.all([
      api("/notebooks"),
      api("/entries?notebook_type=failure"),
      api("/entries?notebook_type=emotion"),
    ]);
    const entriesByType = { failure: failureEntries, emotion: emotionEntries };

    for (const type of ["failure", "emotion"]) {
      const list = notebooks.filter((n) => n.type === type).sort((a, b) => a.volume_no - b.volume_no);
      const container = containers[type];
      if (list.length === 0) {
        container.innerHTML = '<div style="color:var(--muted);font-size:13px;">아직 시작된 노트북이 없어요.</div>';
        continue;
      }
      container.innerHTML = list
        .map((nb) => {
          const pct = Math.min(100, Math.round((nb.entry_count / nb.page_limit) * 100));
          const entries = entriesByType[type].filter((e) => e.notebook_id === nb.id);
          const entriesHtml = entries
            .map(
              (e) => `
            <div class="entry ${type}">
              <div class="entry-date">${e.entry_date}</div>
              <div class="entry-title">${e.title || "(제목 없음)"}</div>
              <div class="entry-content">${escapeHtml(e.content)}</div>
              <div class="row" style="margin-top:6px;">
                <button class="secondary move-btn" data-entry-id="${e.id}">
                  ${type === "failure" ? "감정 노트로 이동" : "실패작 노트로 이동"}
                </button>
                <button class="secondary delete-btn" data-entry-id="${e.id}">삭제</button>
              </div>
            </div>`
            )
            .join("");
          return `
          <div class="notebook-block">
            <div class="notebook-head">
              <span style="color:var(--accent-dark);">${type === "failure" ? ICON_HEART : ICON_BUBBLE}</span>
              <strong>${nb.volume_no}권</strong>
              <span class="tag ${type}">${NOTEBOOK_STATUS_LABEL[nb.status] || nb.status}</span>
              <span style="margin-left:auto;font-size:12px;color:var(--muted);">${nb.entry_count}/${nb.page_limit}</span>
            </div>
            <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
            ${entriesHtml}
          </div>`;
        })
        .join("");
    }

    document.querySelectorAll(".move-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          await api(`/entries/${btn.dataset.entryId}/move`, { method: "POST" });
          loadNotebooks();
        } catch (e) {
          alert(e.message);
          btn.disabled = false;
        }
      });
    });
    bindDeleteButtons(loadNotebooks);
  } catch (e) {
    containers.failure.innerHTML = `<div class="error">${e.message}</div>`;
  }
}

async function loadStats() {
  const heroEl = document.getElementById("statsHero");
  const notebooksEl = document.getElementById("statsNotebooks");
  const toneEl = document.getElementById("statsTone");

  let notebooks = [];
  try {
    notebooks = await api("/notebooks");
  } catch (e) {
    console.error(e);
  }
  const typeTotal = (type) => notebooks.filter((n) => n.type === type).reduce((sum, n) => sum + (n.entry_count || 0), 0);
  const failureTotal = typeTotal("failure");
  const emotionTotal = typeTotal("emotion");
  const donutTotal = Math.max(failureTotal + emotionTotal, 0);

  try {
    const stats = await api("/stats/overview");

    const circumference = 2 * Math.PI * 50;
    const failureFrac = donutTotal ? failureTotal / donutTotal : 0;
    const failureDash = circumference * failureFrac;
    const emotionDash = circumference - failureDash;
    heroEl.innerHTML = `
      <div class="stat-hero">
        <div class="stat-donut-wrap">
          <svg class="stat-donut" viewBox="0 0 120 120">
            <circle class="track" cx="60" cy="60" r="50" />
            ${
              donutTotal
                ? `
            <circle class="seg-failure" cx="60" cy="60" r="50" stroke-dasharray="${failureDash} ${circumference}" transform="rotate(-90 60 60)" />
            <circle class="seg-emotion" cx="60" cy="60" r="50" stroke-dasharray="${emotionDash} ${circumference}" stroke-dashoffset="${-failureDash}" transform="rotate(-90 60 60)" />
            `
                : ""
            }
          </svg>
          <div class="stat-donut-center">
            <div class="num">${stats.total_entries}</div>
            <div class="label">장</div>
          </div>
        </div>
        <div class="stat-donut-legend">
          <span class="legend-item failure"><span class="dot"></span>실패 ${failureTotal}</span>
          <span class="legend-item emotion"><span class="dot"></span>감정 ${emotionTotal}</span>
        </div>
      </div>
    `;

    const completedRows = Object.entries(stats.completed_notebooks)
      .map(
        ([type, count]) =>
          `<div class="stat-row"><span>${type === "failure" ? ICON_HEART : ICON_BUBBLE} ${NOTEBOOK_TYPE_LABEL[type] || type}</span><strong>${count}권</strong></div>`
      )
      .join("");

    const progressRows = Object.entries(stats.current_progress)
      .map(([type, progress]) => {
        if (!progress) {
          return `<div class="stat-row"><span>${type === "failure" ? ICON_HEART : ICON_BUBBLE} ${NOTEBOOK_TYPE_LABEL[type] || type}</span><span style="color:var(--muted);">진행 중인 노트북 없음</span></div>`;
        }
        const pct = Math.min(100, Math.round((progress.entry_count / progress.page_limit) * 100));
        return `
        <div class="stat-row-block">
          <div class="stat-row"><span>${type === "failure" ? ICON_HEART : ICON_BUBBLE} ${NOTEBOOK_TYPE_LABEL[type] || type} ${progress.volume_no}권</span><strong>${progress.entry_count}/${progress.page_limit}</strong></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
        </div>`;
      })
      .join("");

    notebooksEl.innerHTML = `
      <h3 class="card-subtitle">${ICON_BADGE} 완결한 노트북</h3>
      ${completedRows}
      <h3 class="card-subtitle" style="margin-top:18px;">${ICON_PENCIL} 진행 중인 노트북</h3>
      ${progressRows}
    `;

    const toneEntries = Object.entries(stats.tone_category_totals);
    const maxTone = Math.max(1, ...toneEntries.map(([, v]) => v));
    const dominant = toneEntries.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])[0];
    const dominantColor = dominant ? TONE_COLORS[dominant[0]] || { fg: "var(--accent-dark)" } : null;
    const dominantHtml = dominant
      ? `<div class="stat-dominant-tone">${ICON_SPARKLE} 최근 글에서 가장 두드러진 감정은 <strong style="color:${dominantColor.fg};">${TONE_LABEL[dominant[0]] || dominant[0]}</strong>이에요.</div>`
      : "";

    const toneRows = toneEntries
      .map(([category, value]) => {
        const pct = Math.round((value / maxTone) * 100);
        const color = TONE_COLORS[category] || { bg: "var(--accent-soft)", fg: "var(--accent-dark)" };
        return `
        <div class="stat-row-block">
          <div class="stat-row">
            <span class="tone-chip" style="background:${color.bg};color:${color.fg};">${TONE_LABEL[category] || escapeHtml(category)}</span>
            <strong>${value}</strong>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
        </div>`;
      })
      .join("") || '<div style="color:var(--muted);font-size:13px;">아직 분석된 감정 톤이 없어요.</div>';

    toneEl.innerHTML = `${dominantHtml}${toneRows}`;
  } catch (e) {
    heroEl.innerHTML = `<div class="error">${e.message}</div>`;
  }
}

const ICON_SEAL =
  '<svg class="icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5a4.8 4.8 0 1 1 0 9.6 4.8 4.8 0 0 1 0-9.6Z"/><path d="M8.6 11.3 5.8 21l6.2-3 6.2 3-2.8-9.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_DOWNLOAD =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4.5 19.5h15"/></svg>';
const ICON_ARCHIVE =
  '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2"/><path d="M4.5 9v8.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9"/><path d="M10 13.5h4"/></svg>';

function renderExportProgressHint(notebooks) {
  const el = document.getElementById("exportProgressHint");
  if (!el) return;
  const inProgress = notebooks.filter((n) => n.status !== "completed");
  if (!inProgress.length) {
    el.innerHTML = "";
    return;
  }
  el.innerHTML = inProgress
    .map((n) => {
      const pct = Math.min(100, Math.round((n.entry_count / n.page_limit) * 100));
      return `
      <div class="stat-row-block">
        <div class="stat-row"><span>${n.type === "failure" ? ICON_HEART : ICON_BUBBLE} ${NOTEBOOK_TYPE_LABEL[n.type] || n.type} ${n.volume_no}권</span><strong>${n.entry_count}/${n.page_limit}</strong></div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%;"></div></div>
      </div>`;
    })
    .join("");
}

async function loadExportsView() {
  const select = document.getElementById("exportNotebookSelect");
  const list = document.getElementById("exportList");
  const countBadge = document.getElementById("exportCountBadge");
  let notebookMap = {};
  try {
    const notebooks = await api("/notebooks");
    notebookMap = Object.fromEntries(notebooks.map((n) => [n.id, n]));
    const completed = notebooks.filter((n) => n.status === "completed");
    select.innerHTML = completed.length
      ? completed
          .map((n) => `<option value="${n.id}">${NOTEBOOK_TYPE_LABEL[n.type] || n.type} ${n.volume_no}권</option>`)
          .join("")
      : '<option value="">완결된 노트북이 없어요</option>';
    renderExportProgressHint(notebooks);
  } catch (e) {
    select.innerHTML = `<option value="">${e.message}</option>`;
  }

  try {
    const exports = await api("/exports");
    countBadge.textContent = `${exports.length}권`;
    list.innerHTML = exports.length
      ? exports
          .map((ex) => {
            const nb = notebookMap[ex.notebook_id];
            const title = nb ? `${NOTEBOOK_TYPE_LABEL[nb.type] || nb.type} ${nb.volume_no}권` : "보관된 노트";
            return `
        <div class="export-card">
          <div class="export-seal">${ICON_SEAL}</div>
          <div class="export-body">
            <div class="export-title">${title}</div>
            <div class="export-meta">${ex.binding_style === "kr" ? "가로쓰기" : "세로쓰기"} · ${escapeHtml(ex.cover_theme)}</div>
            <div class="export-date">${new Date(ex.created_at).toLocaleString()}</div>
          </div>
          <a class="export-download" href="${ex.download_url}" target="_blank" rel="noopener">${ICON_DOWNLOAD}<span>다운로드</span></a>
        </div>`;
          })
          .join("")
      : `<div class="export-empty">${ICON_ARCHIVE}<div>아직 봉인된 노트가 없어요.<br />노트북을 다 채우면 여기에 보관돼요.</div></div>`;
  } catch (e) {
    list.innerHTML = `<div class="error">${e.message}</div>`;
  }
}

document.getElementById("exportCreateBtn").addEventListener("click", async () => {
  const errorEl = document.getElementById("exportError");
  hideError(errorEl);
  const notebookId = document.getElementById("exportNotebookSelect").value;
  if (!notebookId) {
    showError(errorEl, "출력할 수 있는 완결된 노트북이 없어요.");
    return;
  }
  const bindingStyle = document.getElementById("exportBindingSelect").value;
  const coverTheme = document.getElementById("exportCoverTheme").value.trim() || "mono";
  try {
    await api(`/notebooks/${notebookId}/export`, {
      method: "POST",
      body: JSON.stringify({ binding_style: bindingStyle, cover_theme: coverTheme }),
    });
    loadExportsView();
  } catch (e) {
    showError(errorEl, e.message);
  }
});

async function loadSettings() {
  const errorEl = document.getElementById("settingsError");
  hideError(errorEl);
  try {
    const profile = await api("/account/profile");
    document.getElementById("settingsNickname").value = profile.nickname || "";
    document.getElementById("settingsTimezone").value = profile.timezone || "";
    document.getElementById("settingsAppLock").checked = !!profile.app_lock_enabled;
  } catch (e) {
    showError(errorEl, e.message);
  }
}

document.getElementById("settingsSaveBtn").addEventListener("click", async () => {
  const errorEl = document.getElementById("settingsError");
  hideError(errorEl);
  try {
    await api("/account/profile", {
      method: "PATCH",
      body: JSON.stringify({
        nickname: document.getElementById("settingsNickname").value.trim(),
        timezone: document.getElementById("settingsTimezone").value.trim(),
        app_lock_enabled: document.getElementById("settingsAppLock").checked,
      }),
    });
  } catch (e) {
    showError(errorEl, e.message);
  }
});

document.getElementById("dataExportBtn").addEventListener("click", async () => {
  try {
    const data = await api("/account/data-export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `실패작노트_백업_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) {
    alert(e.message);
  }
});

const PET_MOOD_IMAGES = {
  happy: "/static/mascot_happy.png",
  normal: "/static/mascot_neutral.png",
  sad: "/static/mascot_sad.png",
  angry: "/static/mascot_angry.png",
};
const PET_MOOD_LABELS = {
  happy: "기분이 좋아 보여요",
  normal: "평온해 보여요",
  sad: "조금 외로워 보여요",
  angry: "삐진 것 같아요",
};
const PET_SPEECH_LINES = {
  happy: [
    "루나: 오늘도 당신 덕분에 행복해요!",
    "루나: 꼬리가 멈추질 않아요!",
    "루나: 같이 있어서 좋아요.",
  ],
  normal: [
    "루나: 오늘 하루는 어땠어요?",
    "루나: 곁에 있을게요, 천천히 적어봐요.",
    "루나: 당신의 하루가 궁금해요.",
  ],
  sad: [
    "루나: 요즘 좀 심심했어요...",
    "루나: 보고 싶었어요, 글 좀 써줄래요?",
    "루나: 조금 외로웠어요.",
  ],
  angry: [
    "루나: 흥, 한참 기다렸단 말이에요!",
    "루나: 삐졌어요. 쓰다듬어주세요.",
    "루나: 너무 오랜만이잖아요!",
    "루나: 다른 데 보지 말고... 저만 봐주세요.",
    "루나: 안 보이면 불안해져요. 어디 안 갈 거죠?",
    "루나: 저 말고 딴 생각하고 있었죠.",
  ],
};

const PET_STAGES = [
  { label: "낯가림", minLevel: 1 },
  { label: "친구", minLevel: 3 },
  { label: "단짝", minLevel: 6 },
  { label: "소울메이트", minLevel: 10 },
];
const PET_MOOD_BADGE_ICON = {
  happy: ICON_SPARKLE,
  sad: ICON_BANDAGE,
  angry: ICON_BANDAGE,
};

function renderPetStageTrack(level) {
  const track = document.getElementById("petStageTrack");
  if (!track) return;
  let currentIndex = 0;
  PET_STAGES.forEach((s, i) => {
    if (level >= s.minLevel) currentIndex = i;
  });
  track.innerHTML = PET_STAGES.map((s, i) => {
    const state = i < currentIndex ? "done" : i === currentIndex ? "current" : "";
    const lineState = i <= currentIndex && i > 0 ? "done" : "";
    const dot = `<div class="stage-dot ${state}"><span class="dot-icon">${ICON_HEART}</span><span>${s.label}</span></div>`;
    return i === 0 ? dot : `<div class="stage-line ${lineState}"></div>${dot}`;
  }).join("");

  const hintEl = document.getElementById("petNextStageHint");
  if (!hintEl) return;
  const next = PET_STAGES.find((s) => level < s.minLevel);
  hintEl.textContent = next ? `다음 단계(${next.label})까지 Lv.${next.minLevel - level} 남았어요` : "가장 높은 단계에 닿았어요";
}

function renderPetMoodBadge(mood) {
  const badge = document.getElementById("petMoodBadge");
  if (!badge) return;
  const icon = PET_MOOD_BADGE_ICON[mood];
  if (!icon) {
    badge.classList.add("hidden");
    badge.innerHTML = "";
    return;
  }
  badge.innerHTML = icon;
  badge.classList.remove("hidden");
}

function spawnPatHearts() {
  const wrap = document.querySelector(".pet-mascot-wrap");
  if (!wrap) return;
  for (let i = 0; i < 5; i++) {
    const heart = document.createElement("div");
    heart.className = "pat-heart";
    heart.innerHTML = ICON_HEART;
    heart.style.left = `${36 + Math.random() * 28}%`;
    heart.style.animationDelay = `${Math.random() * 0.25}s`;
    wrap.appendChild(heart);
    setTimeout(() => heart.remove(), 1400);
  }
}

function renderPetState(pet) {
  document.getElementById("petMascotImg").src = PET_MOOD_IMAGES[pet.mood];
  document.getElementById("petStageLabel").textContent = pet.stage;
  document.getElementById("petLevelLabel").textContent = `Lv.${pet.level} · 루나와 만난 지 ${pet.days_together}일째`;
  document.getElementById("petExpBar").style.width = `${pet.exp}%`;
  document.getElementById("petExpText").textContent = `${pet.exp}/100`;
  document.getElementById("petAffectionBar").style.width = `${pet.affection}%`;
  document.getElementById("petAffectionText").textContent = `${pet.affection}`;
  document.getElementById("petMoodLabel").textContent = PET_MOOD_LABELS[pet.mood] || "";
  const lines = PET_SPEECH_LINES[pet.mood] || [];
  document.getElementById("petSpeechLabel").textContent = lines[Math.floor(Math.random() * lines.length)] || "";
  document.getElementById("petPatCountLabel").textContent = `지금까지 ${pet.total_pats}번 쓰다듬었어요`;
  renderPetStageTrack(pet.level);
  renderPetMoodBadge(pet.mood);

  const patBtn = document.getElementById("petPatBtn");
  patBtn.disabled = !!pet.already_patted_today;
  patBtn.textContent = pet.already_patted_today ? "오늘은 다 쓰다듬었어요" : "쓰다듬기";
}

async function loadPetView() {
  const errorEl = document.getElementById("petError");
  hideError(errorEl);
  try {
    const pet = await api("/pet");
    renderPetState(pet);
  } catch (e) {
    showError(errorEl, e.message);
  }
}

document.getElementById("petPatBtn").addEventListener("click", async () => {
  const errorEl = document.getElementById("petError");
  hideError(errorEl);
  try {
    const pet = await api("/pet/pat", { method: "POST" });
    renderPetState(pet);
    spawnPatHearts();
  } catch (e) {
    showError(errorEl, e.message);
  }
});

const COMFORT_QUOTES = [
  "잘하지 않아도 괜찮아요. 오늘 하루를 버틴 것만으로 충분해요.",
  "실패는 당신을 증명하지 않아요. 그저 지나가는 하루일 뿐이에요.",
  "모든 걸 잘 해내지 않아도, 당신은 여전히 소중한 사람이에요.",
  "오늘 느낀 감정은 틀리지 않았어요. 그냥 그런 하루였을 뿐이에요.",
  "지친 마음도 돌볼 가치가 있어요.",
  "혼자라고 느껴지는 순간에도, 이 노트는 당신 곁에 있어요.",
  "완벽하지 않아도 계속 써내려가는 당신이 대단해요.",
  "넘어진 오늘도, 결국 당신의 하루예요.",
  "잘못한 게 아니라, 그냥 서툴렀던 거예요.",
  "오늘 하루도 애썼어요. 그걸로 충분해요.",
  "속도는 중요하지 않아요. 멈추지 않는 것만으로도 잘하고 있어요.",
  "스스로를 다그치기보다, 오늘은 다정하게 대해줘요.",
  "힘든 날도 기록이 돼요. 그게 바로 당신이 버텨낸 증거예요.",
  "실수했다고 해서 당신이 실패작인 건 아니에요.",
  "오늘의 당신도, 어제의 당신만큼 소중해요.",
  "지금 이 순간의 감정도 결국 지나가요.",
  "누구에게도 말 못한 마음, 여기엔 적어도 돼요.",
  "작은 한 줄이라도, 오늘을 살아낸 기록이에요.",
  "당신은 생각보다 잘 버티고 있어요.",
  "오늘 하루, 자신에게 조금 더 너그러워져도 괜찮아요.",
];

function renderComfortQuote() {
  const el = document.getElementById("comfortQuote");
  if (!el) return;
  const today = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < today.length; i++) hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
  el.textContent = COMFORT_QUOTES[hash % COMFORT_QUOTES.length];
}

const LUNA_EXCUSES = [
  "오늘 그런 건 수성이 역행 중이라 그래요. 제 탓도, 당신 탓도 아니에요.",
  "지구 자전 속도가 오늘따라 미묘하게 빨랐대요. 그래서 좀 꼬인 거예요.",
  "오늘은 원래 우주가 쉬는 날이었어요. 몰랐죠?",
  "달이 차오르는 중이라 다들 정신이 살짝 산만한 날이었어요.",
  "별자리 운세에 '방심 주의'라고 떡하니 써 있었대요. 안 봐서 그래요.",
  "오늘의 실수는 사실 다음 생의 나를 위한 복선이에요.",
  "커피가 날 배신한 날이었어요. 저도 당황했어요.",
  "지구 자기장이 살짝 흔들렸다는 뉴스 봤어요? 그거예요 그거.",
  "오늘은 그냥... 수요일이었을 뿐이에요.",
  "머피의 법칙이 오늘 하루만 출근했어요. 내일은 쉴 거예요.",
  "완벽한 사람이 이상한 거예요. 당신은 지극히 정상이에요.",
  "중력이 오늘따라 유독 셌어요. 발걸음이 꼬일 수밖에 없었죠.",
  "오늘의 실수는 이미 예정된 운명이었어요. 내일은 다를 거예요.",
  "원래 금요일에 올 피로가 오늘 일찍 와버린 거예요.",
  "루나가 옆에서 한눈판 사이에 생긴 일이에요. 루나 탓으로 할게요.",
  "오늘따라 시간이 평소보다 빨리 갔어요. 공식적으로 그래요.",
  "그건 실수가 아니라 '예상치 못한 전개'였을 뿐이에요.",
  "오늘 하루는 리허설이었다고 생각해요. 진짜는 내일부터예요.",
  "그건 당신 잘못이 아니라, 쉴 틈을 안 주는 이 사회가 문제예요.",
  "완벽을 강요하는 세상에서 당신만 뒤처진 게 아니에요.",
  "야근이 당연한 분위기 속에서 지친 건 지극히 정상이에요.",
  "비교하게 만드는 피드가 문제지, 당신이 부족한 게 아니에요.",
  "실패를 허락하지 않는 사회가 이상한 거예요, 당신이 아니라.",
  "하루 종일 애써놓고 눈치까지 봐야 하는 구조가 잘못된 거예요.",
  "'노력하면 다 된다'는 말, 사실 반은 거짓말이에요.",
  "쉬는 것도 눈치 보이게 만드는 세상이 바뀌어야죠, 당신이 아니라.",
];

function drawExcuse() {
  const el = document.getElementById("excuseResult");
  if (!el) return;
  const idx = Math.floor(Math.random() * LUNA_EXCUSES.length);
  el.textContent = `루나: "${LUNA_EXCUSES[idx]}"`;
  el.classList.remove("hidden", "pop");
  void el.offsetWidth;
  el.classList.add("pop");
  const btn = document.getElementById("excuseDrawBtn");
  if (btn) btn.textContent = "다시 뽑기";
}

document.getElementById("excuseDrawBtn").addEventListener("click", drawExcuse);

const MASCOT_WHISPERS = [
  "오늘도 수고했어요.",
  "실패해도 괜찮아요, 다시 쓰면 되니까.",
  "생각보다 잘하고 있어요.",
  "가끔은 그냥 울어도 돼요.",
  "내일은 오늘보다 나을 거예요.",
  "쓰담쓰담...",
  "이 노트는 당신 편이에요.",
];

function setupMascotWhisper(el) {
  if (!el) return;
  let clicks = [];
  el.style.cursor = "pointer";
  el.addEventListener("click", () => {
    const now = Date.now();
    clicks = clicks.filter((t) => now - t < 4000);
    clicks.push(now);
    if (clicks.length >= 5) {
      clicks = [];
      const wrap = el.closest(".mascot-wrap");
      if (!wrap) return;
      wrap.querySelectorAll(".mascot-whisper").forEach((n) => n.remove());
      const bubble = document.createElement("div");
      bubble.className = "mascot-whisper";
      bubble.textContent = MASCOT_WHISPERS[Math.floor(Math.random() * MASCOT_WHISPERS.length)];
      wrap.appendChild(bubble);
      setTimeout(() => bubble.remove(), 2800);
    }
  });
}

setupMascotWhisper(document.getElementById("mascotAvatar"));
setupMascotWhisper(document.getElementById("mascotSplash"));

function showEasterOverlay({ icon, title, body, emojis }) {
  const overlay = document.createElement("div");
  overlay.className = "konami-overlay";
  overlay.innerHTML = `
    <div class="box">
      <div style="font-size:32px;margin-bottom:10px;">${icon}</div>
      <div style="font-weight:700;margin-bottom:6px;">${title}</div>
      <div style="font-size:13px;color:var(--muted);">${body}</div>
    </div>
  `;
  for (let i = 0; i < 18; i++) {
    const sparkle = document.createElement("div");
    sparkle.className = "konami-sparkle";
    sparkle.textContent = emojis[i % emojis.length];
    sparkle.style.left = `${Math.random() * 100}%`;
    sparkle.style.bottom = "0";
    sparkle.style.animationDelay = `${Math.random() * 1.5}s`;
    overlay.appendChild(sparkle);
  }
  overlay.addEventListener("click", () => overlay.remove());
  document.body.appendChild(overlay);
  setTimeout(() => overlay.remove(), 6000);
}

function showKonamiEasterEgg() {
  showEasterOverlay({
    icon: "✨",
    title: "숨겨진 위로를 찾았어요",
    body: "오늘 하루도, 실패해도 괜찮았어요.<br />당신은 이미 충분히 애쓰고 있어요.",
    emojis: ["✨", "💜", "⭐", "🩹"],
  });
}

function showSadEasterEgg() {
  showEasterOverlay({
    icon: "🩹",
    title: "많이 힘들었죠",
    body: "지금은 그냥 쉬어가도 돼요.<br />혼자 견디기 힘들면 109, 자살예방상담전화가 곁에 있어요.",
    emojis: ["💧", "🩹", "🤍", "🫂"],
  });
}

function showLoveEasterEgg() {
  showEasterOverlay({
    icon: "💜",
    title: "토닥토닥",
    body: "오늘 하루도 애쓴 당신, 꼭 안아주고 싶어요.",
    emojis: ["💜", "🩷", "💞", "✨"],
  });
}

function showYandereEasterEgg() {
  showEasterOverlay({
    icon: "👁️",
    title: "...어디 갔었어요?",
    body: "걱정했잖아요. 이제 어디도 가지 마요.<br />저만 바라봐 주세요, 알았죠?",
    emojis: ["🖤", "🔒", "👁️", "✦"],
  });
}

function showKBOEasterEgg() {
  showEasterOverlay({
    icon: "⚾",
    title: "오늘 경기도 한 편의 실패작이었네요",
    body: "9회말 2아웃에서도 역전을 믿었잖아요.<br />그게 지든 이기든, 내일 또 경기가 있다는 거예요.",
    emojis: ["⚾", "🧢", "🔥", "🏟️"],
  });
}

function showLottoEasterEgg() {
  showEasterOverlay({
    icon: "🎟️",
    title: "이번 주도 5개 틀렸네요",
    body: "그래도 인생 뭐 있나요, 1등은 다음 주에.<br />이것도 당신의 소중한 실패작으로 기록해둘게요.",
    emojis: ["🎟️", "💸", "🍀", "✨"],
  });
}

function showDietEasterEgg() {
  showEasterOverlay({
    icon: "🍰",
    title: "다이어트는 내일부터죠",
    body: "오늘 먹은 건 내일의 제가 책임질 거예요.<br />일단 오늘은 맛있게 먹었으니 그걸로 충분해요.",
    emojis: ["🍰", "🍔", "🧁", "😋"],
  });
}

const KBO_TEAM_EASTER_EGGS = [
  {
    keys: ["b", "e", "a", "r", "s"],
    icon: "🐻",
    title: "화수분 야구의 전설이죠",
    body: "어디서 또 이런 선수가 나타난 거예요?<br />두산은 역시 화수분이에요.",
    emojis: ["🐻", "⚾", "🧢", "✨"],
  },
  {
    keys: ["t", "w", "i", "n", "s"],
    icon: "🏆",
    title: "이제 LG는 LG 안 해요",
    body: "신바람 야구로 드디어 증명했잖아요.<br />그 오랜 기다림, 다 보람 있었어요.",
    emojis: ["🏆", "💙", "⚾", "✨"],
  },
  {
    keys: ["t", "i", "g", "e", "r", "s"],
    icon: "🐯",
    title: "타이거즈는 원래 가을의 전설이죠",
    body: "V12을 향해 가는 중인 거, 다 알고 있어요.",
    emojis: ["🐯", "⚾", "🔥", "✨"],
  },
  {
    keys: ["l", "i", "o", "n", "s"],
    icon: "🦁",
    title: "왕조의 자존심이잖아요",
    body: "사자후 한 번 질러볼까요. 삼성은 늘 그래왔으니까요.",
    emojis: ["🦁", "⚾", "👑", "✨"],
  },
  {
    keys: ["g", "i", "a", "n", "t", "s"],
    icon: "⚓",
    title: "DTD요? 그래도 사직 함성은 최고죠",
    body: "오늘 지더라도, 내일 다시 응원하면 되잖아요.",
    emojis: ["⚓", "⚾", "🔥", "✨"],
  },
  {
    keys: ["h", "e", "r", "o", "e", "s"],
    icon: "🦸",
    title: "신인 발굴은 역시 히어로즈죠",
    body: "복덩이들이 가득한 팀, 올해는 누가 터질까요.",
    emojis: ["🦸", "⚾", "⭐", "✨"],
  },
  {
    keys: ["e", "a", "g", "l", "e", "s"],
    icon: "🦅",
    title: "한화는 사랑이니까요",
    body: "지더라도 응원하는 마음은 변하지 않잖아요.<br />그게 진짜 팬이죠.",
    emojis: ["🦅", "🧡", "⚾", "✨"],
  },
  {
    keys: ["d", "i", "n", "o", "s"],
    icon: "🦖",
    title: "공룡은 쉬지 않아요",
    body: "창단 10년도 안 돼서 우승했잖아요.<br />그 저력, 어디 안 가요.",
    emojis: ["🦖", "⚾", "💚", "✨"],
  },
  {
    keys: ["l", "a", "n", "d", "e", "r", "s"],
    icon: "⚡",
    title: "쓱― 하고 이기는 거죠",
    body: "최강 몬스터즈, 오늘도 화이팅이에요.",
    emojis: ["⚡", "⚾", "🔴", "✨"],
  },
  {
    keys: ["w", "i", "z"],
    icon: "🧙",
    title: "위즈는 매직이잖아요",
    body: "마법처럼 이기는 날, 오늘일지도 몰라요.",
    emojis: ["🧙", "⚾", "✨", "🌟"],
  },
];

function showReverseEasterEgg() {
  document.body.style.transition = "transform 0.4s ease";
  document.body.style.transform = "rotate(180deg)";
  setTimeout(() => {
    document.body.style.transform = "";
  }, 1500);
}

const EASTER_SEQUENCES = [
  {
    keys: ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"],
    action: showKonamiEasterEgg,
  },
  { keys: ["s", "a", "d"], action: showSadEasterEgg },
  { keys: ["l", "o", "v", "e"], action: showLoveEasterEgg },
  { keys: ["m", "i", "n", "e"], action: showYandereEasterEgg },
  { keys: ["k", "b", "o"], action: showKBOEasterEgg },
  { keys: ["l", "o", "t", "t", "o"], action: showLottoEasterEgg },
  { keys: ["d", "i", "e", "t"], action: showDietEasterEgg },
  ...KBO_TEAM_EASTER_EGGS.map((team) => ({
    keys: team.keys,
    action: () =>
      showEasterOverlay({ icon: team.icon, title: team.title, body: team.body, emojis: team.emojis }),
  })),
  {
    keys: ["arrowdown", "arrowdown", "arrowup", "arrowup", "arrowright", "arrowleft", "arrowright", "arrowleft", "a", "b"],
    action: showReverseEasterEgg,
  },
];
let easterKeyBuffer = [];

document.addEventListener("keydown", (e) => {
  easterKeyBuffer.push(e.key.toLowerCase());
  if (easterKeyBuffer.length > 20) easterKeyBuffer.shift();

  for (const seq of EASTER_SEQUENCES) {
    const tail = easterKeyBuffer.slice(-seq.keys.length);
    if (tail.length === seq.keys.length && tail.every((k, i) => k === seq.keys[i])) {
      easterKeyBuffer = [];
      seq.action();
      break;
    }
  }
});

if (getToken()) {
  renderMainView();
} else {
  renderAuthView();
}
