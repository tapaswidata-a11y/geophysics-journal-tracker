const STORAGE_KEYS = {
  theme: "geopublish_theme",
  customJournals: "geopublish_custom_journals",
  customCalls: "geopublish_custom_calls",
  pipeline: "geopublish_pipeline"
};

const state = {
  journals: [],
  calls: [],
  feed: [],
  pipeline: [],
  selectedTag: "all"
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function loadLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T23:59:59`);
  const now = new Date();
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

function isFreeToPublish(journal) {
  const m = (journal.oaModel || "").toLowerCase();
  return m.includes("diamond") || m.includes("hybrid") || m.includes("free");
}

function acceptanceRank(tier = "") {
  const t = tier.toLowerCase();
  if (t === "high") return 0;
  if (t === "moderate-high") return 1;
  if (t === "moderate") return 2;
  return 3;
}

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme) || "dark";
  document.documentElement.setAttribute("data-theme", saved);
  $("#theme-icon").textContent = saved === "dark" ? "☀️" : "🌙";
  $("#theme-toggle").addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    const next = curr === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(STORAGE_KEYS.theme, next);
    $("#theme-icon").textContent = next === "dark" ? "☀️" : "🌙";
  });
}

async function loadData() {
  const [jRes, cRes, fRes] = await Promise.all([
    fetch("data/journals.json"),
    fetch("data/calls.json"),
    fetch("data/live_feed.json").catch(() => null)
  ]);
  const jData = await jRes.json();
  const cData = await cRes.json();
  const fData = fRes && fRes.ok ? await fRes.json() : { items: [] };

  const customJournals = loadLocal(STORAGE_KEYS.customJournals, []);
  const customCalls = loadLocal(STORAGE_KEYS.customCalls, []);
  state.pipeline = loadLocal(STORAGE_KEYS.pipeline, []);

  state.journals = [...jData.journals, ...customJournals];
  state.calls = [...cData.calls, ...customCalls];
  state.feed = fData.items || [];

  const updatedDate = fData.lastUpdated || cData.lastUpdated || jData.lastUpdated || "—";
  $("#last-updated-badge").textContent = `Updated: ${updatedDate}`;
  renderAll();
}

function updateStats() {
  const highAccCount = state.journals.filter((j) => (j.acceptanceTier || "").toLowerCase() === "high").length;
  const freeCount = state.journals.filter((j) => isFreeToPublish(j) || j.waiverFriendly).length;

  $("#stat-journals").textContent = state.journals.length;
  $("#stat-high-acc").textContent = highAccCount;
  $("#stat-calls").textContent = state.calls.length;
  $("#stat-feed").textContent = state.feed.length;

  $("#journals-count-pill").textContent = state.journals.length;
  $("#calls-count-pill").textContent = state.calls.length;
  $("#feed-count-pill").textContent = state.feed.length;
  $("#free-count-pill").textContent = freeCount;
  $("#pipeline-count-pill").textContent = state.pipeline.length;
}

function getFilteredJournals() {
  const q = $("#journal-search").value.trim().toLowerCase();
  const cat = $("#category-filter").value;
  const acc = $("#acceptance-filter").value;
  const sort = $("#journal-sort").value;
  const tag = state.selectedTag;

  const list = state.journals.filter((j) => {
    if (cat !== "all" && j.category !== cat) return false;
    if (acc !== "all" && j.acceptanceTier !== acc) return false;
    if (tag !== "all" && !(j.fitTags || []).includes(tag)) return false;
    if (!q) return true;
    const hay = [
      j.name,
      j.abbr,
      j.publisher,
      j.category,
      j.scope,
      j.apcNote,
      j.acceptanceTier,
      ...(j.fitTags || [])
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  if (sort === "acceptance") {
    list.sort((a, b) => acceptanceRank(a.acceptanceTier) - acceptanceRank(b.acceptanceTier) || a.name.localeCompare(b.name));
  } else if (sort === "name") {
    list.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "free-first") {
    list.sort((a, b) => Number(isFreeToPublish(b)) - Number(isFreeToPublish(a)) || acceptanceRank(a.acceptanceTier) - acceptanceRank(b.acceptanceTier));
  } else if (sort === "speed") {
    const rank = (s = "") => (s.toLowerCase().includes("fast") ? 0 : 1);
    list.sort((a, b) => rank(a.reviewSpeed) - rank(b.reviewSpeed) || a.name.localeCompare(b.name));
  }

  return list;
}

function renderJournalCard(j) {
  const isDiamond = (j.oaModel || "").toLowerCase().includes("diamond");
  const oaBadgeClass = isDiamond ? "badge-free" : isFreeToPublish(j) ? "badge-blue" : "badge-amber";
  const accTier = j.acceptanceTier || "Moderate";
  const accBadgeClass = accTier === "High" ? "badge-free" : accTier === "Moderate-High" ? "badge-blue" : "";
  const tagsHtml = (j.fitTags || [])
    .slice(0, 4)
    .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
    .join("");

  return `
    <article class="card">
      <div class="card-top">
        <span class="badge ${oaBadgeClass}">${escapeHtml(j.oaModel)}</span>
        <span class="badge ${accBadgeClass}">${escapeHtml(accTier)} Acc. (${escapeHtml(j.acceptanceRate || "—")})</span>
      </div>
      <h3>${escapeHtml(j.name)}</h3>
      <div class="card-meta">
        <span><strong>Publisher:</strong> ${escapeHtml(j.publisher)}</span>
        <span><strong>Subfield:</strong> ${escapeHtml(j.category)}</span>
      </div>
      <p class="card-desc">${escapeHtml(j.scope || "")}</p>
      <div class="tags-row">${tagsHtml}</div>
      <div class="card-actions">
        <button class="btn btn-sm btn-primary" data-detail-journal="${escapeHtml(j.id)}" type="button">Details &amp; Fees</button>
        <button class="btn btn-sm" data-shortlist="${escapeHtml(j.id)}" type="button">+ Shortlist</button>
        <a class="btn btn-sm btn-ghost" href="${escapeHtml(j.cfpUrl || j.url)}" target="_blank" rel="noopener">CFPs ↗</a>
      </div>
    </article>
  `;
}

function renderJournals() {
  const list = getFilteredJournals();
  $("#journals-grid").innerHTML = list.map(renderJournalCard).join("");
  $("#journals-empty").classList.toggle("hidden", list.length > 0);
}

function renderFreeJournals() {
  const list = state.journals.filter((j) => isFreeToPublish(j) || j.waiverFriendly);
  $("#free-grid").innerHTML = list.map(renderJournalCard).join("");
}

function renderCalls() {
  const q = $("#call-search").value.trim().toLowerCase();
  const status = $("#call-status-filter").value;

  const list = state.calls.filter((c) => {
    if (status !== "all" && c.status !== status) return false;
    if (!q) return true;
    const hay = [c.title, c.journal, c.publisher, c.description, ...(c.topics || [])]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  $("#calls-grid").innerHTML = list
    .map((c) => {
      const d = daysUntil(c.deadline);
      let badgeHtml = `<span class="badge badge-blue">${escapeHtml(c.status)}</span>`;
      if (d !== null) {
        if (d < 0) badgeHtml = `<span class="badge badge-danger">Closed (${Math.abs(d)}d ago)</span>`;
        else if (d <= 30) badgeHtml = `<span class="badge badge-danger">Due in ${d}d (${escapeHtml(c.deadline)})</span>`;
        else badgeHtml = `<span class="badge badge-amber">Due in ${d}d (${escapeHtml(c.deadline)})</span>`;
      }

      const topicsHtml = (c.topics || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("");

      return `
        <article class="card">
          <div class="card-top">
            ${badgeHtml}
            <span class="badge">${escapeHtml(c.publisher || "")}</span>
          </div>
          <h3>${escapeHtml(c.title)}</h3>
          <div class="card-meta">
            <span><strong>Journal:</strong> ${escapeHtml(c.journal)}</span>
            <span><strong>Window:</strong> ${escapeHtml(c.deadlineLabel || "Rolling")}</span>
          </div>
          <p class="card-desc">${escapeHtml(c.description || "")}</p>
          <div class="tags-row">${topicsHtml}</div>
          <div class="card-actions">
            <a class="btn btn-sm btn-primary" href="${escapeHtml(c.url)}" target="_blank" rel="noopener">Open CFP Portal ↗</a>
            ${c.deadline ? `<button class="btn btn-sm" data-ics="${escapeHtml(c.id)}" type="button">📅 .ics</button>` : ""}
          </div>
        </article>
      `;
    })
    .join("");

  $("#calls-empty").classList.toggle("hidden", list.length > 0);
}

function renderFeed() {
  const q = $("#feed-search").value.trim().toLowerCase();
  const topic = $("#feed-topic-filter").value;

  const list = state.feed.filter((item) => {
    if (topic !== "all" && item.topic !== topic) return false;
    if (!q) return true;
    return [item.title, item.journal, item.topic].join(" ").toLowerCase().includes(q);
  });

  $("#feed-grid").innerHTML = list
    .map((item) => `
      <article class="card">
        <div class="card-top">
          <span class="badge badge-blue">${escapeHtml(item.topic)}</span>
          <span class="badge ${item.isOA ? "badge-free" : ""}">${item.isOA ? "Open Access" : escapeHtml(item.publicationDate)}</span>
        </div>
        <h3>${escapeHtml(item.title)}</h3>
        <div class="card-meta">
          <span><strong>Journal:</strong> ${escapeHtml(item.journal)}</span>
          <span><strong>Published:</strong> ${escapeHtml(item.publicationDate)}</span>
        </div>
        <div class="card-actions">
          <a class="btn btn-sm btn-primary" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">Read Article / Journal ↗</a>
        </div>
      </article>
    `)
    .join("");

  $("#feed-empty").classList.toggle("hidden", list.length > 0);
}

function renderPipeline() {
  const list = state.pipeline;
  $("#pipeline-empty").classList.toggle("hidden", list.length > 0);
  const stages = ["Shortlisted", "Drafting", "Submitted", "Under Review", "Revision", "Accepted"];

  $("#pipeline-list").innerHTML = list
    .map((item) => {
      const options = stages
        .map((s) => `<option value="${s}" ${item.stage === s ? "selected" : ""}>${s}</option>`)
        .join("");

      return `
        <div class="pipeline-item">
          <div>
            <strong>${escapeHtml(item.manuscript)}</strong>
            ${item.notes ? `<div class="pipeline-notes">${escapeHtml(item.notes)}</div>` : ""}
          </div>
          <div>
            <span class="subtitle">Target Journal</span>
            <div>${escapeHtml(item.journal)}</div>
          </div>
          <div>
            <select data-pipeline-stage="${escapeHtml(item.id)}" aria-label="Submission stage">
              ${options}
            </select>
          </div>
          <div class="meta-pill">${escapeHtml(item.targetDate || "No date")}</div>
          <div>
            <button class="btn btn-sm btn-ghost" data-remove-pipeline="${escapeHtml(item.id)}" type="button">Remove</button>
          </div>
        </div>
      `;
    })
    .join("");
}

function openJournalModal(id) {
  const j = state.journals.find((item) => item.id === id);
  if (!j) return;

  $("#modal-badge").className = `badge ${isFreeToPublish(j) ? "badge-free" : "badge-blue"}`;
  $("#modal-badge").textContent = j.oaModel;
  $("#modal-title").textContent = j.name;
  $("#modal-subtitle").textContent = `${j.publisher} · ${j.category} · ISSN ${j.issn || "—"}`;

  $("#modal-body").innerHTML = `
    <div class="detail-row"><span class="detail-label">Acceptance Rate</span><span>${escapeHtml(j.acceptanceTier || "—")} (${escapeHtml(j.acceptanceRate || "—")})</span></div>
    <div class="detail-row"><span class="detail-label">Indexing</span><span>${escapeHtml(j.indexing || "—")}</span></div>
    <div class="detail-row"><span class="detail-label">Review Speed</span><span>${escapeHtml(j.reviewSpeed || "—")}</span></div>
    <div class="detail-row"><span class="detail-label">APC &amp; Waivers</span><span>${escapeHtml(j.apcNote || "—")}</span></div>
    <div class="detail-row"><span class="detail-label">Scope</span><span>${escapeHtml(j.scope || "—")}</span></div>
    <div class="detail-row"><span class="detail-label">Research Fit</span><span class="tags-row">${(j.fitTags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("")}</span></div>
  `;

  $("#modal-footer").innerHTML = `
    <a class="btn btn-primary btn-sm" href="${escapeHtml(j.url)}" target="_blank" rel="noopener">Journal Homepage ↗</a>
    ${j.submitUrl ? `<a class="btn btn-sm" href="${escapeHtml(j.submitUrl)}" target="_blank" rel="noopener">Author Guidelines ↗</a>` : ""}
    ${j.cfpUrl ? `<a class="btn btn-sm" href="${escapeHtml(j.cfpUrl)}" target="_blank" rel="noopener">Special Issues / CFPs ↗</a>` : ""}
    <button class="btn btn-sm" data-shortlist="${escapeHtml(j.id)}" type="button">+ Add to My Pipeline</button>
  `;

  $("#detail-modal").classList.remove("hidden");
}

function downloadIcs(callId) {
  const c = state.calls.find((x) => x.id === callId);
  if (!c || !c.deadline) return;
  const dt = c.deadline.replace(/-/g, "");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GeoPublish Tracker//EN",
    "BEGIN:VEVENT",
    `UID:${c.id}@geopublish`,
    `DTSTART;VALUE=DATE:${dt}`,
    `SUMMARY:CFP Deadline: ${c.title}`,
    `DESCRIPTION:${c.journal} - ${c.url}`,
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${c.id}.ics`;
  a.click();
}

function shortlistJournal(journalId) {
  const j = state.journals.find((x) => x.id === journalId);
  if (!j) return;
  const manuscript = prompt(`Working manuscript title to target "${j.abbr || j.name}":`, "Untitled Manuscript");
  if (!manuscript) return;

  state.pipeline.unshift({
    id: `pipe-${Date.now()}`,
    manuscript: manuscript.trim(),
    journal: j.name,
    stage: "Shortlisted",
    targetDate: "",
    notes: j.apcNote || ""
  });
  saveLocal(STORAGE_KEYS.pipeline, state.pipeline);
  updateStats();
  renderPipeline();
}

function renderAll() {
  updateStats();
  renderJournals();
  renderCalls();
  renderFeed();
  renderFreeJournals();
  renderPipeline();
}

function bindEvents() {
  $$(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      $$(".tab-btn").forEach((b) => b.classList.remove("active"));
      $$(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      $(`#tab-${btn.dataset.tab}`).classList.add("active");
    });
  });

  ["#journal-search", "#category-filter", "#acceptance-filter", "#journal-sort"].forEach((sel) => {
    $(sel).addEventListener("input", renderJournals);
    $(sel).addEventListener("change", renderJournals);
  });

  $("#fit-chips").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip-btn");
    if (!btn) return;
    $$("#fit-chips .chip-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.selectedTag = btn.dataset.tag;
    renderJournals();
  });

  $("#call-search").addEventListener("input", renderCalls);
  $("#call-status-filter").addEventListener("change", renderCalls);

  $("#feed-search").addEventListener("input", renderFeed);
  $("#feed-topic-filter").addEventListener("change", renderFeed);

  document.addEventListener("click", (e) => {
    const detailBtn = e.target.closest("[data-detail-journal]");
    if (detailBtn) openJournalModal(detailBtn.dataset.detailJournal);

    const shortlistBtn = e.target.closest("[data-shortlist]");
    if (shortlistBtn) shortlistJournal(shortlistBtn.dataset.shortlist);

    const icsBtn = e.target.closest("[data-ics]");
    if (icsBtn) downloadIcs(icsBtn.dataset.ics);

    const remPipe = e.target.closest("[data-remove-pipeline]");
    if (remPipe) {
      state.pipeline = state.pipeline.filter((p) => p.id !== remPipe.dataset.removePipeline);
      saveLocal(STORAGE_KEYS.pipeline, state.pipeline);
      updateStats();
      renderPipeline();
    }

    if (e.target.closest("[data-close-modal]")) $("#detail-modal").classList.add("hidden");
    if (e.target.closest("[data-close-add]")) $("#add-modal").classList.add("hidden");
  });

  $("#pipeline-list").addEventListener("change", (e) => {
    const sel = e.target.closest("[data-pipeline-stage]");
    if (!sel) return;
    const item = state.pipeline.find((p) => p.id === sel.dataset.pipelineStage);
    if (item) {
      item.stage = sel.value;
      saveLocal(STORAGE_KEYS.pipeline, state.pipeline);
    }
  });

  const openAdd = (type = "journal") => {
    $("#add-modal").classList.remove("hidden");
    $$("[data-add-type]").forEach((b) => b.classList.toggle("active", b.dataset.addType === type));
    $("#custom-journal-form").classList.toggle("hidden", type !== "journal");
    $("#custom-call-form").classList.toggle("hidden", type !== "call");
    $("#custom-pipeline-form").classList.toggle("hidden", type !== "pipeline");
  };

  $("#open-add-modal-btn").addEventListener("click", () => openAdd("journal"));
  $("#add-pipeline-btn").addEventListener("click", () => openAdd("pipeline"));

  $$("[data-add-type]").forEach((btn) => {
    btn.addEventListener("click", () => openAdd(btn.dataset.addType));
  });

  $("#custom-journal-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const entry = {
      id: `custom-j-${Date.now()}`,
      name: fd.get("name"),
      abbr: fd.get("name"),
      publisher: fd.get("publisher"),
      category: fd.get("category"),
      oaModel: fd.get("oaModel"),
      apcNote: fd.get("apcNote") || "Custom entry",
      waiverFriendly: true,
      acceptanceTier: "Moderate-High",
      acceptanceRate: "Custom",
      indexing: "Custom",
      reviewSpeed: "Custom",
      scope: fd.get("scope") || "",
      fitTags: String(fd.get("fitTags") || "").split(",").map((s) => s.trim()).filter(Boolean),
      url: fd.get("url"),
      cfpUrl: fd.get("cfpUrl") || fd.get("url")
    };
    const custom = loadLocal(STORAGE_KEYS.customJournals, []);
    custom.push(entry);
    saveLocal(STORAGE_KEYS.customJournals, custom);
    state.journals.push(entry);
    e.target.reset();
    $("#add-modal").classList.add("hidden");
    renderAll();
  });

  $("#custom-call-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const deadline = fd.get("deadline") || null;
    const entry = {
      id: `custom-c-${Date.now()}`,
      title: fd.get("title"),
      journal: fd.get("journal"),
      publisher: fd.get("publisher") || "Custom",
      status: fd.get("status"),
      deadline,
      deadlineLabel: deadline || "Rolling / Ongoing",
      topics: String(fd.get("topics") || "").split(",").map((s) => s.trim()).filter(Boolean),
      description: fd.get("description") || "",
      url: fd.get("url")
    };
    const custom = loadLocal(STORAGE_KEYS.customCalls, []);
    custom.push(entry);
    saveLocal(STORAGE_KEYS.customCalls, custom);
    state.calls.unshift(entry);
    e.target.reset();
    $("#add-modal").classList.add("hidden");
    renderAll();
  });

  $("#custom-pipeline-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    state.pipeline.unshift({
      id: `pipe-${Date.now()}`,
      manuscript: fd.get("manuscript"),
      journal: fd.get("journal"),
      stage: fd.get("stage"),
      targetDate: fd.get("targetDate") || "",
      notes: fd.get("notes") || ""
    });
    saveLocal(STORAGE_KEYS.pipeline, state.pipeline);
    e.target.reset();
    $("#add-modal").classList.add("hidden");
    renderAll();
  });

  $("#export-pipeline-btn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state.pipeline, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "geopublish-pipeline.json";
    a.click();
  });

  $("#import-pipeline-input").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed)) {
        state.pipeline = parsed;
        saveLocal(STORAGE_KEYS.pipeline, state.pipeline);
        renderAll();
      }
    } catch {
      alert("Invalid JSON file.");
    }
  });
}

initTheme();
bindEvents();
loadData();
