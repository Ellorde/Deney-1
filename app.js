/**
 * MetinAnaliz Lab — Ana Uygulama Denetleyicisi (8 Modül)
 */

(function () {
  const HISTORY_KEY = "metinanaliz_history_v2";
  const COMPARE_HISTORY_KEY = "metinanaliz_compare_history_v1";
  const SURVEY_KEY = "metinanaliz_survey_v2";
  const USERS_KEY = "metinanaliz_users_v1";
  const CURRENT_USER_KEY = "metinanaliz_current_user_v1";
  const ADMIN_PASS = "P912";

  const MODULE_META = {
    input: {
      title: "1. Metin Giriş ve Analiz Modülü",
      subtitle: "Metninizi yapıştırın veya dosya yükleyin, başlık belirleyip otomatik analizi başlatın."
    },
    lexical: {
      title: "2. Sözcük Varlığı Analizi",
      subtitle: "Toplam ve farklı kelime oranları, tekrar eden sözcükler, sözcük türleri ve deyim/kalıplaşmış ifadeler."
    },
    sentence: {
      title: "3. Cümle ve Anlatım Analizi",
      subtitle: "Ortalama cümle uzunluğu, kısa/uzun oranı, ritim değişkenliği, bağlaçlar ve tekrarlanan kalıplar."
    },
    expression: {
      title: "4. Anlatım ve Özgünlük Analizi",
      subtitle: "Betimlemeler, 5 duyu unsuru, duygu bildiren sözcükler ve söz sanatları incelemesi."
    },
    classification: {
      title: "5. İnsan-Yapay Zekâ Metin Sınıflandırma",
      subtitle: "Olasılıksal ve güven düzeyli sınıflandırma; kesin hüküm yerine tahmini kaynak değerlendirmesi."
    },
    compare: {
      title: "6. Karşılaştırmalı Metin Analizi",
      subtitle: "İki farklı metnin kelime çeşitliliği, cümle yapısı ve anlamsal/üslupsal farklılıkları."
    },
    history: {
      title: "Geçmiş — Analiz ve Karşılaştırma Kayıtları",
      subtitle: "Başlık verdiğiniz tüm önceki analiz ve karşılaştırmalara buradan ulaşabilirsiniz."
    },
    survey: {
      title: "7. Öğrenci Tutum ve Değerlendirme Modülü",
      subtitle: "10 Likert + 1 açık uçlu sorudan oluşan öğrenci tutum anketi ve ortalama sonuçları."
    },
    report: {
      title: "8. Raporlama ve Sonuç Ekranı",
      subtitle: "Otomatik analiz raporu, gerekçe paragrafı, grafikler ve Excel/CSV dışa aktarımı."
    },
    admin: {
      title: "Yönetici Paneli (Anonim)",
      subtitle: "Kimlikler gizli tutularak ortalama anket yanıtları ve ilgi alanı (konu) dağılımları."
    }
  };

  const state = {
    activeModule: "input",
    currentAnalysis: null,
    history: loadJSON(HISTORY_KEY, []),
    comparisonHistory: loadJSON(COMPARE_HISTORY_KEY, []),
    comparison: null,
    surveyResponses: loadJSON(SURVEY_KEY, []),
    users: loadJSON(USERS_KEY, []),
    currentUser: loadJSON(CURRENT_USER_KEY, null),
    adminUnlocked: false,
    historyTab: "analyses",
    pendingOnboardingUser: null
  };

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      /* ignore quota errors */
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg, type = "") {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.className = "toast show" + (type ? ` ${type}` : "");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.className = "toast";
    }, 3400);
  }

  // --- Navigation ---
  const ANALYSIS_SUBMODS = ["lexical", "sentence", "expression"];
  let lastAnalysisSubmod = "lexical";
  let deferredInstallPrompt = null;

  function syncMobileNav(modId) {
    // Sub-tabs bar visibility (only for modules 2, 3, 4 on mobile / phone preview)
    const subtabs = document.getElementById("mobile-subtabs");
    const isSub = ANALYSIS_SUBMODS.includes(modId);
    if (isSub) lastAnalysisSubmod = modId;
    if (subtabs) {
      const showSub = isSub && (window.innerWidth <= 860 || document.body.classList.contains("phone-preview"));
      subtabs.classList.toggle("visible", showSub);
      subtabs.querySelectorAll(".subtab-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.module === modId);
      });
    }

    // Highlight active bottom nav tab
    document.querySelectorAll(".bottom-nav-item").forEach((b) => {
      const key = b.dataset.bnav;
      const active =
        key === modId ||
        (key === "analysis" && isSub) ||
        (key === "more" && (modId === "survey" || modId === "report" || modId === "history" || modId === "admin"));
      b.classList.toggle("active", active);
    });
  }

  function openMoreSheet() {
    const sub = document.getElementById("sheet-api-sub");
    if (sub) {
      sub.textContent = GeminiService.isConfigured()
        ? `Canlı: ${GeminiService.getModel()}`
        : "Yerel Ön Analiz Modu";
    }
    const badge = document.getElementById("sheet-survey-badge");
    if (badge) badge.textContent = state.surveyResponses.length;
    document.getElementById("more-sheet-backdrop").classList.add("open");
  }

  function closeMoreSheet() {
    document.getElementById("more-sheet-backdrop").classList.remove("open");
  }

  function openInstallModal() {
    document.getElementById("pwa-native-install-wrap").style.display = deferredInstallPrompt ? "block" : "none";
    document.getElementById("install-modal").classList.add("open");
  }

  function closeInstallModal() {
    document.getElementById("install-modal").classList.remove("open");
  }

  function togglePhonePreview(force) {
    const next = typeof force === "boolean" ? force : !document.body.classList.contains("phone-preview");
    document.body.classList.toggle("phone-preview", next);
    syncMobileNav(state.activeModule);
    const scrollTarget = next ? document.querySelector(".main") : window;
    if (scrollTarget) scrollTarget.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchModule(modId) {
    state.activeModule = modId;
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.module === modId);
    });
    document.querySelectorAll(".module-panel").forEach((p) => {
      p.classList.toggle("active", p.id === `panel-${modId}`);
    });
    const meta = MODULE_META[modId];
    if (meta) {
      document.getElementById("page-title").textContent = meta.title;
      document.getElementById("page-subtitle").textContent = meta.subtitle;
    }
    document.getElementById("sidebar").classList.remove("open");
    syncMobileNav(modId);
    if (document.body.classList.contains("phone-preview")) {
      document.querySelector(".main").scrollTop = 0;
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    if (modId === "lexical") renderLexical();
    if (modId === "sentence") renderSentence();
    if (modId === "expression") renderExpression();
    if (modId === "classification") renderClassification();
    if (modId === "compare") refreshCompareSelectors();
    if (modId === "history") renderHistoryModule();
    if (modId === "survey") renderSurvey();
    if (modId === "report") renderReport();
    if (modId === "admin") renderAdminPanel();
  }

  // --- Greeting & Onboarding Helpers ---
  function updateGreetingUI() {
    const nameEl = document.getElementById("user-greeting-name");
    if (!nameEl) return;
    if (state.currentUser && state.currentUser.ad) {
      nameEl.textContent = state.currentUser.ad;
    } else {
      nameEl.textContent = "Misafir";
    }
  }

  function updateAdminButtonsUI() {
    const sideBtn = document.getElementById("sidebar-admin-btn");
    const mobBtn = document.getElementById("mobile-admin-btn");
    if (sideBtn) {
      sideBtn.classList.toggle("unlocked", state.adminUnlocked);
      sideBtn.innerHTML = state.adminUnlocked
        ? `<span class="admin-lock-icon">🔓</span><span>Yönetici Paneli (Açık)</span>`
        : `<span class="admin-lock-icon">🔒</span><span>Yönetici Paneli</span>`;
    }
    if (mobBtn) {
      mobBtn.textContent = state.adminUnlocked ? "🔓" : "🔒";
    }
  }

  function openOnboarding(prefill = false) {
    const overlay = document.getElementById("onboarding-overlay");
    const step1 = document.getElementById("onboarding-profile-form");
    const step2 = document.getElementById("onboarding-survey-form");
    const chip1 = document.getElementById("step-chip-1");
    const chip2 = document.getElementById("step-chip-2");

    step1.style.display = "block";
    step2.style.display = "none";
    chip1.className = "step-chip active";
    chip2.className = "step-chip";
    document.getElementById("ob-survey-error").style.display = "none";

    if (!prefill) {
      document.getElementById("ob-name").value = "";
      document.getElementById("ob-surname").value = "";
      document.getElementById("ob-grade").value = "";
    }

    renderOnboardingSurveyQuestions();
    overlay.classList.add("open");
  }

  function closeOnboarding() {
    document.getElementById("onboarding-overlay").classList.remove("open");
  }

  function renderOnboardingSurveyQuestions() {
    const list = document.getElementById("onboard-survey-list");
    const scaleLabels = [
      "Kesinlikle Katılmıyorum",
      "Katılmıyorum",
      "Kararsızım",
      "Katılıyorum",
      "Kesinlikle Katılıyorum"
    ];
    list.innerHTML = TurkishNLP.SURVEY_QUESTIONS.map((q) => {
      if (q.type === "open") {
        return `
          <div class="likert-item">
            <div class="likert-q"><strong>${q.id}.</strong> ${esc(q.text)} <span class="req-star">*</span></div>
            <textarea
              id="ob_open_${q.id}"
              name="ob_q${q.id}"
              class="textarea"
              rows="4"
              required
              placeholder="Görüşlerinizi duygu aktarımı, anlatım biçimi, dil bilgisi kuralları ve gramer yapısı açısından kısaca yazınız..."
            ></textarea>
          </div>
        `;
      }
      return `
        <div class="likert-item">
          <div class="likert-q"><strong>${q.id}.</strong> ${esc(q.text)} <span class="req-star">*</span></div>
          <div class="likert-options">
            ${scaleLabels.map((lbl, k) => `
              <div class="likert-opt">
                <input type="radio" id="ob_q${q.id}_${k + 1}" name="ob_q${q.id}" value="${k + 1}" />
                <label for="ob_q${q.id}_${k + 1}"><strong>${k + 1}</strong>${lbl}</label>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }).join("");
  }

  function clearInputModule() {
    document.getElementById("source-text").value = "";
    document.getElementById("user-reasoning").value = "";
    document.getElementById("analysis-title").value = "";
    document.getElementById("user-prediction-range").value = 50;
    document.getElementById("user-prediction-label").textContent = "%50";
    document.getElementById("file-loaded-pill").style.display = "none";
    updatePreStats();
  }

  // --- API Status UI ---
  function updateApiStatusUI() {
    const configured = GeminiService.isConfigured();
    const model = GeminiService.getModel();
    const dot = document.getElementById("api-status-dot");
    const label = document.getElementById("api-status-label");
    const sub = document.getElementById("api-status-sub");
    const pill = document.getElementById("active-engine-pill");

    if (configured) {
      dot.classList.add("online");
      label.textContent = "Gemini API Bağlı";
      sub.innerHTML = `Aktif: <strong>${esc(model)}</strong> + <strong>gemini-decision-2</strong>`;
      pill.textContent = `Canlı: ${model}`;
      pill.className = "pill pill-teal";
    } else {
      dot.classList.remove("online");
      label.textContent = "Yerel Ön Analiz Modu";
      sub.innerHTML = `Gemini API anahtarı girerek <strong>gemini-4-hydrogen</strong> &amp; <strong>gemini-decision-2</strong> ile canlı analiz açın.`;
      pill.textContent = "Yerel Demo";
      pill.className = "pill pill-amber";
    }
  }

  // --- Live Pre-Analysis Counters ---
  function updatePreStats() {
    const text = document.getElementById("source-text").value;
    const stats = TurkishNLP.quickStats(text);
    document.getElementById("pre-words").textContent = stats.words;
    document.getElementById("pre-sentences").textContent = stats.sentences;
    document.getElementById("pre-paragraphs").textContent = stats.paragraphs;
    document.getElementById("pre-chars").textContent = stats.chars;
    document.getElementById("pre-read").textContent = stats.words > 0 ? `${stats.readingMin} dk` : "0 dk";
  }

  // --- Empty State Helper ---
  function emptyStateHtml(moduleTitle) {
    return `
      <div class="empty-state">
        <h3>Henüz analiz edilmiş bir metin yok</h3>
        <p>${esc(moduleTitle)} sonuçlarını görüntülemek için önce <strong>1. Metin Giriş &amp; Tahmin</strong> modülünden bir metin analiz edin veya hazır örneklerden birini yükleyin.</p>
        <div class="flex-row" style="justify-content:center;margin-top:14px;">
          <button class="btn btn-primary" data-goto-input="true">Metin Giriş Modülüne Git</button>
          <button class="btn" data-quick-sample="human">İnsan Örneğini Analiz Et</button>
          <button class="btn" data-quick-sample="ai">YZ Örneğini Analiz Et</button>
        </div>
      </div>
    `;
  }

  function bindEmptyStateButtons(container) {
    container.querySelectorAll("[data-goto-input]").forEach((btn) => {
      btn.addEventListener("click", () => switchModule("input"));
    });
    container.querySelectorAll("[data-quick-sample]").forEach((btn) => {
      btn.addEventListener("click", () => {
        loadSample(btn.dataset.quickSample);
        runAnalysis();
      });
    });
  }

  function loadSample(key) {
    const sample = TurkishNLP.SAMPLES[key];
    if (!sample) return;
    document.getElementById("source-text").value = sample.text;
    document.getElementById("user-prediction-range").value = sample.prediction;
    document.getElementById("user-prediction-label").textContent = `%${sample.prediction}`;
    document.getElementById("user-reasoning").value = sample.reasoning;
    document.getElementById("analysis-title").value = sample.label;
    updatePreStats();
    showToast(`${sample.label} yüklendi.`);
  }

  // --- File Upload (TXT/MD/CSV/JSON + PDF via Gemini API) ---
  async function handleFileUpload(file) {
    if (!file) return;
    const pill = document.getElementById("file-loaded-pill");
    const ext = file.name.split(".").pop().toLowerCase();

    if (ext === "pdf") {
      if (!GeminiService.isConfigured()) {
        showToast("PDF dosyalarını okumak için Gemini API anahtarınızı ekleyin.", "error");
        openApiModal();
        return;
      }
      pill.style.display = "inline-flex";
      pill.textContent = `PDF okunuyor: ${file.name}...`;
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const extracted = await GeminiService.extractTextFromPDF(base64);
        document.getElementById("source-text").value = extracted;
        document.getElementById("analysis-title").value = file.name.replace(/\.[^.]+$/, "");
        updatePreStats();
        pill.textContent = `Yüklendi: ${file.name}`;
        showToast("PDF metni Gemini API ile başarıyla çıkarıldı.", "success");
      } catch (err) {
        pill.style.display = "none";
        showToast(err.message || "PDF okunamadı.", "error");
      }
      return;
    }

    try {
      const text = await file.text();
      document.getElementById("source-text").value = text;
      document.getElementById("analysis-title").value = file.name.replace(/\.[^.]+$/, "");
      updatePreStats();
      pill.style.display = "inline-flex";
      pill.textContent = `Yüklendi: ${file.name}`;
      showToast(`${file.name} başarıyla yüklendi.`, "success");
    } catch {
      showToast("Dosya okunurken hata oluştu.", "error");
    }
  }

  // --- Run Analysis ---
  async function runAnalysis() {
    const customTitle = document.getElementById("analysis-title").value.trim();
    const text = document.getElementById("source-text").value.trim();

    if (TurkishNLP.tokenizeWords(text).length < 5) {
      showToast("Lütfen analiz için en az 5 kelimelik bir metin girin.", "error");
      document.getElementById("source-text").focus();
      return;
    }

    if (!customTitle) {
      showToast("Metni analiz etmeden önce lütfen bir başlık yazın.", "error");
      document.getElementById("analysis-title").focus();
      return;
    }

    const userPred = Number(document.getElementById("user-prediction-range").value);
    const userReason = document.getElementById("user-reasoning").value.trim();

    const btn = document.getElementById("run-analysis-btn");
    const loading = document.getElementById("analysis-loading");
    const loadingText = document.getElementById("analysis-loading-text");

    btn.disabled = true;
    loading.classList.add("active");
    loadingText.textContent = GeminiService.isConfigured()
      ? "Gemini API analizi başlatılıyor..."
      : "Yerel dilbilimsel ön analiz çalışıyor...";

    try {
      const { result, usedGemini, warnings } = await GeminiService.analyzeFullText(
        text,
        userPred,
        userReason,
        (msg) => {
          loadingText.textContent = msg;
        }
      );

      result.meta.title = customTitle;
      result.meta.userId = state.currentUser?.id || "anon";
      result.meta.userName = state.currentUser
        ? `${state.currentUser.ad} ${state.currentUser.soyad}`.trim()
        : "Misafir";
      result.meta.userGrade = state.currentUser?.sinif || "-";
      result.meta.topic = result.meta.topic || TurkishNLP.classifyTopicOffline(text);

      state.currentAnalysis = result;

      // Save to history (keep last 50)
      state.history.unshift(result);
      if (state.history.length > 50) state.history = state.history.slice(0, 50);
      saveJSON(HISTORY_KEY, state.history);

      // Automatically clear input form after classification so user doesn't have to clean manually
      clearInputModule();

      updateBadges();
      renderHistory();
      warnings.forEach((w) => showToast(w, "error"));
      showToast(
        usedGemini
          ? `Gemini API analizi tamamlandı (%${result.classification.aiProbability} YZ). Giriş alanı temizlendi.`
          : `Yerel ön analiz tamamlandı (%${result.classification.aiProbability} YZ). Giriş alanı temizlendi.`,
        "success"
      );

      // Navigate to Classification Module so the user immediately sees the result
      switchModule("classification");
    } catch (err) {
      console.error(err);
      showToast(err.message || "Analiz sırasında bir hata oluştu.", "error");
    } finally {
      btn.disabled = false;
      loading.classList.remove("active");
    }
  }

  function updateBadges() {
    const aiBadge = document.getElementById("nav-ai-badge");
    const bnavAi = document.getElementById("bnav-ai-badge");
    if (state.currentAnalysis) {
      const txt = `%${state.currentAnalysis.classification.aiProbability}`;
      aiBadge.textContent = txt;
      if (bnavAi) {
        bnavAi.textContent = txt;
        bnavAi.style.display = "inline-block";
      }
    } else {
      aiBadge.textContent = "—";
      if (bnavAi) bnavAi.style.display = "none";
    }
    const totalHist = state.history.length + state.comparisonHistory.length;
    const navHist = document.getElementById("nav-history-badge");
    if (navHist) navHist.textContent = totalHist;
    const sheetHist = document.getElementById("sheet-history-badge");
    if (sheetHist) sheetHist.textContent = totalHist;

    document.getElementById("nav-survey-badge").textContent = state.surveyResponses.length;
    const sheetSurvey = document.getElementById("sheet-survey-badge");
    if (sheetSurvey) sheetSurvey.textContent = state.surveyResponses.length;
  }

  // --- Compact Recent History Preview (on Module 1) ---
  function renderHistory() {
    const el = document.getElementById("history-container");
    if (!state.history.length) {
      el.innerHTML = `<div style="color:var(--text-muted);font-size:13px;padding:12px 0;">Henüz kayıtlı analiz bulunmuyor. Analiz ettiğiniz metinler başlıklarıyla burada listelenir.</div>`;
      return;
    }
    const recent = state.history.slice(0, 5);
    const rows = recent
      .map((h, i) => {
        const dt = new Date(h.meta.analyzedAt).toLocaleString("tr-TR", {
          day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
        });
        return `
          <tr>
            <td><strong>${esc(h.meta.title)}</strong><div style="font-size:11px;color:var(--text-muted);">${esc(dt)} · ${esc(h.meta.topic || "Genel / Günlük Yaşam")}</div></td>
            <td class="mono">${h.lexical.totalWords} / ${h.sentence.totalSentences}</td>
            <td class="mono">%${h.userInput.prediction}</td>
            <td class="mono"><strong>%${h.classification.aiProbability}</strong></td>
            <td><button class="btn btn-sm" data-load-hist="${i}">Aç</button></td>
          </tr>
        `;
      })
      .join("");
    el.innerHTML = `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Başlık / Konu</th>
              <th>Kel. / Cüm.</th>
              <th>Tahmininiz</th>
              <th>Sistem YZ %</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
    el.querySelectorAll("[data-load-hist]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.loadHist);
        state.currentAnalysis = state.history[idx];
        updateBadges();
        switchModule("classification");
        showToast("Kayıtlı analiz açıldı.");
      });
    });
  }

  // --- Dedicated History Module (Both Analyses & Comparisons) ---
  function renderHistoryModule() {
    const root = document.getElementById("history-module-content");
    if (!root) return;

    const aCnt = state.history.length;
    const cCnt = state.comparisonHistory.length;

    root.innerHTML = `
      <div class="flex-between mb-12">
        <div class="inline-tabs" style="margin-bottom:0;">
          <button class="inline-tab ${state.historyTab === "analyses" ? "active" : ""}" data-htab="analyses">Analiz Geçmişi (${aCnt})</button>
          <button class="inline-tab ${state.historyTab === "comparisons" ? "active" : ""}" data-htab="comparisons">Karşılaştırma Geçmişi (${cCnt})</button>
        </div>
        <div class="flex-row">
          <button class="btn btn-sm" id="hist-new-analysis-btn">+ Yeni Analiz</button>
          <button class="btn btn-sm btn-danger" id="hist-clear-current-btn">Bu Listeyi Temizle</button>
        </div>
      </div>

      <div class="card">
        ${state.historyTab === "analyses" ? buildAnalysesHistoryTable() : buildComparisonsHistoryTable()}
      </div>
    `;

    root.querySelectorAll("[data-htab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.historyTab = btn.dataset.htab;
        renderHistoryModule();
      });
    });

    document.getElementById("hist-new-analysis-btn").addEventListener("click", () => switchModule("input"));

    document.getElementById("hist-clear-current-btn").addEventListener("click", () => {
      if (state.historyTab === "analyses") {
        state.history = [];
        saveJSON(HISTORY_KEY, state.history);
      } else {
        state.comparisonHistory = [];
        saveJSON(COMPARE_HISTORY_KEY, state.comparisonHistory);
      }
      updateBadges();
      renderHistory();
      renderHistoryModule();
      showToast("Geçmiş listesi temizlendi.");
    });

    root.querySelectorAll("[data-open-analysis]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.openAnalysis);
        state.currentAnalysis = state.history[idx];
        updateBadges();
        switchModule("classification");
        showToast("Önceki analiz açıldı.");
      });
    });

    root.querySelectorAll("[data-del-analysis]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.delAnalysis);
        state.history.splice(idx, 1);
        saveJSON(HISTORY_KEY, state.history);
        updateBadges();
        renderHistory();
        renderHistoryModule();
      });
    });

    root.querySelectorAll("[data-open-cmp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.openCmp);
        const item = state.comparisonHistory[idx];
        if (!item) return;
        state.comparison = item;
        switchModule("compare");
        renderComparisonResults();
        showToast("Önceki karşılaştırma açıldı.");
      });
    });

    root.querySelectorAll("[data-del-cmp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.delCmp);
        state.comparisonHistory.splice(idx, 1);
        saveJSON(COMPARE_HISTORY_KEY, state.comparisonHistory);
        updateBadges();
        renderHistoryModule();
      });
    });
  }

  function buildAnalysesHistoryTable() {
    if (!state.history.length) {
      return `<div class="empty-state" style="border:none;padding:30px;"><h3>Henüz analiz kaydı yok</h3><p>1. Modülden başlık vererek analiz yaptığınız metinler burada saklanır.</p></div>`;
    }
    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Başlık</th>
              <th>Konu</th>
              <th>Kullanıcı</th>
              <th>Tarih</th>
              <th>Kelime</th>
              <th>Tahmin</th>
              <th>Sistem YZ %</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${state.history.map((h, i) => `
              <tr>
                <td><strong>${esc(h.meta.title)}</strong></td>
                <td><span class="pill">${esc(h.meta.topic || "Genel / Günlük Yaşam")}</span></td>
                <td>${esc(h.meta.userName || "—")}<div style="font-size:11px;color:var(--text-muted);">${esc(h.meta.userGrade || "")}</div></td>
                <td class="mono" style="font-size:12px;">${new Date(h.meta.analyzedAt).toLocaleDateString("tr-TR")}</td>
                <td class="mono">${h.lexical.totalWords}</td>
                <td class="mono">%${h.userInput.prediction}</td>
                <td class="mono"><strong>%${h.classification.aiProbability}</strong></td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-sm" data-open-analysis="${i}">Aç</button>
                  <button class="btn btn-sm btn-danger" data-del-analysis="${i}">Sil</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function buildComparisonsHistoryTable() {
    if (!state.comparisonHistory.length) {
      return `<div class="empty-state" style="border:none;padding:30px;"><h3>Henüz karşılaştırma kaydı yok</h3><p>6. Modülden başlık vererek karşılaştırdığınız metinler burada saklanır.</p></div>`;
    }
    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Karşılaştırma Başlığı</th>
              <th>Kullanıcı</th>
              <th>Tarih</th>
              <th>Sözcüksel Benzerlik</th>
              <th>Anlamsal</th>
              <th>YZ Farkı</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${state.comparisonHistory.map((c, i) => `
              <tr>
                <td><strong>${esc(c.title)}</strong><div style="font-size:11px;color:var(--text-muted);">${esc(c.a.meta.topic || "")} vs. ${esc(c.b.meta.topic || "")}</div></td>
                <td>${esc(c.userName || "—")}<div style="font-size:11px;color:var(--text-muted);">${esc(c.userGrade || "")}</div></td>
                <td class="mono" style="font-size:12px;">${new Date(c.createdAt).toLocaleDateString("tr-TR")}</td>
                <td class="mono">%${c.lexicalSim.jaccard}</td>
                <td class="mono">${c.semanticSim !== null ? `%${c.semanticSim}` : "—"}</td>
                <td class="mono">${Math.abs(c.a.classification.aiProbability - c.b.classification.aiProbability)} puan</td>
                <td style="white-space:nowrap;">
                  <button class="btn btn-sm" data-open-cmp="${i}">Aç</button>
                  <button class="btn btn-sm btn-danger" data-del-cmp="${i}">Sil</button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- Module 2: Sözcük Varlığı Analizi ---
  function renderLexical() {
    const root = document.getElementById("lexical-content");
    const a = state.currentAnalysis;
    if (!a) {
      root.innerHTML = emptyStateHtml("Sözcük Varlığı Analizi");
      bindEmptyStateButtons(root);
      return;
    }

    const pos = a.lexical.pos;
    const posItems = [
      { label: "İsim", value: pos.isim, color: "#0f766e" },
      { label: "Fiil", value: pos.fiil, color: "#334155" },
      { label: "Sıfat", value: pos.sifat, color: "#b45309" },
      { label: "Zarf", value: pos.zarf, color: "#4f46e5" }
    ];

    const repeatedItems = a.lexical.repeatedWords.slice(0, 10).map((w) => ({
      label: w.kelime,
      value: w.sayi,
      color: "#0f766e"
    }));

    root.innerHTML = `
      <div class="grid grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Toplam Kelime Sayısı</span>
          <span class="kpi-value">${a.lexical.totalWords}</span>
          <span class="kpi-meta">Ort. uzunluk: ${a.lexical.avgWordLen} harf</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Farklı Kelime (Tekil)</span>
          <span class="kpi-value teal">${a.lexical.uniqueWords}</span>
          <span class="kpi-meta">1 kez geçen: ${a.lexical.hapaxCount} kelime</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Farklı Kelime Oranı (TTR)</span>
          <span class="kpi-value">%${a.lexical.ttr}</span>
          <span class="kpi-meta">${a.lexical.ttr >= 68 ? "Yüksek çeşitlilik" : a.lexical.ttr >= 52 ? "Orta çeşitlilik" : "Düşük çeşitlilik"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Deyim / Kalıplaşmış İfade</span>
          <span class="kpi-value amber">${a.lexical.idioms.length}</span>
          <span class="kpi-meta">Kaynak: ${pos.source === "gemini" ? "Gemini Dilbilim" : "Yerel Sözlük"}</span>
        </div>
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Sözcük Türleri Dağılımı</h3>
              <p class="card-desc">İsim, fiil, sıfat ve zarf kullanımı (${pos.source === "gemini" ? "Gemini tarafından etiketlendi" : "yerel ek/sözlük tahmini"}).</p>
            </div>
          </div>
          <div class="chart-box" id="chart-pos"></div>
          <div class="mt-12" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:12px;">
            <div><strong>İsim örnekleri:</strong> ${esc((pos.examples.isim || []).slice(0, 6).join(", ") || "—")}</div>
            <div><strong>Fiil örnekleri:</strong> ${esc((pos.examples.fiil || []).slice(0, 6).join(", ") || "—")}</div>
            <div><strong>Sıfat örnekleri:</strong> ${esc((pos.examples.sifat || []).slice(0, 6).join(", ") || "—")}</div>
            <div><strong>Zarf örnekleri:</strong> ${esc((pos.examples.zarf || []).slice(0, 6).join(", ") || "—")}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">En Sık Tekrar Eden Kelimeler</h3>
              <p class="card-desc">Bağlaç/edat gibi işlev sözcükleri hariç içerik kelimeleri.</p>
            </div>
          </div>
          <div class="chart-box" id="chart-repeated"></div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Tekrar Eden Kelimeler Tablosu</h3>
          </div>
          ${
            a.lexical.repeatedWords.length
              ? `<div class="table-wrap"><table class="table"><thead><tr><th>Kelime</th><th>Tekrar</th><th>Metin Oranı</th></tr></thead><tbody>` +
                a.lexical.repeatedWords.map((w) => `<tr><td><strong>${esc(w.kelime)}</strong></td><td class="mono">${w.sayi}</td><td class="mono">%${w.oran}</td></tr>`).join("") +
                `</tbody></table></div>`
              : `<div style="color:var(--text-muted);font-size:13px;">Belirgin kelime tekrarı tespit edilmedi.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Deyim, Atasözü ve Kalıplaşmış İfadeler</h3>
          </div>
          ${
            a.lexical.idioms.length
              ? `<div class="finding-list">` +
                a.lexical.idioms.map((id) => `
                  <div class="finding-item">
                    <div class="finding-head">
                      <strong>${esc(id.ifade)}</strong>
                      <span class="pill pill-amber">${esc(id.tur)}</span>
                    </div>
                    <div class="finding-note">${esc(id.aciklama || "")}</div>
                  </div>
                `).join("") +
                `</div>`
              : `<div style="color:var(--text-muted);font-size:13px;">Belirgin deyim, atasözü veya kalıplaşmış ifade bulunmadı.</div>`
          }
        </div>
      </div>
    `;

    Charts.renderHorizontalBar(document.getElementById("chart-pos"), posItems, { labelWidth: 72 });
    Charts.renderHorizontalBar(document.getElementById("chart-repeated"), repeatedItems, { labelWidth: 112 });
  }

  // --- Module 3: Cümle ve Anlatım Analizi ---
  function renderSentence() {
    const root = document.getElementById("sentence-content");
    const a = state.currentAnalysis;
    if (!a) {
      root.innerHTML = emptyStateHtml("Cümle ve Anlatım Analizi");
      bindEmptyStateButtons(root);
      return;
    }
    const s = a.sentence;

    root.innerHTML = `
      <div class="grid grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Toplam Cümle</span>
          <span class="kpi-value">${s.totalSentences}</span>
          <span class="kpi-meta">${s.paragraphs} paragraf</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ortalama Cümle Uz.</span>
          <span class="kpi-value teal">${s.avgLength}</span>
          <span class="kpi-meta">Min: ${s.minLength} / Maks: ${s.maxLength} kel.</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ritim Değişkenliği (SS)</span>
          <span class="kpi-value amber">${s.burstiness}</span>
          <span class="kpi-meta">${s.burstiness >= 7 ? "İnsan benzeri değişken ritim" : s.burstiness >= 4.5 ? "Orta düzey ritim" : "Tekdüze ritim"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Bağlaç &amp; Geçiş İfadesi</span>
          <span class="kpi-value indigo">${s.connectorTotal}</span>
          <span class="kpi-meta">Cümle başı: ${(s.connectorTotal / Math.max(1, s.totalSentences)).toFixed(2)}</span>
        </div>
      </div>

      <div class="grid grid-asymmetric mb-16">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Cümle Uzunluğu Ritmi (Burstiness Grafiği)</h3>
              <p class="card-desc">Yeşil: Kısa (≤8 kel.) · Gri: Orta (9–19 kel.) · Turuncu: Uzun (≥20 kel.) · Kesikli çizgi: Ortalama</p>
            </div>
          </div>
          <div class="chart-box" id="chart-rhythm"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Kısa / Orta / Uzun Cümle Oranı</h3>
          </div>
          <div class="chart-box" id="chart-sent-donut"></div>
          <div class="chart-legend" style="justify-content:center;">
            <span class="legend-item"><span class="legend-swatch" style="background:#0f766e;"></span>Kısa (%${s.shortRatio})</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#475569;"></span>Orta (%${s.mediumRatio})</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#b45309;"></span>Uzun (%${s.longRatio})</span>
          </div>
          <div class="callout mt-12" style="font-size:12.5px;">${esc(s.structureDiversity)}</div>
        </div>
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Bağlaç ve Geçiş İfadeleri</h3>
          </div>
          ${
            s.connectors.length
              ? `<div class="chip-list">` +
                s.connectors.map((c) => `<span class="chip">${esc(c.ifade)} <strong>×${c.sayi}</strong></span>`).join("") +
                `</div>`
              : `<div style="color:var(--text-muted);font-size:13px;">Belirgin bağlaç/geçiş ifadesi saptanmadı.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Tekrarlanan Anlatım Kalıpları</h3>
          </div>
          ${
            s.repeatedPatterns.length
              ? `<div class="chip-list">` +
                s.repeatedPatterns.map((p) => `<span class="chip">"${esc(p.kalip)}" <strong>×${p.sayi}</strong></span>`).join("") +
                `</div>`
              : `<div style="color:var(--text-muted);font-size:13px;">Tekrarlanan 2–3 kelimelik anlatım kalıbı saptanmadı.</div>`
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Cümle Bazlı Uzunluk Dökümü</h3>
        </div>
        <div class="sentence-list">
          ${s.details.map((d) => `
            <div class="sentence-item ${d.category}">
              <div><strong>#${d.index}</strong> ${esc(d.text)}</div>
              <span class="sentence-len">${d.length} kel.</span>
            </div>
          `).join("")}
        </div>
      </div>
    `;

    Charts.renderSentenceRhythm(document.getElementById("chart-rhythm"), s.details);
    Charts.renderDonut(
      document.getElementById("chart-sent-donut"),
      [
        { value: s.shortCount, color: "#0f766e" },
        { value: s.mediumCount, color: "#475569" },
        { value: s.longCount, color: "#b45309" }
      ],
      `${s.avgLength}`,
      "ort. kelime"
    );
  }

  // --- Module 4: Anlatım ve Özgünlük Analizi ---
  function renderExpression() {
    const root = document.getElementById("expression-content");
    const a = state.currentAnalysis;
    if (!a) {
      root.innerHTML = emptyStateHtml("Anlatım ve Özgünlük Analizi");
      bindEmptyStateButtons(root);
      return;
    }
    const e = a.expression;
    const senseLabels = [
      { key: "gorme", label: "Görme" },
      { key: "isitme", label: "İşitme" },
      { key: "koklama", label: "Koklama" },
      { key: "dokunma", label: "Dokunma" },
      { key: "tatma", label: "Tatma" }
    ];
    const totalSensory = Object.values(e.sensoryCounts).reduce((x, y) => x + y, 0);

    root.innerHTML = `
      <div class="grid grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Anlatım Çeşitliliği</span>
          <span class="kpi-value teal">${e.varietyScore}/100</span>
          <span class="kpi-meta">${e.varietyScore >= 65 ? "Zengin & Özgün" : e.varietyScore >= 40 ? "Orta Düzey" : "Sınırlı / Şablon"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Duyusal Unsur Sayısı</span>
          <span class="kpi-value">${totalSensory}</span>
          <span class="kpi-meta">5 duyu taraması</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Duygu Bildiren Kelime</span>
          <span class="kpi-value indigo">${e.emotions.length}</span>
          <span class="kpi-meta">Farklı duygu sözcüğü</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Söz Sanatı Adayı</span>
          <span class="kpi-value amber">${e.figuresOfSpeech.length}</span>
          <span class="kpi-meta">Benzetme, kişileştirme, mecaz</span>
        </div>
      </div>

      <div class="callout mb-16">
        <strong>Anlatım Çeşitliliği Değerlendirmesi:</strong> ${esc(e.varietyAssessment)}
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Duyusal Unsurlar Profili (5 Duyu)</h3>
              <p class="card-desc">Görme, işitme, koklama, dokunma ve tatma imgelerinin dağılımı.</p>
            </div>
          </div>
          <div class="chart-box" id="chart-sensory-radar"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Tespit Edilen Duyusal İfadeler</h3>
          </div>
          <div class="finding-list">
            ${senseLabels.map((sl) => {
              const list = e.sensory[sl.key] || [];
              return `
                <div class="finding-item">
                  <div class="finding-head">
                    <strong>${sl.label}</strong>
                    <span class="pill ${list.length ? "pill-teal" : ""}">${list.length} öğe</span>
                  </div>
                  <div class="finding-note">${list.length ? esc(list.join(", ")) : "Belirgin ifade tespit edilmedi."}</div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Betimleyici ve Duygu Bildiren İfadeler</h3>
          </div>
          <div class="field">
            <label>Duygu Bildiren Kelimeler</label>
            ${
              e.emotions.length
                ? `<div class="chip-list">` +
                  e.emotions.map((em) => `<span class="chip">${esc(em.kelime)} <strong>×${em.sayi}</strong></span>`).join("") +
                  `</div>`
                : `<span class="field-hint">Duygu bildiren belirgin sözcük saptanmadı.</span>`
            }
          </div>
          <div class="field mt-16">
            <label>Betimleyici İfadeler</label>
            ${
              e.descriptive.length
                ? `<div class="chip-list">` +
                  e.descriptive.map((d) => `<span class="chip" title="${esc(d.not || "")}">${esc(d.ifade)}</span>`).join("") +
                  `</div>`
                : `<span class="field-hint">Belirgin betimleyici ifade saptanmadı.</span>`
            }
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Söz Sanatları (Benzetme, Kişileştirme, Mecaz)</h3>
          </div>
          ${
            e.figuresOfSpeech.length
              ? `<div class="finding-list">` +
                e.figuresOfSpeech.map((f) => `
                  <div class="finding-item">
                    <div class="finding-head">
                      <span class="pill pill-indigo">${esc(f.tur)}</span>
                    </div>
                    <div class="finding-quote">"${esc(f.alinti)}"</div>
                    <div class="finding-note">${esc(f.aciklama || "")}</div>
                  </div>
                `).join("") +
                `</div>`
              : `<div style="color:var(--text-muted);font-size:13px;">Belirgin benzetme, kişileştirme veya mecaz tespit edilmedi.</div>`
          }
        </div>
      </div>
    `;

    Charts.renderRadar(
      document.getElementById("chart-sensory-radar"),
      senseLabels.map((s) => s.label),
      [{
        name: "Duyusal Yoğunluk",
        values: senseLabels.map((s) => e.sensoryCounts[s.key] || 0),
        color: "#0f766e",
        fill: "rgba(15, 118, 110, 0.2)"
      }],
      Math.max(3, ...Object.values(e.sensoryCounts))
    );
  }

  // --- Module 5: İnsan-Yapay Zekâ Metin Sınıflandırma ---
  function renderClassification() {
    const root = document.getElementById("classification-content");
    const a = state.currentAnalysis;
    if (!a) {
      root.innerHTML = emptyStateHtml("İnsan-Yapay Zekâ Sınıflandırma");
      bindEmptyStateButtons(root);
      return;
    }

    const c = a.classification;
    const diff = Math.abs(a.userInput.prediction - c.aiProbability);
    const closerLabel = c.aiProbability >= 55 ? "Yapay Zekâ" : c.aiProbability <= 45 ? "İnsan" : "Sınırda / Karma";
    const closerClass = c.aiProbability >= 55 ? "pill-amber" : c.aiProbability <= 45 ? "pill-teal" : "pill-indigo";

    root.innerHTML = `
      <div class="callout callout-amber mb-16">
        <strong>Önemli Metodolojik Not:</strong> ${esc(c.disclaimer)}
        <span style="display:block;margin-top:4px;font-size:12px;">Motor: <strong>${esc(c.engine)}</strong></span>
      </div>

      <div class="grid grid-asymmetric mb-16">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Olasılık Dağılımı ve Güven Düzeyi</h3>
              <p class="card-desc">Tahmini kaynak: <span class="pill ${closerClass}">${esc(c.sourceLabel)}</span></p>
            </div>
            <span class="pill pill-indigo">Güven: %${c.confidence}</span>
          </div>
          <div class="grid grid-2" style="align-items:center;">
            <div class="chart-box" id="chart-class-donut"></div>
            <div>
              <div class="meter-row">
                <div class="meter-label"><span>Yapay Zekâ Olasılığı</span><span class="mono">%${c.aiProbability}</span></div>
                <div class="meter-track"><div class="meter-fill" style="width:${c.aiProbability}%;background:#b45309;"></div></div>
              </div>
              <div class="meter-row">
                <div class="meter-label"><span>İnsan Yazımı Olasılığı</span><span class="mono">%${c.humanProbability}</span></div>
                <div class="meter-track"><div class="meter-fill" style="width:${c.humanProbability}%;background:#0f766e;"></div></div>
              </div>
              <div class="meter-row">
                <div class="meter-label"><span>Özgünlük Rubriği (0–3)</span><span class="mono">${c.originalityRubric} / 3</span></div>
                <div class="meter-track"><div class="meter-fill" style="width:${(c.originalityRubric / 3) * 100}%;background:#4f46e5;"></div></div>
              </div>
              <div class="meter-row">
                <div class="meter-label"><span>Doğallık Rubriği (0–3)</span><span class="mono">${c.naturalnessRubric} / 3</span></div>
                <div class="meter-track"><div class="meter-fill" style="width:${(c.naturalnessRubric / 3) * 100}%;background:#334155;"></div></div>
              </div>
            </div>
          </div>
        </div>

        <div class="card card-warm">
          <div class="card-header">
            <h3 class="card-title">Tahmininiz vs Sistem Tahmini</h3>
          </div>
          <div class="grid grid-2 mb-12">
            <div class="kpi-card" style="text-align:center;">
              <span class="kpi-label">Sizin Tahmininiz</span>
              <span class="kpi-value indigo">%${a.userInput.prediction}</span>
              <span class="kpi-meta">YZ tahmini</span>
            </div>
            <div class="kpi-card" style="text-align:center;">
              <span class="kpi-label">Sistem Tahmini</span>
              <span class="kpi-value amber">%${c.aiProbability}</span>
              <span class="kpi-meta">Fark: ${diff} puan</span>
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--text-secondary);">
            <strong>Sizin gerekçeniz:</strong> ${esc(a.userInput.reasoning || "(Girilmedi)")}
          </div>
          <div class="mt-12">
            <span class="pill ${closerClass}">Daha yakın kaynak: ${closerLabel}</span>
          </div>
        </div>
      </div>

      <div class="card mb-16">
        <div class="card-header">
          <h3 class="card-title">Sınıflandırmayı Etkileyen Dilsel Göstergeler</h3>
        </div>
        ${
          c.signals.length
            ? `<div class="grid grid-2">` +
              c.signals.map((sig) => `
                <div class="finding-item" style="border-left:4px solid ${sig.yon === "ai" ? "#b45309" : "#0f766e"};">
                  <div class="finding-head">
                    <span class="pill ${sig.yon === "ai" ? "pill-amber" : "pill-teal"}">${sig.yon === "ai" ? "Yapay Zekâ Göstergesi" : "İnsan Yazımı Göstergesi"}</span>
                  </div>
                  <div style="font-size:13px;">${esc(sig.etiket)}</div>
                </div>
              `).join("") +
              `</div>`
            : `<div style="color:var(--text-muted);font-size:13px;">Ek gösterge listelenmedi.</div>`
        }
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Neden Bu Yüzde Verildi? (Gerekçe Paragrafı)</h3>
            <p class="card-desc">Tahmininiz ve dilsel veriler birlikte değerlendirilerek oluşturuldu.</p>
          </div>
          <button class="btn btn-sm btn-soft" id="goto-report-from-cls">Tam Raporu Gör</button>
        </div>
        <div class="rationale-box">${esc(a.report.rationaleParagraph)}</div>
      </div>
    `;

    Charts.renderDonut(
      document.getElementById("chart-class-donut"),
      [
        { value: c.aiProbability, color: "#b45309" },
        { value: c.humanProbability, color: "#0f766e" }
      ],
      `%${c.aiProbability}`,
      "YZ olasılığı"
    );

    document.getElementById("goto-report-from-cls").addEventListener("click", () => switchModule("report"));
  }

  // --- Module 6: Karşılaştırmalı Metin Analizi ---
  function refreshCompareSelectors() {
    const selA = document.getElementById("compare-select-a");
    const selB = document.getElementById("compare-select-b");
    const options = [
      `<option value="">— Seçin veya aşağıya yazın —</option>`,
      `<option value="sample:human">Örnek: İnsan Yazımı (Edebi)</option>`,
      `<option value="sample:ai">Örnek: Yapay Zekâ Tarzı</option>`,
      `<option value="sample:hybrid">Örnek: Karma Öğrenci Metni</option>`,
      ...state.history.map((h, i) => `<option value="hist:${i}">Geçmiş: ${esc(h.meta.title)}</option>`)
    ].join("");
    selA.innerHTML = options;
    selB.innerHTML = options;

    if (!document.getElementById("compare-text-a").value.trim()) {
      document.getElementById("compare-text-a").value = TurkishNLP.SAMPLES.human.text;
      document.getElementById("compare-text-b").value = TurkishNLP.SAMPLES.ai.text;
      selA.value = "sample:human";
      selB.value = "sample:ai";
    }
  }

  function bindCompareSelect(selectId, textareaId) {
    document.getElementById(selectId).addEventListener("change", (e) => {
      const val = e.target.value;
      const ta = document.getElementById(textareaId);
      if (val.startsWith("sample:")) {
        ta.value = TurkishNLP.SAMPLES[val.split(":")[1]].text;
      } else if (val.startsWith("hist:")) {
        const idx = Number(val.split(":")[1]);
        if (state.history[idx]) ta.value = state.history[idx].rawText;
      }
    });
  }

  async function runComparison() {
    const cmpTitle = document.getElementById("compare-title").value.trim();
    const textA = document.getElementById("compare-text-a").value.trim();
    const textB = document.getElementById("compare-text-b").value.trim();
    if (!cmpTitle) {
      showToast("Karşılaştırma için lütfen bir başlık yazın.", "error");
      document.getElementById("compare-title").focus();
      return;
    }
    if (TurkishNLP.tokenizeWords(textA).length < 5 || TurkishNLP.tokenizeWords(textB).length < 5) {
      showToast("Karşılaştırma için her iki metne de en az 5 kelime girin.", "error");
      return;
    }

    const loading = document.getElementById("compare-loading");
    const loadingText = document.getElementById("compare-loading-text");
    const btn = document.getElementById("run-compare-btn");
    btn.disabled = true;
    loading.classList.add("active");
    loadingText.textContent = "Dilsel metrikler hesaplanıyor...";

    try {
      const a = TurkishNLP.analyzeOffline(textA, 50, "");
      const b = TurkishNLP.analyzeOffline(textB, 50, "");
      const lexicalSim = TurkishNLP.computeLexicalSimilarity(textA, textB);
      let semanticSim = null;
      let geminiReport = null;

      if (GeminiService.isConfigured()) {
        loadingText.textContent = "Gemini Embedding & karşılaştırmalı rapor alınıyor...";
        try {
          semanticSim = await GeminiService.computeSemanticSimilarity(textA, textB);
        } catch (err) {
          showToast(`Embedding hesaplanamadı: ${err.message}`, "error");
        }
        try {
          geminiReport = await GeminiService.compareTextsWithGemini(a, b, semanticSim);
        } catch (err) {
          showToast(`Gemini karşılaştırma raporu alınamadı: ${err.message}`, "error");
        }
      }

      const record = {
        id: `CMP-${Date.now()}`,
        title: cmpTitle,
        createdAt: new Date().toISOString(),
        userId: state.currentUser?.id || "anon",
        userName: state.currentUser
          ? `${state.currentUser.ad} ${state.currentUser.soyad}`.trim()
          : "Misafir",
        userGrade: state.currentUser?.sinif || "-",
        a,
        b,
        lexicalSim,
        semanticSim,
        geminiReport
      };

      state.comparison = record;
      state.comparisonHistory.unshift(record);
      if (state.comparisonHistory.length > 50) state.comparisonHistory = state.comparisonHistory.slice(0, 50);
      saveJSON(COMPARE_HISTORY_KEY, state.comparisonHistory);

      document.getElementById("compare-title").value = "";
      updateBadges();
      renderComparisonResults();
      showToast("Karşılaştırma tamamlandı ve Geçmiş bölümüne kaydedildi.", "success");
    } finally {
      btn.disabled = false;
      loading.classList.remove("active");
    }
  }

  function renderComparisonResults() {
    const root = document.getElementById("compare-results");
    if (!state.comparison) {
      root.innerHTML = "";
      return;
    }
    const { a, b, lexicalSim, semanticSim, geminiReport } = state.comparison;

    root.innerHTML = `
      <div class="grid grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Sözcüksel Benzerlik (Jaccard)</span>
          <span class="kpi-value">%${lexicalSim.jaccard}</span>
          <span class="kpi-meta">Ortak kök/kelime örtüşmesi</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Kosinüs (Kelime Frekansı)</span>
          <span class="kpi-value teal">%${lexicalSim.cosine}</span>
          <span class="kpi-meta">${lexicalSim.sharedWords.length} ortak anahtar kelime</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Anlamsal Benzerlik (Gemini)</span>
          <span class="kpi-value indigo">${semanticSim !== null ? `%${semanticSim}` : "—"}</span>
          <span class="kpi-meta">${semanticSim !== null ? "gemini-embedding-001" : "API anahtarı gerekli"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">YZ Olasılığı Farkı</span>
          <span class="kpi-value amber">${Math.abs(a.classification.aiProbability - b.classification.aiProbability)} puan</span>
          <span class="kpi-meta">A: %${a.classification.aiProbability} · B: %${b.classification.aiProbability}</span>
        </div>
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Temel Metrik Karşılaştırması</h3>
          </div>
          <div class="chart-box" id="chart-compare-bar"></div>
          <div class="chart-legend" style="justify-content:center;">
            <span class="legend-item"><span class="legend-swatch" style="background:#0f766e;"></span>Metin A</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#b45309;"></span>Metin B</span>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Karşılaştırmalı Üslup Tablosu</h3>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Metrik</th><th>Metin A</th><th>Metin B</th><th>Fark</th></tr></thead>
              <tbody>
                <tr><td>Kelime Sayısı</td><td class="mono">${a.lexical.totalWords}</td><td class="mono">${b.lexical.totalWords}</td><td class="mono">${a.lexical.totalWords - b.lexical.totalWords}</td></tr>
                <tr><td>Farklı Kelime (TTR)</td><td class="mono">%${a.lexical.ttr}</td><td class="mono">%${b.lexical.ttr}</td><td class="mono">${(a.lexical.ttr - b.lexical.ttr).toFixed(1)}</td></tr>
                <tr><td>Ort. Cümle Uzunluğu</td><td class="mono">${a.sentence.avgLength}</td><td class="mono">${b.sentence.avgLength}</td><td class="mono">${(a.sentence.avgLength - b.sentence.avgLength).toFixed(1)}</td></tr>
                <tr><td>Ritim Değişkenliği (SS)</td><td class="mono">${a.sentence.burstiness}</td><td class="mono">${b.sentence.burstiness}</td><td class="mono">${(a.sentence.burstiness - b.sentence.burstiness).toFixed(2)}</td></tr>
                <tr><td>Bağlaç / Geçiş</td><td class="mono">${a.sentence.connectorTotal}</td><td class="mono">${b.sentence.connectorTotal}</td><td class="mono">${a.sentence.connectorTotal - b.sentence.connectorTotal}</td></tr>
                <tr><td>Anlatım Çeşitliliği</td><td class="mono">${a.expression.varietyScore}</td><td class="mono">${b.expression.varietyScore}</td><td class="mono">${a.expression.varietyScore - b.expression.varietyScore}</td></tr>
                <tr><td>YZ Olasılığı</td><td class="mono">%${a.classification.aiProbability}</td><td class="mono">%${b.classification.aiProbability}</td><td class="mono">${a.classification.aiProbability - b.classification.aiProbability}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Benzerlik ve Farklılık Raporu</h3>
          <span class="pill ${geminiReport ? "pill-teal" : "pill-amber"}">${geminiReport ? "Gemini Raporu" : "Yerel Özet"}</span>
        </div>
        ${
          geminiReport
            ? `
              <p>${esc(geminiReport.ozet)}</p>
              <div class="grid grid-2 mt-12">
                <div class="callout">
                  <strong>Benzerlikler:</strong>
                  <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">${geminiReport.benzerlikler.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
                </div>
                <div class="callout callout-amber">
                  <strong>Farklılıklar:</strong>
                  <ul style="margin:6px 0 0;padding-left:18px;font-size:13px;">${geminiReport.farkliliklar.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
                </div>
              </div>
              <div class="rationale-box mt-12">${esc(geminiReport.uslupYorumu)}</div>
            `
            : `
              <p style="font-size:13.5px;">
                <strong>Metin A</strong> (%${a.lexical.ttr} TTR, SS: ${a.sentence.burstiness}) ile <strong>Metin B</strong> (%${b.lexical.ttr} TTR, SS: ${b.sentence.burstiness}) karşılaştırıldığında,
                kelime çeşitliliği farkı <strong>${Math.abs(a.lexical.ttr - b.lexical.ttr).toFixed(1)} puan</strong>, yapay zekâ olasılığı farkı ise <strong>${Math.abs(a.classification.aiProbability - b.classification.aiProbability)} puan</strong> olarak hesaplanmıştır.
              </p>
              ${lexicalSim.sharedWords.length ? `<div class="mt-12"><strong style="font-size:12.5px;">Ortak Kelimeler:</strong> <div class="chip-list mt-12" style="margin-top:6px;">${lexicalSim.sharedWords.map((w) => `<span class="chip">${esc(w)}</span>`).join("")}</div></div>` : ""}
            `
        }
      </div>
    `;

    Charts.renderGroupedBar(
      document.getElementById("chart-compare-bar"),
      ["TTR %", "Ort. Cümle", "Çeşitlilik", "YZ %"],
      { name: "Metin A", color: "#0f766e", values: [a.lexical.ttr, a.sentence.avgLength, a.expression.varietyScore, a.classification.aiProbability] },
      { name: "Metin B", color: "#b45309", values: [b.lexical.ttr, b.sentence.avgLength, b.expression.varietyScore, b.classification.aiProbability] }
    );
  }

  // --- Module 7: Öğrenci Tutum ve Değerlendirme (10 Likert + 1 Açık Uçlu) ---
  function computeSurveyStats() {
    const likertQs = TurkishNLP.SURVEY_QUESTIONS.filter((q) => q.type !== "open");
    const res = state.surveyResponses;
    const dimMap = { guven: [], ozgunluk: [], farkindalik: [] };
    const perQuestion = likertQs.map((q, qi) => {
      const counts = [0, 0, 0, 0, 0];
      let sum = 0;
      let n = 0;
      res.forEach((r) => {
        const v = Number(r.answers?.[qi]);
        if (v >= 1 && v <= 5) {
          counts[v - 1]++;
          sum += v;
          n++;
          if (dimMap[q.dim]) dimMap[q.dim].push(v);
        }
      });
      const avg = n ? sum / n : 0;
      return { id: q.id, dim: q.dim, label: `${q.id}. ${q.text}`, text: q.text, counts, avg };
    });

    const mean = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    return {
      total: res.length,
      guvenAvg: mean(dimMap.guven),
      ozgunlukAvg: mean(dimMap.ozgunluk),
      farkindalikAvg: mean(dimMap.farkindalik),
      perQuestion,
      openAnswers: res
        .filter((r) => (r.openAnswer || "").trim().length > 0)
        .map((r) => ({
          name: [r.ad, r.soyad].filter(Boolean).join(" ") || r.id,
          grup: r.grup,
          tarih: r.tarih,
          text: r.openAnswer,
          isSample: Boolean(r.isSample)
        }))
    };
  }

  function renderSurvey() {
    const root = document.getElementById("survey-content");
    const qs = TurkishNLP.SURVEY_QUESTIONS;
    const stats = computeSurveyStats();

    root.innerHTML = `
      <div class="flex-between mb-16">
        <div class="flex-row">
          <span class="pill pill-teal">Toplam Katılımcı: ${stats.total}</span>
          <span class="pill">10 Likert + 1 Açık Uçlu Soru</span>
        </div>
        <div class="flex-row">
          <button class="btn btn-sm btn-soft" id="load-sample-survey-btn">Örnek Veri Ekle (6 Öğrenci)</button>
          <button class="btn btn-sm btn-danger" id="clear-survey-btn">Anket Verilerini Sıfırla</button>
        </div>
      </div>

      <div class="grid grid-3 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Güven ve Fayda Ort.</span>
          <span class="kpi-value amber">${stats.total ? stats.guvenAvg.toFixed(2) : "—"}</span>
          <span class="kpi-meta">5 üzerinden (S1, S2, S6)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Özgünlük ve Duygu Ort.</span>
          <span class="kpi-value indigo">${stats.total ? stats.ozgunlukAvg.toFixed(2) : "—"}</span>
          <span class="kpi-meta">5 üzerinden (S3, S4, S5)</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Eleştirel Farkındalık Ort.</span>
          <span class="kpi-value teal">${stats.total ? stats.farkindalikAvg.toFixed(2) : "—"}</span>
          <span class="kpi-meta">5 üzerinden (S7–S10)</span>
        </div>
      </div>

      <div class="grid grid-asymmetric-rev mb-16">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Yeni Anket Yanıtı Ekle</h3>
          </div>
          <form id="survey-form">
            <div class="grid grid-2 mb-12">
              <div class="field" style="margin-bottom:0;">
                <label for="sv-name">Ad Soyad</label>
                <input id="sv-name" class="input" value="${esc(state.currentUser ? `${state.currentUser.ad} ${state.currentUser.soyad}` : "")}" placeholder="Örn.: Deniz Yılmaz" required />
              </div>
              <div class="field" style="margin-bottom:0;">
                <label for="sv-group">Sınıf / Düzey</label>
                <input id="sv-group" class="input" value="${esc(state.currentUser?.sinif || "")}" placeholder="Örn.: 11. Sınıf" required />
              </div>
            </div>
            <div style="max-height:430px;overflow-y:auto;padding-right:4px;">
              ${qs.map((q) => {
                if (q.type === "open") {
                  return `
                    <div class="likert-item">
                      <div class="likert-q"><strong>${q.id}.</strong> ${esc(q.text)}</div>
                      <textarea id="sv_open" class="textarea" rows="3" placeholder="Görüşlerinizi yazınız..." required></textarea>
                    </div>
                  `;
                }
                return `
                  <div class="likert-item">
                    <div class="likert-q"><strong>${q.id}.</strong> ${esc(q.text)}</div>
                    <div class="likert-options">
                      ${["Kesinlikle Katılmıyorum", "Katılmıyorum", "Kararsızım", "Katılıyorum", "Kesinlikle Katılıyorum"].map((lbl, k) => `
                        <div class="likert-opt">
                          <input type="radio" id="q${q.id}_${k + 1}" name="q${q.id}" value="${k + 1}" ${k === 2 ? "checked" : ""} />
                          <label for="q${q.id}_${k + 1}"><strong>${k + 1}</strong>${lbl}</label>
                        </div>
                      `).join("")}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
            <button type="submit" class="btn btn-primary mt-12" style="width:100%;">Anket Yanıtını Kaydet</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Anket Sonuçları (Likert Dağılım Grafiği)</h3>
              <p class="card-desc">Kırmızı: 1 · Turuncu: 2 · Gri: 3 · Açık Yeşil: 4 · Koyu Yeşil: 5</p>
            </div>
          </div>
          ${
            stats.total
              ? `<div class="chart-box" id="chart-survey-likert"></div>
                 <div class="mt-16 chart-box" id="chart-survey-dims" style="min-height:150px;"></div>`
              : `<div class="empty-state" style="padding:36px;"><h3>Henüz anket yanıtı yok</h3><p>İlk giriş anketini tamamladığınızda veya soldaki formu gönderdiğinizde sonuçlar burada görünür.</p></div>`
          }
        </div>
      </div>

      ${
        stats.openAnswers.length
          ? `
        <div class="card mb-16">
          <div class="card-header">
            <h3 class="card-title">11. Soru — Açık Uçlu Yanıtlar (${stats.openAnswers.length})</h3>
            <span class="pill">Anonim</span>
          </div>
          <div class="finding-list">
            ${stats.openAnswers.map((oa, idx) => `
              <div class="open-answer-card">
                <div class="open-answer-meta">
                  <span><strong>Anonim Katılımcı #${idx + 1}</strong> · ${esc(oa.grup)} ${oa.isSample ? `<span class="pill">Örnek Veri</span>` : ""}</span>
                  <span class="mono">${esc(oa.tarih)}</span>
                </div>
                <div class="open-answer-text">${esc(oa.text)}</div>
              </div>
            `).join("")}
          </div>
        </div>
          `
          : ""
      }
    `;

    if (stats.total) {
      Charts.renderStackedLikert(document.getElementById("chart-survey-likert"), stats.perQuestion);
      Charts.renderHorizontalBar(
        document.getElementById("chart-survey-dims"),
        [
          { label: "Güven ve Fayda", value: Number(stats.guvenAvg.toFixed(2)), color: "#b45309" },
          { label: "Özgünlük / Duygu", value: Number(stats.ozgunlukAvg.toFixed(2)), color: "#4f46e5" },
          { label: "Eleştirel Fark.", value: Number(stats.farkindalikAvg.toFixed(2)), color: "#0f766e" }
        ],
        { labelWidth: 125, suffix: " /5" }
      );
    }

    document.getElementById("load-sample-survey-btn").addEventListener("click", () => {
      const existingReal = state.surveyResponses.filter((r) => !r.isSample);
      state.surveyResponses = [...existingReal, ...TurkishNLP.SAMPLE_SURVEY_RESPONSES];
      saveJSON(SURVEY_KEY, state.surveyResponses);
      updateBadges();
      renderSurvey();
      showToast("6 kişilik örnek öğrenci anket verisi eklendi.", "success");
    });

    document.getElementById("clear-survey-btn").addEventListener("click", () => {
      state.surveyResponses = [];
      saveJSON(SURVEY_KEY, state.surveyResponses);
      updateBadges();
      renderSurvey();
      showToast("Anket verileri sıfırlandı.");
    });

    document.getElementById("survey-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const likertQs = qs.filter((q) => q.type !== "open");
      const answers = likertQs.map((q) => Number(e.target.elements[`q${q.id}`].value));
      const fullName = document.getElementById("sv-name").value.trim().split(/\s+/);
      const ad = fullName.shift() || "Öğrenci";
      const soyad = fullName.join(" ");
      state.surveyResponses.push({
        id: `O-${String(state.surveyResponses.length + 1).padStart(2, "0")}`,
        userId: state.currentUser?.id || `manual-${Date.now()}`,
        ad,
        soyad,
        grup: document.getElementById("sv-group").value.trim(),
        answers,
        openAnswer: document.getElementById("sv_open").value.trim(),
        tarih: new Date().toISOString().slice(0, 10),
        isSample: false
      });
      saveJSON(SURVEY_KEY, state.surveyResponses);
      updateBadges();
      renderSurvey();
      showToast("Anket yanıtı kaydedildi.", "success");
    });
  }

  // --- ADMIN PANEL (Password: P912, Fully Anonymized) ---
  function renderAdminPanel() {
    const root = document.getElementById("admin-content");
    if (!root) return;
    if (!state.adminUnlocked) {
      root.innerHTML = `
        <div class="empty-state">
          <h3>Yönetici Paneli Kilitli</h3>
          <p>Bu alanı görüntülemek için sol üstteki <strong>Yönetici Paneli</strong> düğmesinden şifre ile giriş yapın.</p>
          <button class="btn btn-primary mt-12" id="reopen-admin-auth-btn">Şifre ile Giriş Yap</button>
        </div>
      `;
      document.getElementById("reopen-admin-auth-btn").addEventListener("click", openAdminAuthModal);
      return;
    }

    const surveyStats = computeSurveyStats();

    // Aggregate topic / interest-area distribution across all entered/analyzed texts
    const topicCounts = new Map();
    state.history.forEach((h) => {
      const t = h.meta.topic || "Genel / Günlük Yaşam";
      topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
    });
    const totalTexts = state.history.length;
    const topicRows = [...topicCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([topic, count]) => ({
        topic,
        count,
        pct: totalTexts ? Number(((count / totalTexts) * 100).toFixed(1)) : 0
      }));

    // Average prediction vs AI probability across all analyses
    const avgUserPred = totalTexts
      ? (state.history.reduce((s, h) => s + h.userInput.prediction, 0) / totalTexts).toFixed(1)
      : "—";
    const avgSysAi = totalTexts
      ? (state.history.reduce((s, h) => s + h.classification.aiProbability, 0) / totalTexts).toFixed(1)
      : "—";

    // Anonymized aggregate statistics by grade/level (NO names, NO IDs)
    const gradeMap = new Map();
    const ensureGrade = (g) => {
      const key = g || "Belirtilmemiş";
      if (!gradeMap.has(key)) {
        gradeMap.set(key, { grade: key, participants: 0, analyses: 0, comparisons: 0, predSum: 0, aiSum: 0 });
      }
      return gradeMap.get(key);
    };
    state.users.forEach((u) => {
      ensureGrade(u.sinif).participants++;
    });
    state.history.forEach((h) => {
      const entry = ensureGrade(h.meta.userGrade);
      entry.analyses++;
      entry.predSum += h.userInput.prediction;
      entry.aiSum += h.classification.aiProbability;
    });
    state.comparisonHistory.forEach((c) => {
      ensureGrade(c.userGrade).comparisons++;
    });
    const gradeStats = [...gradeMap.values()].sort((a, b) => b.participants - a.participants || b.analyses - a.analyses);

    root.innerHTML = `
      <div class="callout mb-16">
        <strong>Gizlilik Koruması Etkin:</strong> Yönetici panelinde kullanıcı kimlikleri (ad, soyad ve kişisel kodlar) gizli tutulmaktadır. Yalnızca anonim ortalama yanıtlar, sınıf düzeyi özetleri ve metinlerin ilgi alanı (konu) dağılımları görüntülenir.
      </div>

      <div class="card mb-16">
        <div class="flex-between">
          <div>
            <h2 class="card-title">Anonim İstatistik Merkezi</h2>
            <p class="card-desc">Ortalama tutum anketi sonuçları, anonim açık uçlu yanıtlar ve ilgi alanı dağılımları.</p>
          </div>
          <div class="flex-row">
            <button class="btn btn-primary btn-sm" id="admin-export-btn">Anonim Excel İndir</button>
            <button class="btn btn-danger btn-sm" id="admin-lock-btn">🔒 Paneli Kilitle</button>
          </div>
        </div>
      </div>

      <div class="grid grid-4 mb-16">
        <div class="kpi-card">
          <span class="kpi-label">Toplam Katılımcı</span>
          <span class="kpi-value">${state.users.length}</span>
          <span class="kpi-meta">Kimlikler gizli</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Analiz Edilen Metin</span>
          <span class="kpi-value teal">${totalTexts}</span>
          <span class="kpi-meta">Karşılaştırma: ${state.comparisonHistory.length}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Tamamlanan Anket</span>
          <span class="kpi-value indigo">${surveyStats.total}</span>
          <span class="kpi-meta">Açık uçlu yanıt: ${surveyStats.openAnswers.length}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ort. Tahmin / Sistem YZ %</span>
          <span class="kpi-value amber">${totalTexts ? `%${avgUserPred} / %${avgSysAi}` : "—"}</span>
          <span class="kpi-meta">Genel ortalama</span>
        </div>
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">İlgi Alanları (Metin Konu Dağılımı)</h3>
              <p class="card-desc">Girilen metinlerin ortalama/yüzdesel olarak hangi konularla ilgili olduğunu gösterir.</p>
            </div>
          </div>
          ${
            topicRows.length
              ? `<div class="chart-box" id="admin-chart-topics"></div>
                 <div class="table-wrap mt-12">
                   <table class="table">
                     <thead><tr><th>İlgi Alanı / Konu</th><th>Metin Sayısı</th><th>Oran (%)</th></tr></thead>
                     <tbody>
                       ${topicRows.map((t) => `<tr><td><strong>${esc(t.topic)}</strong></td><td class="mono">${t.count}</td><td class="mono">%${t.pct}</td></tr>`).join("")}
                     </tbody>
                   </table>
                 </div>`
              : `<div style="color:var(--text-muted);font-size:13px;padding:18px 0;">Henüz ilgi alanı dağılımı hesaplanacak analiz kaydı bulunmuyor.</div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Ortalama Anket Yanıtları</h3>
              <p class="card-desc">1–10. soruların anonim genel ortalamaları ve dağılımı (5 üzerinden).</p>
            </div>
          </div>
          ${
            surveyStats.total
              ? `<div class="chart-box" id="admin-chart-survey"></div>
                 <div class="grid grid-3 mt-12">
                   <div class="kpi-card" style="padding:10px;"><span class="kpi-label">Güven ve Fayda</span><span class="kpi-value amber" style="font-size:18px;">${surveyStats.guvenAvg.toFixed(2)}</span></div>
                   <div class="kpi-card" style="padding:10px;"><span class="kpi-label">Özgünlük</span><span class="kpi-value indigo" style="font-size:18px;">${surveyStats.ozgunlukAvg.toFixed(2)}</span></div>
                   <div class="kpi-card" style="padding:10px;"><span class="kpi-label">Farkındalık</span><span class="kpi-value teal" style="font-size:18px;">${surveyStats.farkindalikAvg.toFixed(2)}</span></div>
                 </div>`
              : `<div style="color:var(--text-muted);font-size:13px;padding:18px 0;">Henüz anket yanıtı kaydedilmedi.</div>`
          }
        </div>
      </div>

      ${
        gradeStats.length
          ? `
            <div class="card mb-16">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Sınıf Düzeyine Göre Anonim Özet</h3>
                  <p class="card-desc">Bireysel isim gösterilmeden yalnızca sınıf/düzey bazlı ortalamalar listelenir.</p>
                </div>
              </div>
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>Sınıf / Düzey</th><th>Katılımcı</th><th>Analiz</th><th>Karşılaştırma</th><th>Ort. Tahmin %</th><th>Ort. Sistem YZ %</th></tr></thead>
                  <tbody>
                    ${gradeStats.map((g) => `
                      <tr>
                        <td><strong>${esc(g.grade)}</strong></td>
                        <td class="mono">${g.participants}</td>
                        <td class="mono">${g.analyses}</td>
                        <td class="mono">${g.comparisons}</td>
                        <td class="mono">${g.analyses ? `%${(g.predSum / g.analyses).toFixed(1)}` : "—"}</td>
                        <td class="mono">${g.analyses ? `%${(g.aiSum / g.analyses).toFixed(1)}` : "—"}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          `
          : ""
      }

      ${
        surveyStats.total
          ? `
            <div class="card mb-16">
              <div class="card-header">
                <h3 class="card-title">Soru Bazlı Anket Ortalamaları (S1–S10)</h3>
              </div>
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>#</th><th>Anket Maddesi</th><th>Ortalama (1–5)</th></tr></thead>
                  <tbody>
                    ${surveyStats.perQuestion.map((q) => `
                      <tr>
                        <td class="mono"><strong>${q.id}</strong></td>
                        <td>${esc(q.text)}</td>
                        <td class="mono"><strong>${q.avg.toFixed(2)}</strong></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            </div>
          `
          : ""
      }

      ${
        surveyStats.openAnswers.length
          ? `
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">11. Soru — Anonim Açık Uçlu Yanıtlar</h3>
                <span class="pill">Kimlikler Gizli</span>
              </div>
              <div class="finding-list">
                ${surveyStats.openAnswers.map((oa, idx) => `
                  <div class="open-answer-card">
                    <div class="open-answer-meta">
                      <span><strong>Anonim Katılımcı #${idx + 1}</strong> · ${esc(oa.grup)}</span>
                      <span class="mono">${esc(oa.tarih)}</span>
                    </div>
                    <div class="open-answer-text">${esc(oa.text)}</div>
                  </div>
                `).join("")}
              </div>
            </div>
          `
          : ""
      }
    `;

    if (topicRows.length) {
      Charts.renderHorizontalBar(
        document.getElementById("admin-chart-topics"),
        topicRows.map((t) => ({ label: t.topic, value: t.pct, color: "#0f766e" })),
        { labelWidth: 148, suffix: "%" }
      );
    }
    if (surveyStats.total) {
      Charts.renderStackedLikert(
        document.getElementById("admin-chart-survey"),
        surveyStats.perQuestion
      );
    }

    document.getElementById("admin-export-btn").addEventListener("click", () => {
      try {
        ExportExcel.exportResearchWorkbook({
          currentAnalysis: state.currentAnalysis,
          history: state.history,
          comparison: state.comparison,
          comparisonHistory: state.comparisonHistory,
          surveyResponses: state.surveyResponses,
          surveyQuestions: TurkishNLP.SURVEY_QUESTIONS,
          users: state.users,
          anonymize: true
        });
        showToast("Anonim Excel araştırma raporu indirildi.", "success");
      } catch (err) {
        showToast(err.message, "error");
      }
    });
    document.getElementById("admin-lock-btn").addEventListener("click", () => {
      state.adminUnlocked = false;
      updateAdminButtonsUI();
      switchModule("input");
      showToast("Yönetici paneli kilitlendi.");
    });
  }

  function openAdminAuthModal() {
    if (state.adminUnlocked) {
      switchModule("admin");
      return;
    }
    document.getElementById("admin-password-input").value = "";
    document.getElementById("admin-auth-error").style.display = "none";
    document.getElementById("admin-auth-modal").classList.add("open");
    setTimeout(() => document.getElementById("admin-password-input").focus(), 60);
  }

  function closeAdminAuthModal() {
    document.getElementById("admin-auth-modal").classList.remove("open");
  }

  // --- Module 8: Raporlama ve Sonuç Ekranı ---
  function renderReport() {
    const root = document.getElementById("report-content");
    const a = state.currentAnalysis;
    const surveyStats = computeSurveyStats();

    if (!a) {
      root.innerHTML = emptyStateHtml("Raporlama ve Sonuç Ekranı");
      bindEmptyStateButtons(root);
      return;
    }

    const diff = Math.abs(a.userInput.prediction - a.classification.aiProbability);

    root.innerHTML = `
      <div class="card mb-16 no-print">
        <div class="flex-between">
          <div>
            <h2 class="card-title">Araştırma Raporu ve Veri Dışa Aktarımı</h2>
            <p class="card-desc">Tüm analiz verilerini, karşılaştırmaları ve öğrenci anketini çok sayfalı Excel veya CSV olarak dışa aktarın.</p>
          </div>
          <div class="flex-row">
            <button class="btn btn-primary" id="report-excel-btn">Excel (.xls) İndir</button>
            <button class="btn" id="report-csv-btn">CSV (UTF-8) İndir</button>
            <button class="btn" onclick="window.print()">Yazdır / PDF Kaydet</button>
          </div>
        </div>
      </div>

      <div class="card mb-16">
        <div class="card-header">
          <div>
            <h2 class="card-title" style="font-size:19px;">${esc(a.meta.title)}</h2>
            <p class="card-desc">Tarih: ${new Date(a.meta.analyzedAt).toLocaleString("tr-TR")} · Analiz Motoru: <strong>${esc(a.meta.modelLabel)}</strong> · Sınıflandırıcı: <strong>${esc(a.classification.engine)}</strong></p>
          </div>
          <span class="pill ${a.classification.aiProbability >= 55 ? "pill-amber" : "pill-teal"}" style="font-size:13px;padding:6px 12px;">
            %${a.classification.aiProbability} YZ / %${a.classification.humanProbability} İnsan
          </span>
        </div>

        <h3 class="card-title mb-12" style="font-size:14px;">Otomatik Analiz Özeti</h3>
        <p style="margin-top:0;font-size:14px;">${esc(a.report.autoSummary)}</p>

        <h3 class="card-title mt-16 mb-12" style="font-size:14px;">Neden Bu Yüzde Verildi? (Gerekçe Paragrafı)</h3>
        <div class="rationale-box">${esc(a.report.rationaleParagraph)}</div>

        <div class="grid grid-4 mt-16">
          <div class="kpi-card">
            <span class="kpi-label">Kelime / Cümle</span>
            <span class="kpi-value" style="font-size:21px;">${a.lexical.totalWords} / ${a.sentence.totalSentences}</span>
            <span class="kpi-meta">TTR: %${a.lexical.ttr}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Ort. Cümle / Ritim SS</span>
            <span class="kpi-value" style="font-size:21px;">${a.sentence.avgLength} / ${a.sentence.burstiness}</span>
            <span class="kpi-meta">Kısa: %${a.sentence.shortRatio} · Uzun: %${a.sentence.longRatio}</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Sizin Tahmininiz</span>
            <span class="kpi-value indigo" style="font-size:21px;">%${a.userInput.prediction}</span>
            <span class="kpi-meta">Sistemle fark: ${diff} puan</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Güven Düzeyi</span>
            <span class="kpi-value teal" style="font-size:21px;">%${a.classification.confidence}</span>
            <span class="kpi-meta">Çeşitlilik: ${a.expression.varietyScore}/100</span>
          </div>
        </div>
      </div>

      <div class="grid grid-2 mb-16">
        <div class="card">
          <h3 class="card-title mb-12">Sözcük Türleri ve Cümle Dağılımı</h3>
          <div class="chart-box" id="report-chart-pos"></div>
        </div>
        <div class="card">
          <h3 class="card-title mb-12">Sınıflandırma ve Özgünlük Dengesi</h3>
          <div class="chart-box" id="report-chart-donut"></div>
        </div>
      </div>

      <div class="grid grid-2">
        <div class="card">
          <h3 class="card-title mb-12">Karşılaştırmalı Analiz Özeti</h3>
          ${
            state.comparison
              ? `
                <div class="table-wrap">
                  <table class="table">
                    <thead><tr><th>Metrik</th><th>Metin A</th><th>Metin B</th></tr></thead>
                    <tbody>
                      <tr><td>TTR (Kelime Çeşitliliği)</td><td class="mono">%${state.comparison.a.lexical.ttr}</td><td class="mono">%${state.comparison.b.lexical.ttr}</td></tr>
                      <tr><td>Ort. Cümle Uzunluğu</td><td class="mono">${state.comparison.a.sentence.avgLength}</td><td class="mono">${state.comparison.b.sentence.avgLength}</td></tr>
                      <tr><td>YZ Olasılığı</td><td class="mono">%${state.comparison.a.classification.aiProbability}</td><td class="mono">%${state.comparison.b.classification.aiProbability}</td></tr>
                      <tr><td>Sözcüksel Benzerlik (Jaccard)</td><td colspan="2" class="mono">%${state.comparison.lexicalSim.jaccard}</td></tr>
                    </tbody>
                  </table>
                </div>
              `
              : `<div style="color:var(--text-muted);font-size:13px;">Henüz karşılaştırma yapılmadı. 6. Modülden iki metin karşılaştırdığınızda burada özetlenir.</div>`
          }
        </div>

        <div class="card">
          <h3 class="card-title mb-12">Öğrenci Anketi Özeti</h3>
          ${
            surveyStats.total
              ? `
                <p style="font-size:13px;margin-top:0;"><strong>Toplam Katılımcı:</strong> ${surveyStats.total}</p>
                <div class="meter-row">
                  <div class="meter-label"><span>Güven ve Fayda</span><span class="mono">${surveyStats.guvenAvg.toFixed(2)} / 5</span></div>
                  <div class="meter-track"><div class="meter-fill" style="width:${(surveyStats.guvenAvg / 5) * 100}%;background:#b45309;"></div></div>
                </div>
                <div class="meter-row">
                  <div class="meter-label"><span>Özgünlük ve Duygu</span><span class="mono">${surveyStats.ozgunlukAvg.toFixed(2)} / 5</span></div>
                  <div class="meter-track"><div class="meter-fill" style="width:${(surveyStats.ozgunlukAvg / 5) * 100}%;background:#4f46e5;"></div></div>
                </div>
                <div class="meter-row">
                  <div class="meter-label"><span>Eleştirel Farkındalık</span><span class="mono">${surveyStats.farkindalikAvg.toFixed(2)} / 5</span></div>
                  <div class="meter-track"><div class="meter-fill" style="width:${(surveyStats.farkindalikAvg / 5) * 100}%;background:#0f766e;"></div></div>
                </div>
              `
              : `<div style="color:var(--text-muted);font-size:13px;">Henüz öğrenci anketi verisi girilmedi.</div>`
          }
        </div>
      </div>
    `;

    Charts.renderHorizontalBar(
      document.getElementById("report-chart-pos"),
      [
        { label: "İsim", value: a.lexical.pos.isim, color: "#0f766e" },
        { label: "Fiil", value: a.lexical.pos.fiil, color: "#334155" },
        { label: "Sıfat", value: a.lexical.pos.sifat, color: "#b45309" },
        { label: "Zarf", value: a.lexical.pos.zarf, color: "#4f46e5" }
      ],
      { labelWidth: 68 }
    );
    Charts.renderDonut(
      document.getElementById("report-chart-donut"),
      [
        { value: a.classification.aiProbability, color: "#b45309" },
        { value: a.classification.humanProbability, color: "#0f766e" }
      ],
      `%${a.classification.aiProbability}`,
      "YZ olasılığı"
    );

    document.getElementById("report-excel-btn").addEventListener("click", triggerExcelExport);
    document.getElementById("report-csv-btn").addEventListener("click", triggerCSVExport);
  }

  function triggerExcelExport() {
    try {
      ExportExcel.exportResearchWorkbook({
        currentAnalysis: state.currentAnalysis,
        history: state.history,
        comparison: state.comparison,
        comparisonHistory: state.comparisonHistory,
        surveyResponses: state.surveyResponses,
        surveyQuestions: TurkishNLP.SURVEY_QUESTIONS,
        users: state.users
      });
      showToast("Excel araştırma raporu indirildi.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  function triggerCSVExport() {
    try {
      ExportExcel.exportCSV({
        history: state.history,
        currentAnalysis: state.currentAnalysis
      });
      showToast("CSV dosyası indirildi.", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  // --- API Settings Modal ---
  function openApiModal() {
    const sel = document.getElementById("api-model-select");
    sel.innerHTML = GeminiService.ALLOWED_MODELS.map(
      (m) => `<option value="${m.id}">${esc(m.label)}</option>`
    ).join("");
    sel.value = GeminiService.getModel();
    document.getElementById("api-key-input").value = GeminiService.getApiKey();
    document.getElementById("api-test-result").innerHTML = "";
    document.getElementById("api-modal").classList.add("open");
  }

  function closeApiModal() {
    document.getElementById("api-modal").classList.remove("open");
  }

  // --- Init ---
  function init() {
    // Sidebar nav
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchModule(btn.dataset.module));
    });
    document.getElementById("mobile-menu-btn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.toggle("open");
    });

    // Input controls
    document.getElementById("source-text").addEventListener("input", updatePreStats);
    document.getElementById("user-prediction-range").addEventListener("input", (e) => {
      document.getElementById("user-prediction-label").textContent = `%${e.target.value}`;
    });
    document.querySelectorAll("[data-sample]").forEach((btn) => {
      btn.addEventListener("click", () => loadSample(btn.dataset.sample));
    });
    document.getElementById("clear-input-btn").addEventListener("click", () => {
      document.getElementById("source-text").value = "";
      document.getElementById("user-reasoning").value = "";
      document.getElementById("analysis-title").value = "";
      document.getElementById("file-loaded-pill").style.display = "none";
      updatePreStats();
    });

    // File dropzone
    const dropzone = document.getElementById("dropzone");
    const fileInput = document.getElementById("file-input");
    document.getElementById("pick-file-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      fileInput.click();
    });
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      handleFileUpload(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener("change", (e) => {
      handleFileUpload(e.target.files[0]);
      fileInput.value = "";
    });

    // Run Analysis & History navigation
    document.getElementById("run-analysis-btn").addEventListener("click", runAnalysis);
    const gotoHistBtn = document.getElementById("goto-history-from-input");
    if (gotoHistBtn) {
      gotoHistBtn.addEventListener("click", () => {
        state.historyTab = "analyses";
        switchModule("history");
      });
    }

    // Admin Panel entry (top-left sidebar + mobile header)
    document.getElementById("sidebar-admin-btn").addEventListener("click", openAdminAuthModal);
    document.getElementById("mobile-admin-btn").addEventListener("click", openAdminAuthModal);
    document.getElementById("close-admin-auth-btn").addEventListener("click", closeAdminAuthModal);
    document.getElementById("admin-auth-modal").addEventListener("click", (e) => {
      if (e.target.id === "admin-auth-modal") closeAdminAuthModal();
    });
    document.getElementById("admin-auth-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const entered = document.getElementById("admin-password-input").value.trim();
      const errBox = document.getElementById("admin-auth-error");
      if (entered === ADMIN_PASS) {
        state.adminUnlocked = true;
        errBox.style.display = "none";
        closeAdminAuthModal();
        updateAdminButtonsUI();
        switchModule("admin");
        showToast("Yönetici paneli açıldı.", "success");
      } else {
        errBox.textContent = "Hatalı şifre. Lütfen tekrar deneyin.";
        errBox.style.display = "block";
      }
    });

    // Greeting / Profile modal
    document.getElementById("user-greeting-btn").addEventListener("click", () => {
      const info = document.getElementById("profile-modal-info");
      if (state.currentUser) {
        info.innerHTML = `<strong>${esc(state.currentUser.ad)} ${esc(state.currentUser.soyad)}</strong><div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">Sınıf / Düzey: ${esc(state.currentUser.sinif)}</div>`;
      } else {
        info.innerHTML = `Henüz aktif öğrenci profili oluşturulmadı.`;
      }
      document.getElementById("profile-modal").classList.add("open");
    });
    document.getElementById("close-profile-modal-btn").addEventListener("click", () => {
      document.getElementById("profile-modal").classList.remove("open");
    });
    document.getElementById("profile-ok-btn").addEventListener("click", () => {
      document.getElementById("profile-modal").classList.remove("open");
    });
    document.getElementById("profile-modal").addEventListener("click", (e) => {
      if (e.target.id === "profile-modal") document.getElementById("profile-modal").classList.remove("open");
    });
    document.getElementById("profile-new-user-btn").addEventListener("click", () => {
      document.getElementById("profile-modal").classList.remove("open");
      openOnboarding(false);
    });

    // Mandatory First-Time Onboarding Form (Step 1 -> Step 2)
    document.getElementById("onboarding-profile-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const ad = document.getElementById("ob-name").value.trim();
      const soyad = document.getElementById("ob-surname").value.trim();
      const sinif = document.getElementById("ob-grade").value;
      if (!ad || !soyad || !sinif) {
        showToast("Lütfen ad, soyad ve sınıf bilgilerinizi eksiksiz girin.", "error");
        return;
      }
      state.pendingOnboardingUser = {
        id: `USR-${Date.now()}`,
        ad,
        soyad,
        sinif,
        createdAt: new Date().toISOString().slice(0, 10)
      };
      document.getElementById("onboarding-profile-form").style.display = "none";
      document.getElementById("onboarding-survey-form").style.display = "block";
      document.getElementById("step-chip-1").className = "step-chip done";
      document.getElementById("step-chip-2").className = "step-chip active";
    });

    document.getElementById("ob-back-btn").addEventListener("click", () => {
      document.getElementById("onboarding-survey-form").style.display = "none";
      document.getElementById("onboarding-profile-form").style.display = "block";
      document.getElementById("step-chip-1").className = "step-chip active";
      document.getElementById("step-chip-2").className = "step-chip";
    });

    document.getElementById("onboarding-survey-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const errEl = document.getElementById("ob-survey-error");
      const likertQs = TurkishNLP.SURVEY_QUESTIONS.filter((q) => q.type !== "open");
      const openQ = TurkishNLP.SURVEY_QUESTIONS.find((q) => q.type === "open");

      const answers = [];
      for (const q of likertQs) {
        const checked = e.target.querySelector(`input[name="ob_q${q.id}"]:checked`);
        if (!checked) {
          errEl.textContent = `Lütfen ${q.id}. soruyu yanıtlayın. Tüm anket soruları zorunludur.`;
          errEl.style.display = "block";
          return;
        }
        answers.push(Number(checked.value));
      }

      const openVal = document.getElementById(`ob_open_${openQ.id}`).value.trim();
      if (openVal.length < 5) {
        errEl.textContent = "Lütfen 11. (açık uçlu) soruya en az birkaç kelimelik yanıt yazın.";
        errEl.style.display = "block";
        return;
      }

      errEl.style.display = "none";
      const user = state.pendingOnboardingUser;
      state.currentUser = user;
      state.users.push(user);
      saveJSON(CURRENT_USER_KEY, state.currentUser);
      saveJSON(USERS_KEY, state.users);

      state.surveyResponses.push({
        id: `O-${String(state.surveyResponses.length + 1).padStart(2, "0")}`,
        userId: user.id,
        ad: user.ad,
        soyad: user.soyad,
        grup: user.sinif,
        answers,
        openAnswer: openVal,
        tarih: user.createdAt,
        isSample: false
      });
      saveJSON(SURVEY_KEY, state.surveyResponses);

      state.pendingOnboardingUser = null;
      closeOnboarding();
      updateGreetingUI();
      updateBadges();
      showToast(`Hoş geldiniz, ${user.ad}! Anketiniz kaydedildi.`, "success");
    });

    // Compare
    bindCompareSelect("compare-select-a", "compare-text-a");
    bindCompareSelect("compare-select-b", "compare-text-b");
    document.getElementById("run-compare-btn").addEventListener("click", runComparison);

    // Topbar Export
    document.getElementById("topbar-export-btn").addEventListener("click", triggerExcelExport);

    // API Modal
    document.getElementById("open-api-modal-btn").addEventListener("click", openApiModal);
    document.getElementById("close-api-modal-btn").addEventListener("click", closeApiModal);
    document.getElementById("api-modal").addEventListener("click", (e) => {
      if (e.target.id === "api-modal") closeApiModal();
    });
    document.getElementById("save-api-btn").addEventListener("click", () => {
      const key = document.getElementById("api-key-input").value.trim();
      const model = document.getElementById("api-model-select").value;
      GeminiService.setApiKey(key, Boolean(key));
      GeminiService.setModel(model);
      updateApiStatusUI();
      closeApiModal();
      showToast(key ? "Gemini API ayarları kaydedildi." : "Yerel ön analiz moduna geçildi.", "success");
    });
    document.getElementById("clear-api-btn").addEventListener("click", () => {
      GeminiService.setApiKey("", false);
      document.getElementById("api-key-input").value = "";
      updateApiStatusUI();
      document.getElementById("api-test-result").innerHTML = `<span style="color:var(--text-muted);">Anahtar silindi.</span>`;
    });
    document.getElementById("test-api-btn").addEventListener("click", async () => {
      const resBox = document.getElementById("api-test-result");
      const key = document.getElementById("api-key-input").value.trim();
      GeminiService.setModel(document.getElementById("api-model-select").value);
      resBox.innerHTML = `<span style="color:var(--info);">Bağlantı test ediliyor...</span>`;
      try {
        const reply = await GeminiService.testConnection(key);
        resBox.innerHTML = `<div class="callout" style="padding:8px 12px;"><strong>Başarılı:</strong> ${esc(reply)}</div>`;
      } catch (err) {
        resBox.innerHTML = `<div class="callout callout-danger" style="padding:8px 12px;"><strong>Hata:</strong> ${esc(err.message)}</div>`;
      }
    });

    // Restore last analysis if present
    if (state.history.length > 0 && !state.currentAnalysis) {
      state.currentAnalysis = state.history[0];
    }

    // Mobile Bottom Navigation & Sub-tabs
    document.querySelectorAll(".bottom-nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.bnav;
        if (key === "more") {
          openMoreSheet();
        } else if (key === "analysis") {
          switchModule(lastAnalysisSubmod);
        } else {
          switchModule(key);
        }
      });
    });

    document.querySelectorAll(".subtab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchModule(btn.dataset.module));
    });

    // Bottom Sheet ("Diğer" menu)
    document.getElementById("more-sheet-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "more-sheet-backdrop") closeMoreSheet();
    });
    document.querySelectorAll("[data-sheet-module]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeMoreSheet();
        switchModule(btn.dataset.sheetModule);
      });
    });
    document.getElementById("sheet-switch-user-btn").addEventListener("click", () => {
      closeMoreSheet();
      openOnboarding(false);
    });
    document.getElementById("sheet-api-btn").addEventListener("click", () => {
      closeMoreSheet();
      openApiModal();
    });
    document.getElementById("sheet-install-btn").addEventListener("click", () => {
      closeMoreSheet();
      openInstallModal();
    });
    document.getElementById("sheet-excel-btn").addEventListener("click", () => {
      closeMoreSheet();
      triggerExcelExport();
    });

    // Install Guide Modal
    document.getElementById("close-install-modal-btn").addEventListener("click", closeInstallModal);
    document.getElementById("install-modal").addEventListener("click", (e) => {
      if (e.target.id === "install-modal") closeInstallModal();
    });
    document.getElementById("pwa-install-btn").addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const outcome = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      document.getElementById("pwa-native-install-wrap").style.display = "none";
      if (outcome.outcome === "accepted") {
        closeInstallModal();
        showToast("Uygulama ana ekranınıza ekleniyor!", "success");
      }
    });

    // Desktop Phone Preview Toggle
    document.getElementById("phone-preview-btn").addEventListener("click", () => togglePhonePreview(true));
    document.getElementById("exit-phone-btn").addEventListener("click", () => togglePhonePreview(false));

    window.addEventListener("resize", () => syncMobileNav(state.activeModule));

    // PWA install prompt event
    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
    });

    // Register Service Worker safely (only over http/https)
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        /* ignore registration errors on restricted hosts */
      });
    }

    updateGreetingUI();
    updateAdminButtonsUI();
    updateApiStatusUI();
    updateBadges();
    updatePreStats();
    renderHistory();
    syncMobileNav(state.activeModule);

    // Require first-time onboarding (Name, Surname, Grade + Mandatory 11-question survey)
    if (!state.currentUser || !state.currentUser.ad) {
      openOnboarding(false);
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
