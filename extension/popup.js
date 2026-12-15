(function () {
  const Core = window.TableSnapCore;
  let detectedTables = [];
  let selectedIdx = 0;
  let selectedCols = new Set();
  let isPro = false;
  let activeTabId = null;

  const $ = (id) => document.getElementById(id);

  function showToast(msg, isErr = false) {
    const el = $("toast");
    el.textContent = msg;
    el.style.background = isErr ? "rgba(239,68,68,.18)" : "rgba(16,185,129,.18)";
    el.style.borderColor = isErr ? "rgba(239,68,68,.45)" : "rgba(16,185,129,.45)";
    el.style.color = isErr ? "#fca5a5" : "#6ee7b7";
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function switchTab(name) {
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
  }

  function updatePlanUI() {
    const pill = $("plan-pill");
    pill.textContent = isPro ? "PRO" : "FREE";
    pill.classList.toggle("pro", isPro);
    document.querySelectorAll(".pro-tag").forEach((t) => t.classList.toggle("hidden", isPro));
    $("deactivate-btn").classList.toggle("hidden", !isPro);
  }

  async function loadLicense() {
    try {
      const stored = await chrome.storage.local.get(["tablesnap_license"]);
      const lic = stored.tablesnap_license;
      if (lic && lic.valid) {
        isPro = true;
        $("license-input").value = lic.key || "";
        $("license-msg").textContent = "Pro Lifetime active" + (lic.email ? ` (${lic.email})` : "");
      }
    } catch {}
    updatePlanUI();
  }

  // Runs inside the active tab via chrome.scripting.executeScript
  function pageScanTables() {
    const results = [];
    const seenEls = new Set();

    function visibleText(el) {
      return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
    }

    function guessTitle(el, idx) {
      const cap = el.querySelector && el.querySelector("caption");
      if (cap && visibleText(cap)) return visibleText(cap).slice(0, 60);
      const aria = el.getAttribute && (el.getAttribute("aria-label") || el.getAttribute("data-title"));
      if (aria) return aria.trim().slice(0, 60);
      let prev = el.previousElementSibling;
      for (let i = 0; i < 3 && prev; i++) {
        if (/^H[1-6]$/.test(prev.tagName) && visibleText(prev)) return visibleText(prev).slice(0, 60);
        prev = prev.previousElementSibling;
      }
      return `Table ${idx + 1}`;
    }

    // 1. Standard HTML <table> elements
    const htmlTables = Array.from(document.querySelectorAll("table"));
    htmlTables.forEach((tbl) => {
      if (seenEls.has(tbl)) return;
      const trs = Array.from(tbl.querySelectorAll("tr")).filter((tr) => tr.closest("table") === tbl);
      if (trs.length < 2) return;
      const rawRows = [];
      let cellCount = 0;
      for (const tr of trs) {
        const cells = Array.from(tr.children).filter((c) => c.tagName === "TD" || c.tagName === "TH");
        if (!cells.length) continue;
        cellCount += cells.length;
        rawRows.push(
          cells.map((c) => ({
            text: visibleText(c),
            colspan: Number(c.getAttribute("colspan")) || 1,
            rowspan: Number(c.getAttribute("rowspan")) || 1,
          }))
        );
      }
      if (rawRows.length >= 2 && cellCount >= 4) {
        const id = results.length;
        tbl.setAttribute("data-tablesnap-id", String(id));
        seenEls.add(tbl);
        results.push({ id, title: guessTitle(tbl, id), rawRows, cellCount, kind: "table" });
      }
    });

    // 2. ARIA [role="table"] and [role="grid"]
    const ariaTables = Array.from(document.querySelectorAll('[role="table"], [role="grid"]'));
    ariaTables.forEach((el) => {
      if (seenEls.has(el) || el.tagName === "TABLE") return;
      const rows = Array.from(el.querySelectorAll('[role="row"]'));
      if (rows.length < 2) return;
      const rawRows = [];
      let cellCount = 0;
      for (const row of rows) {
        const cells = Array.from(row.querySelectorAll('[role="columnheader"], [role="rowheader"], [role="cell"], [role="gridcell"]'));
        if (!cells.length) continue;
        cellCount += cells.length;
        rawRows.push(cells.map((c) => ({ text: visibleText(c), colspan: 1, rowspan: 1 })));
      }
      if (rawRows.length >= 2 && cellCount >= 4) {
        const id = results.length;
        el.setAttribute("data-tablesnap-id", String(id));
        seenEls.add(el);
        results.push({ id, title: guessTitle(el, id), rawRows, cellCount, kind: "aria" });
      }
    });

    results.sort((a, b) => b.cellCount - a.cellCount);
    return results;
  }

  function pageHighlightTable(targetId) {
    document.querySelectorAll("[data-tablesnap-hl]").forEach((el) => {
      el.style.outline = el.getAttribute("data-tablesnap-prev-outline") || "";
      el.removeAttribute("data-tablesnap-hl");
    });
    if (targetId === null || targetId === undefined) return;
    const el = document.querySelector(`[data-tablesnap-id="${targetId}"]`);
    if (el) {
      el.setAttribute("data-tablesnap-prev-outline", el.style.outline || "");
      el.setAttribute("data-tablesnap-hl", "1");
      el.style.outline = "3px solid #10b981";
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function highlightSelected() {
    if (!activeTabId || !detectedTables[selectedIdx]) return;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        func: pageHighlightTable,
        args: [detectedTables[selectedIdx].id],
      });
    } catch {}
  }

  function getProcessedRows(tableObj) {
    const opts = {
      normalizeNumbers: $("opt-numbers").checked,
      dropEmptyRows: $("opt-empty").checked,
    };
    const expanded = Core.expandSpanGrid(tableObj.rawRows, opts);
    const cols = Array.from(selectedCols).sort((a, b) => a - b);
    const filtered = tableObj === detectedTables[selectedIdx] ? Core.filterColumns(expanded, cols) : expanded;
    return Core.applyRowLimit(filtered, isPro);
  }

  function initColumnSelection() {
    const t = detectedTables[selectedIdx];
    selectedCols = new Set();
    if (!t) return;
    const expanded = Core.expandSpanGrid(t.rawRows, { dropEmptyRows: true });
    const numCols = expanded[0] ? expanded[0].length : 0;
    for (let i = 0; i < numCols; i++) selectedCols.add(i);
    renderColPills(expanded[0] || []);
  }

  function renderColPills(headers) {
    const box = $("col-pills");
    box.innerHTML = "";
    headers.forEach((h, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "col-pill" + (selectedCols.has(i) ? " on" : "");
      btn.textContent = (h || `Col ${i + 1}`).slice(0, 22);
      btn.onclick = () => {
        if (selectedCols.has(i) && selectedCols.size > 1) selectedCols.delete(i);
        else selectedCols.add(i);
        btn.classList.toggle("on", selectedCols.has(i));
        renderPreview();
      };
      box.appendChild(btn);
    });
  }

  function renderPreview() {
    const t = detectedTables[selectedIdx];
    if (!t) return;
    $("col-count").textContent = String(selectedCols.size);
    const { rows, truncated, totalRows } = getProcessedRows(t);
    const colCount = rows[0] ? rows[0].length : 0;
    $("dim-meta").textContent = `${totalRows} rows × ${colCount} cols`;
    $("trunc-note").classList.toggle("hidden", !truncated);

    const tbl = $("preview-table");
    tbl.innerHTML = "";
    const maxPreview = Math.min(rows.length, 7);
    for (let r = 0; r < maxPreview; r++) {
      const tr = document.createElement("tr");
      for (let c = 0; c < colCount; c++) {
        const cell = document.createElement(r === 0 ? "th" : "td");
        cell.textContent = rows[r][c] ?? "";
        tr.appendChild(cell);
      }
      tbl.appendChild(tr);
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function slugify(s) {
    return String(s || "table").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "table";
  }

  async function scanActiveTab() {
    $("status-sub").textContent = "Scanning active tab...";
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) throw new Error("No active tab");
      activeTabId = tab.id;
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: pageScanTables,
      });
      detectedTables = Array.isArray(result) ? result : [];
      if (!detectedTables.length) {
        $("status-sub").textContent = "0 tables found";
        $("empty-state").classList.remove("hidden");
        $("table-ui").classList.add("hidden");
        return;
      }
      $("status-sub").textContent = `${detectedTables.length} table${detectedTables.length === 1 ? "" : "s"} detected`;
      $("empty-state").classList.add("hidden");
      $("table-ui").classList.remove("hidden");

      const sel = $("table-select");
      sel.innerHTML = "";
      detectedTables.forEach((t, i) => {
        const opt = document.createElement("option");
        opt.value = String(i);
        opt.textContent = `${t.title} (${t.rawRows.length} rows)`;
        sel.appendChild(opt);
      });
      selectedIdx = 0;
      initColumnSelection();
      renderPreview();
      highlightSelected();
    } catch (e) {
      $("status-sub").textContent = "Cannot scan restricted browser page";
      $("empty-state").classList.remove("hidden");
      $("table-ui").classList.add("hidden");
    }
  }

  // Event bindings
  document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
  $("goto-pro").onclick = (e) => { e.preventDefault(); switchTab("pro"); };
  $("buy-link").href = Core.PRO_CHECKOUT_URL;
  $("rescan-btn").onclick = scanActiveTab;
  $("table-select").onchange = (e) => {
    selectedIdx = Number(e.target.value) || 0;
    initColumnSelection();
    renderPreview();
    highlightSelected();
  };
  $("opt-numbers").onchange = renderPreview;
  $("opt-empty").onchange = renderPreview;

  $("btn-tsv").onclick = async () => {
    const t = detectedTables[selectedIdx];
    if (!t) return;
    const { rows } = getProcessedRows(t);
    await navigator.clipboard.writeText(Core.toTSV(rows));
    showToast(`Copied ${rows.length} rows — paste directly into Sheets or Excel!`);
  };

  $("btn-csv").onclick = () => {
    const t = detectedTables[selectedIdx];
    if (!t) return;
    const { rows } = getProcessedRows(t);
    downloadBlob(new Blob([Core.toCSV(rows, true)], { type: "text/csv;charset=utf-8" }), `${slugify(t.title)}.csv`);
    showToast(`Downloaded ${slugify(t.title)}.csv (${rows.length} rows)`);
  };

  $("btn-md").onclick = async () => {
    const t = detectedTables[selectedIdx];
    if (!t) return;
    const { rows } = getProcessedRows(t);
    await navigator.clipboard.writeText(Core.toMarkdown(rows));
    showToast(`Copied Markdown table (${rows.length} rows)`);
  };

  $("btn-xlsx").onclick = () => {
    if (!isPro) { switchTab("pro"); return; }
    const t = detectedTables[selectedIdx];
    if (!t) return;
    const { rows } = getProcessedRows(t);
    const bytes = Core.toXLSX([{ name: t.title, rows }]);
    downloadBlob(
      new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `${slugify(t.title)}.xlsx`
    );
    showToast(`Downloaded native Excel ${slugify(t.title)}.xlsx`);
  };

  $("btn-json").onclick = () => {
    if (!isPro) { switchTab("pro"); return; }
    const t = detectedTables[selectedIdx];
    if (!t) return;
    const { rows } = getProcessedRows(t);
    downloadBlob(new Blob([Core.toJSON(rows)], { type: "application/json" }), `${slugify(t.title)}.json`);
    showToast(`Downloaded ${slugify(t.title)}.json`);
  };

  $("btn-all-xlsx").onclick = () => {
    if (!isPro) { switchTab("pro"); return; }
    const sheets = detectedTables.map((t, idx) => ({
      name: `${idx + 1}_${t.title}`,
      rows: getProcessedRows(t).rows,
    }));
    const bytes = Core.toXLSX(sheets);
    downloadBlob(
      new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      `tablesnap-all-${sheets.length}-sheets.xlsx`
    );
    showToast(`Downloaded ${sheets.length}-sheet Excel workbook!`);
  };

  $("activate-btn").onclick = async () => {
    const key = $("license-input").value.trim();
    $("license-msg").textContent = "Verifying...";
    try {
      const res = await Core.activateLicense(key);
      if (!res.valid) {
        $("license-msg").textContent = `Activation failed: ${res.reason || "invalid key"}`;
        return;
      }
      isPro = true;
      await chrome.storage.local.set({ tablesnap_license: { valid: true, key, email: res.email || null } });
      $("license-msg").textContent = "Pro Lifetime activated!";
      updatePlanUI();
      renderPreview();
    } catch (e) {
      $("license-msg").textContent = `Network error: ${e.message}`;
    }
  };

  $("deactivate-btn").onclick = async () => {
    isPro = false;
    await chrome.storage.local.remove("tablesnap_license");
    $("license-input").value = "";
    $("license-msg").textContent = "License removed.";
    updatePlanUI();
    renderPreview();
  };

  loadLicense().then(scanActiveTab);
})();
