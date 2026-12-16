"use strict";

const state = { difficulty: "4", sort: "median", boss: "" };
const trainingFilters = document.querySelector("#training-filters");
const trainingFields = ["targets", "minutes", "layout"].map(id => document.getElementById(id));
let trainingOptions = [];
let trainingId = "53728"; // Preserve the original single-target, five-minute ranking.
let preferredLayout = "Stacked";
const selectedBoss = () => state.difficulty === "0" ? trainingId : state.boss;
const isSnapshot = document.body.dataset.source === "snapshot";
const talentPanel = typeof raidTalents === "undefined" ? null : raidTalents;
let language = "zh";
const translate = (zh, en) => language === "en" ? en : zh;
let snapshotPromise;
function snapshot() {
  snapshotPromise ??= request("./snapshot.json").catch(error => {
    snapshotPromise = null;
    throw error;
  });
  return snapshotPromise;
}

async function snapshotStats() {
  const data = await snapshot();
  const boss = selectedBoss() || "all";
  const result = data.rankings[state.difficulty][boss];
  const groups = Object.fromEntries(Object.entries(result.groups).map(([role, rows]) => [
    role, [...rows].sort((a, b) => b[state.sort] - a[state.sort] || b.count - a.count),
  ]));
  const captured = new Date(data.capturedAt);
  const stamp = translate(
    "快照时间 " + dateFormatter.format(captured) + "（北京时间）",
    "Snapshot " + dateFormatterEN.format(captured) + " (UTC+8)",
  );
  const pending = data.pendingReports
    ? " · " + formatter.format(data.pendingReports) + translate(" 份战报待处理", " reports pending")
    : "";
  statusLine.textContent = stamp + pending;
  return {...result, groups, icons: data.icons, talentRevision: data.talentRevision};
}
const roles = ["dps", "tank", "healer"];
const panel = Object.fromEntries(roles.map(role => [role, document.querySelector("#" + role + "-ranking")]));
const syncButton = document.querySelector("#sync-button");
const statusLine = document.querySelector("#status");
const coverage = document.querySelector("#coverage");
const exportButton = document.querySelector("#export");
const bossSelect = document.querySelector("#boss");
const credentialDialog = document.querySelector("#credentials");
const credentialForm = document.querySelector("#credentials-form");
const formError = document.querySelector("#form-error");
const formatter = new Intl.NumberFormat("zh-CN", { useGrouping: true, maximumFractionDigits: 0 });
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
});
const dateFormatterEN = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short",
});
let importStatus = null;
let statsRequest = null;
let lastRefresh = 0;
let lastImportPhase = null;

function el(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

async function request(url, options) {
  const reply = await fetch(url, options);
  const data = await reply.json();
  if (!reply.ok) throw new Error(data.error || translate("读取数据失败。", "Could not load the data."));
  return data;
}

function filters() {
  const params = new URLSearchParams({ difficulty: state.difficulty, sort: state.sort });
  if (selectedBoss()) params.set("boss", selectedBoss());
  return params;
}

function renderBosses(bosses) {
  const training = state.difficulty === "0";
  bossSelect.disabled = training;
  document.querySelector("#raid-filter").hidden = training;
  trainingFilters.hidden = !training;
  if (training) {
    trainingOptions = bosses;
    const scenario = bosses.find(b => String(b.id) === trainingId);
    const [targets, minutes, layout] = trainingFields;
    const values = key => [...new Set(bosses.map(b => b[key]))].sort((a, b) => a - b);
    targets.replaceChildren(...values("targets").map(n => new Option(n, n)));
    minutes.replaceChildren(...values("minutes").map(n => new Option(n + translate(" 分钟", " min"), n)));
    targets.value = scenario.targets;
    minutes.value = scenario.minutes;
    layout.disabled = scenario.targets === 1;
    layout.replaceChildren(...(layout.disabled ? [new Option(translate("单目标", "Single"), "")] : [
      new Option(translate("集中", "Stacked"), "Stacked"),
      new Option(translate("分散", "Spread"), "Spread"),
    ]));
    layout.value = scenario.layout;
    return;
  }
  const options = [new Option(translate("全部首领", "All bosses"), "")];
  const zones = new Map();
  for (const boss of bosses) {
    if (!zones.has(boss.zone)) {
      const group = el("optgroup");
      group.label = boss.zone;
      zones.set(boss.zone, group);
      options.push(group);
    }
    zones.get(boss.zone).append(new Option(boss.name, boss.id));
  }
  bossSelect.replaceChildren(...options);
  bossSelect.value = state.boss;
}

function valueCell(row, metric, link) {
  const cell = el("td", metric === state.sort ? "value-selected" : "value-other");
  const label = formatter.format(row[metric]);
  if (link) {
    const anchor = el("a", "metric-link", label);
    anchor.href = row.link;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.title = translate("查看最高值对应战报", "View the highest result on Warcraft Logs");
    cell.append(anchor);
  } else {
    cell.textContent = label;
  }
  return cell;
}

function renderRanking(role, rows, icons, talentBoss) {
  if (!rows.length) {
    panel[role].replaceChildren(el("p", "empty", translate("当前筛选暂无记录", "No matching records")));
    return;
  }
  const table = el("table");
  const header = table.createTHead().insertRow();
  const [barMetrics, barHint] = {
    median: [["peak", "p95", "median"], translate("实条为中位数，淡色虚条为 95% 百分位，淡色斜线为最高值", "Solid: median · Faint: 95th percentile · Striped: maximum")],
    p95: [["peak", "p95"], translate("实条为 95% 百分位，淡色斜线为最高值", "Solid: 95th percentile · Striped: maximum")],
    peak: [["peak"], translate("实条为最高值", "Solid: maximum")],
  }[state.sort];
  const columns = [
    [translate("排名", "Rank"), ""], [translate("专精", "Spec"), ""],
    [translate("相对数值", "Relative value"), "progress-heading", barHint],
    [translate("中位数", "Median"), ""],
    [translate("95% 百分位", "95th percentile"), "percentile-heading",
      translate("约 95% 的样本在此数值或以下", "About 95% of samples are at or below this value")],
    [translate("最高值", "Maximum"), ""], [translate("样本", "Samples"), ""],
  ];
  for (const [label, cssClass, hint] of columns) {
    const cell = el("th", cssClass, label);
    cell.scope = "col";
    if (hint) cell.title = hint;
    header.append(cell);
  }
  const tbody = table.createTBody();
  const max = Math.max(...rows.map(row => row.peak), 1);
  rows.forEach((row, index) => {
    const tr = tbody.insertRow();
    tr.append(el("td", "rank", String(index + 1)));
    const spec = el("td", "specialization");
    const identity = el("div", "spec-identity");
    const icon = el("img", "spec-icon");
    icon.src = icons?.[row.icon] || row.icon;
    icon.alt = "";
    icon.width = 26;
    icon.height = 26;
    icon.decoding = "async";
    const name = el("span", "spec-name");
    name.append(el("strong", "", translate(row.spec, row.specEn || row.spec)),
      el("span", "class-name", translate(row.className, row.classEn || row.className)));
    identity.append(icon, name);
    spec.append(identity);
    tr.append(spec);
    const progressCell = el("td", "progress-cell");
    const bar = el("div", "metric-bar");
    bar.setAttribute("aria-hidden", "true");
    bar.style.setProperty("--spec-color", row.color);
    for (const metric of barMetrics) {
      const meter = el("meter", "metric-" + metric);
      meter.classList.toggle("metric-active", metric === state.sort);
      meter.max = max;
      meter.value = row[metric];
      bar.append(meter);
    }
    progressCell.append(bar);
    tr.append(
      progressCell,
      valueCell(row, "median", false),
      valueCell(row, "p95", false),
      valueCell(row, "peak", Boolean(row.link)),
      el("td", "sample-count", row.count.toLocaleString("zh-CN")),
    );
    if (talentBoss) talentPanel.attach(spec, identity, row, tr, talentBoss);
  });
  panel[role].replaceChildren(table);
}

async function refreshStats() {
  statsRequest?.abort();
  const next = new AbortController();
  statsRequest = next;
  const query = filters();
  try {
    const result = isSnapshot ? await snapshotStats() : await request("/api/stats?" + query, { signal: next.signal });
    if (next.signal.aborted) return;
    const training = state.difficulty === "0";
    document.querySelector("#healing").textContent = training ? translate("治疗专精", "Healer specializations") : "Healing";
    document.querySelector("#healing-metric").textContent = training ? translate("伤害 / DPS", "DPS") : translate("有效治疗 / HPS", "HPS");
    renderBosses(result.bosses);
    const talentBoss = talentPanel && (!isSnapshot || result.talentRevision) ? selectedBoss() : "";
    for (const role of roles) renderRanking(role, result.groups[role], result.icons, talentBoss);
    const { fights, samples, kills, wipes } = result.counts;
    coverage.textContent = fights
      ? [formatter.format(fights) + (training ? translate(" 场完成", " completed") : translate(" 场战斗", " fights")),
          formatter.format(samples) + translate(" 条样本", " samples"),
          training ? "" : kills + translate(" 击杀 / ", " kills / ") + wipes + translate(" 灭团", " wipes")]
          .filter(Boolean).join("  ·  ")
      : translate("暂无符合筛选的战斗记录", "No matching fights");
    renderCalibrationProgress();
    if (exportButton) {
      exportButton.setAttribute("aria-disabled", String(!samples));
      if (samples) exportButton.href = "/api/export?" + query;
      else exportButton.removeAttribute("href");
    }
    lastRefresh = Date.now();
  } catch (error) {
    if (error.name === "AbortError") return;
    coverage.textContent = error.message;
    exportButton?.removeAttribute("href");
    exportButton?.setAttribute("aria-disabled", "true");
  }
}

const calibrationProgress = el("p");
if (!isSnapshot) coverage.after(calibrationProgress);

function renderCalibrationProgress() {
  if (isSnapshot) return;
  const reports = importStatus?.calibrationPending || 0;
  const talents = importStatus?.calibrationTalentPending || 0;
  const message = state.difficulty !== "0" ? "" : reports
    ? translate("校准室战报待处理 ", "Calibration reports pending: ") + formatter.format(reports)
    : talents ? translate("校准室天赋待补录 ", "Calibration talent reports pending: ")
      + formatter.format(talents) + translate(" 份报告", "") : "";
  if (calibrationProgress.textContent !== message) calibrationProgress.textContent = message;
  calibrationProgress.hidden = !message;
}

function renderStatus() {
  const current = importStatus;
  if (!current) return;
  const running = current.phase === "running";
  const waiting = current.retryAt * 1000 > Date.now();
  renderCalibrationProgress();
  const background = !running && current.syncBusy;
  syncButton.disabled = running || waiting || background;
  syncButton.textContent = background ? translate("后台处理中…", "Processing…")
    : running ? translate("同步中…", "Syncing…")
    : current.incomplete ? translate("继续同步", "Resume WCL sync") : translate("同步 WCL", "Sync WCL");
  const scanned = current.reports.done ?? 0;
  const pending = current.reports.pending ?? 0;
  const skipped = current.reports.skipped ?? 0;
  const failed = current.reports.error ?? 0;
  const messagesEN = {
    running: "Checking WCL reports…", done: "WCL check complete.",
    busy: "A WCL sync is already running.", paused: "Waiting for the WCL API limit to reset.",
    auth: "Please reconnect to WCL.", error: "WCL sync failed.",
  };
  const publishingEN = {
    current: "WCL check complete. GitHub already has the latest snapshot.",
    updated: "WCL check complete. Snapshot pushed to GitHub.",
    incomplete: "Some reports still need processing. The public snapshot was not updated.",
    failed: "WCL synced. GitHub publishing failed.",
  };
  const counts = [
    (!running && current.lastSync) ? translate("上次同步 ", "Last synced ")
      + (language === "en" ? dateFormatterEN : dateFormatter).format(current.lastSync * 1000) : "",
    (scanned || running) ? translate("已处理 ", "Processed ") + formatter.format(scanned)
      + translate(" 份报告", " reports") : "",
    pending ? formatter.format(pending) + translate(" 份待处理", " pending") : "",
    current.calibrationTalentPending && !current.calibrationPending
      ? translate("校准室天赋待补录 ", "Calibration talent reports pending: ")
        + formatter.format(current.calibrationTalentPending) + translate(" 份报告", "") : "",
    skipped ? formatter.format(skipped) + translate(" 份归档或无权限", " archived or unavailable") : "",
    failed ? formatter.format(failed) + translate(" 份缺少明细", " missing details") : "",
    (!running && current.incomplete) ? translate("同步未完成", "Sync incomplete") : "",
    translate(current.message, publishingEN[current.publish] || messagesEN[current.phase] || ""),
  ];
  statusLine.textContent = counts.filter(Boolean).join("  ·  ");
  statusLine.className = ["error", "auth", "paused"].includes(current.phase) ? "problem" : "";
}

async function refreshStatus() {
  try {
    const previousStatus = importStatus;
    importStatus = await request("/api/status");
    renderStatus();
    const backgroundUpdated = previousStatus && importStatus.phase !== "running"
      && (previousStatus.lastSync !== importStatus.lastSync
        || previousStatus.reports.done !== importStatus.reports.done
        || (state.difficulty === "0" && previousStatus.calibrationTalentPending
          && !importStatus.calibrationTalentPending));
    if (backgroundUpdated || (importStatus.phase === "running" && Date.now() - lastRefresh >= 8_000)
        || (lastImportPhase === "running" && importStatus.phase !== "running")) {
      await refreshStats();
    }
    lastImportPhase = importStatus.phase;
  } catch (error) {
    statusLine.textContent = error.message;
    statusLine.className = "problem";
  }
}

async function startSync(values) {
  await request("/api/sync", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values || {}),
  });
  await refreshStatus();
}

for (const key of ["difficulty", "sort"]) {
  const controls = document.querySelector("#" + key);
  controls.addEventListener("click", event => {
    const button = event.target.closest("button[data-value]");
    if (!button || state[key] === button.dataset.value) return;
    talentPanel?.collapse();
    state[key] = button.dataset.value;
    if (key === "difficulty") bossSelect.disabled = true;
    controls.querySelectorAll("button").forEach(option => {
      option.setAttribute("aria-pressed", String(option === button));
    });
    refreshStats();
  });
}

trainingFilters.addEventListener("change", event => {
  if (state.difficulty !== "0") return;
  const [targets, minutes, layout] = trainingFields;
  if (event.target === layout) preferredLayout = layout.value;
  const scenario = trainingOptions.find(b => b.targets === Number(targets.value)
    && b.minutes === Number(minutes.value) && b.layout === (b.targets === 1 ? "" : preferredLayout));
  if (!scenario || String(scenario.id) === trainingId) return;
  talentPanel?.collapse();
  trainingId = String(scenario.id);
  refreshStats();
});

bossSelect.addEventListener("change", () => {
  if (state.difficulty === "0" || state.boss === bossSelect.value) return;
  talentPanel?.collapse();
  state.boss = bossSelect.value;
  refreshStats();
});

const translations = [...document.querySelectorAll("[data-en]")].map(el => [el, el.textContent]);
const choices = [...document.querySelectorAll("[data-language]")];
for (const button of choices) {
  button.addEventListener("click", () => {
    if (language === button.dataset.language) return;
    talentPanel?.collapse();
    language = button.dataset.language;
    document.documentElement.lang = translate("zh-CN", "en");
    for (const [el, chinese] of translations) el.textContent = translate(chinese, el.dataset.en);
    for (const choice of choices) choice.setAttribute("aria-pressed", String(choice === button));
    if (!isSnapshot) renderStatus();
    refreshStats();
  });
}

if (!isSnapshot) {
  syncButton.addEventListener("click", async () => {
    if (importStatus && (!importStatus.configured || importStatus.phase === "auth")) {
      formError.textContent = "";
      credentialDialog.showModal();
      return;
    }
    syncButton.disabled = true;
    try {
      await startSync();
    } catch (error) {
      statusLine.textContent = error.message;
      statusLine.className = "problem";
      syncButton.disabled = false;
    }
  });

  document.querySelector("#close-dialog").addEventListener("click", () => credentialDialog.close());
  credentialDialog.addEventListener("close", () => credentialForm.reset());
  credentialForm.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = credentialForm.querySelector("button[type=submit]");
    submit.disabled = true;
    formError.textContent = "";
    try {
      await startSync(Object.fromEntries(new FormData(credentialForm)));
      credentialDialog.close();
    } catch (error) {
      formError.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
  refreshStatus();
  setInterval(refreshStatus, 3_000);
}
refreshStats();
