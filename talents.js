"use strict";

const raidTalents = (() => {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
  let openSpec = "";
  let openRow;
  let activeTooltip;
  let talentSnapshotPromise;
  const iconBundles = new Map();

  function loadTalentIcons(spec) {
    const classId = spec.split("-")[0];
    if (!iconBundles.has(classId)) {
      iconBundles.set(classId, request("./talent-icons/" + encodeURIComponent(classId) + ".json").catch(error => {
        iconBundles.delete(classId);
        throw error;
      }));
    }
    return iconBundles.get(classId);
  }

  function loadTalentSnapshot(revision) {
    talentSnapshotPromise ??= request("./talent-snapshot.json?v=" + encodeURIComponent(revision)).catch(error => {
      talentSnapshotPromise = null;
      throw error;
    });
    return talentSnapshotPromise;
  }

  function withCounts(nodes, counts) {
    return nodes.map((node, i) => ({
      ...node, count: counts[i][0],
      entries: node.entries.map((entry, j) => ({...entry, count: counts[i][j + 1]})),
    }));
  }

  async function snapshotTalents(difficulty, boss, spec) {
    const {talentRevision} = await snapshot();
    const {build, layouts, encounters} = await loadTalentSnapshot(talentRevision);
    const layout = layouts[spec];
    const data = encounters[difficulty][boss][spec];
    return {
      build, known: data.known,
      classNodes: withCounts(layout.classNodes, data.classNodes),
      specNodes: withCounts(layout.specNodes, data.specNodes),
      heroes: layout.heroes.map((branch, i) => ({
        name: branch.name, count: data.heroes[i].count,
        nodes: withCounts(branch.nodes, data.heroes[i].nodes),
      })),
    };
  }

  function percentage(count, total) {
    return total ? percent.format(count / total) : "—";
  }

  function treeGraph(nodes, sampleCount, title, icons) {
    const graph = el("div", "talent-graph");
    graph.setAttribute("role", "group");
    graph.setAttribute("aria-label", title);
    if (!nodes.length) return graph;

    const left = Math.min(...nodes.map(node => node.x));
    const top = Math.min(...nodes.map(node => node.y));
    const width = Math.max(...nodes.map(node => node.x)) - left;
    const height = Math.max(...nodes.map(node => node.y)) - top;
    const padX = 280;
    const padY = 280;
    const layoutWidth = width + padX * 2;
    const layoutHeight = height + padY * 2;
    graph.style.setProperty("--tree-ratio", layoutWidth / layoutHeight);
    const positions = new Map(nodes.map(node => [node.id, [
      (node.x - left + padX) / layoutWidth * 100, (node.y - top + padY) / layoutHeight * 100,
    ]]));
    const edges = document.createElementNS(svgNamespace, "svg");
    edges.setAttribute("viewBox", "0 0 100 100");
    edges.setAttribute("preserveAspectRatio", "none");
    edges.setAttribute("aria-hidden", "true");
    edges.classList.add("talent-edges");
    for (const node of nodes) {
      const [x, y] = positions.get(node.id);
      for (const nextId of node.next) {
        if (!positions.has(nextId)) continue;
        const [nextX, nextY] = positions.get(nextId);
        const line = document.createElementNS(svgNamespace, "line");
        line.setAttribute("x1", x);
        line.setAttribute("y1", y);
        line.setAttribute("x2", nextX);
        line.setAttribute("y2", nextY);
        line.setAttribute("vector-effect", "non-scaling-stroke");
        edges.append(line);
      }
    }
    graph.append(edges);

    for (const node of nodes) {
      const [x, y] = positions.get(node.id);
      const marker = nodeMarker(node, sampleCount, icons);
      marker.style.setProperty("--node-x", x + "%");
      marker.style.setProperty("--node-y", y + "%");
      graph.append(marker);
    }
    return graph;
  }

  function spellIcon(entry, icons) {
    const icon = el("img");
    const name = entry.icon.toLowerCase().replace(/\.tga$/, "");
    icon.src = icons[name] || icons.inv_misc_questionmark;
    icon.alt = "";
    icon.loading = "lazy";
    icon.width = icon.height = 30;
    return icon;
  }

  function hideTooltip() {
    activeTooltip?.tooltip.remove();
    activeTooltip = null;
  }

  function positionTooltip() {
    if (!activeTooltip) return;
    const { marker, tooltip } = activeTooltip;
    const anchor = marker.getBoundingClientRect();
    const viewport = document.documentElement;
    if (!marker.isConnected || !anchor.width || anchor.bottom <= 0 || anchor.top >= viewport.clientHeight
      || anchor.right <= 0 || anchor.left >= viewport.clientWidth) {
      hideTooltip();
      return;
    }

    const gap = 7;
    const edge = 8;
    const { width, height } = tooltip.getBoundingClientRect();
    const centered = anchor.left + (anchor.width - width) / 2;
    const above = anchor.top - height - gap;
    const top = above >= edge ? above : anchor.bottom + gap;
    tooltip.style.left = Math.max(edge, Math.min(centered, viewport.clientWidth - width - edge)) + "px";
    tooltip.style.top = Math.max(edge, Math.min(top, viewport.clientHeight - height - edge)) + "px";
  }

  function nodeMarker(node, sampleCount, icons, summarizeChoice = false) {
    const primary = node.entries.reduce((best, entry) => entry.count > best.count ? entry : best);
    const selected = summarizeChoice ? primary.count : node.count;
    const total = summarizeChoice ? node.count : sampleCount;
    const marker = el("div", "talent-node");
    marker.tabIndex = 0;
    marker.classList.toggle("talent-choice", node.choice);
    marker.classList.toggle("talent-tiered", !node.choice && node.entries.length > 1);
    marker.classList.toggle("talent-unused", total > 0 && !selected);
    marker.style.setProperty("--pick-rate", Math.round(selected / Math.max(1, total) * 100) + "%");
    const optionTotal = node.choice ? node.count : sampleCount;
    const labels = node.entries.map(entry => entry.name + " · " + percentage(entry.count, optionTotal));
    marker.setAttribute("aria-label", labels.join(" / "));

    const tooltip = el("div", "talent-tooltip");
    tooltip.setAttribute("aria-hidden", "true");
    if (node.choice) {
      tooltip.classList.add("talent-choice-tooltip");
      for (const entry of node.entries) {
        const option = el("div", "talent-choice-option");
        const label = el("span", "talent-choice-label", entry.name + " · ");
        label.append(el("span", "talent-choice-rate", percentage(entry.count, optionTotal)));
        option.append(spellIcon(entry, icons), label);
        tooltip.append(option);
      }
    } else {
      for (const label of labels) tooltip.append(el("span", "", label));
    }
    function showTooltip() {
      if (activeTooltip?.marker !== marker) {
        hideTooltip();
        activeTooltip = { marker, tooltip };
        document.body.append(tooltip);
      }
      positionTooltip();
    }
    function dismissTooltip() {
      if (activeTooltip?.marker === marker) hideTooltip();
    }
    marker.addEventListener("pointerenter", showTooltip);
    marker.addEventListener("pointerleave", dismissTooltip);
    marker.addEventListener("focus", showTooltip);
    marker.addEventListener("blur", dismissTooltip);
    marker.append(spellIcon(primary, icons), el("span", "talent-node-rate", percentage(selected, total)));
    return marker;
  }

  function talentColumn(heading, nodes, count, icons) {
    const section = el("section", "talent-column");
    section.append(el("h4", "", heading), treeGraph(nodes, count, heading, icons));
    return section;
  }

  function heroBranch(branch, sampleCount, icons) {
    const section = el("section", "talent-column");
    const label = formatter.format(branch.count) + " (" + percentage(branch.count, sampleCount) + ")";
    const title = el("h4", "", branch.name);
    title.append(el("span", "talent-branch-rate", label));
    section.append(title);

    const choices = branch.nodes.filter(node => node.choice)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    if (choices.length) {
      const list = el("div", "talent-choices");
      for (const node of choices) list.append(nodeMarker(node, branch.count, icons, true));
      section.append(list);
    }
    return section;
  }

  function render(container, data, color, icons) {
    container.style.setProperty("--talent-color", color);
    const heading = el("div", "talent-heading");
    heading.append(
      el("h4", "", translate("天赋选取率", "Talent pick rates")),
      el("span", "", translate("天赋树 " + data.build, "Tree " + data.build)),
    );
    if (!data.known) heading.append(el("span", "", translate("当前筛选暂无可用的天赋记录", "No talent data for this filter")));
    const chart = el("div", "talent-chart");
    const heroes = el("section", "talent-heroes");
    heroes.append(el("h4", "", translate("英雄天赋", "Hero talents")));
    for (const branch of data.heroes) heroes.append(heroBranch(branch, data.known, icons));
    chart.append(
      talentColumn(translate("职业天赋", "Class talents"), data.classNodes, data.known, icons),
      heroes,
      talentColumn(translate("专精天赋", "Spec talents"), data.specNodes, data.known, icons),
    );
    container.replaceChildren(heading, chart);
  }

  function collapse() {
    hideTooltip();
    openRow?.(false);
    openRow = null;
    openSpec = "";
  }

  function attach(specCell, identity, row, rankRow, boss) {
    const spec = row.icon.split("/").pop().replace(/\.jpg$/, "");
    const difficulty = state.difficulty;
    const query = new URLSearchParams({ difficulty, boss, spec });
    const trigger = el("button", "spec-identity talent-trigger");
    trigger.type = "button";
    trigger.append(...identity.childNodes, el("span", "talent-chevron"));
    trigger.setAttribute("aria-expanded", "false");
    const detail = rankRow.parentNode.insertRow();
    detail.className = "talent-detail";
    detail.id = "talents-" + spec;
    detail.hidden = true;
    trigger.setAttribute("aria-controls", detail.id);
    const cell = detail.insertCell();
    cell.colSpan = 7;
    const content = el("div", "talent-content");
    content.setAttribute("aria-live", "polite");
    cell.append(content);
    specCell.replaceChildren(trigger);

    function setOpen(active) {
      detail.hidden = !active;
      trigger.setAttribute("aria-expanded", String(active));
    }

    async function show() {
      hideTooltip();
      openRow?.(false);
      openRow = setOpen;
      openSpec = spec;
      setOpen(true);
      content.textContent = translate("正在读取天赋数据…", "Loading talent data…");
      try {
        const [data, icons] = await Promise.all([
          isSnapshot ? snapshotTalents(difficulty, boss, spec) : request("/api/talents?" + query),
          loadTalentIcons(spec),
        ]);
        if (content.isConnected && !detail.hidden) render(content, data, row.color, icons);
      } catch {
        if (content.isConnected && !detail.hidden) {
          content.textContent = translate("天赋数据读取失败。收起后重试。", "Could not load talents. Collapse and reopen to retry.");
        }
      }
    }

    trigger.addEventListener("click", () => {
      if (detail.hidden) {
        show();
      } else {
        collapse();
      }
    });
    if (openSpec === spec) show();
  }

  document.addEventListener("scroll", positionTooltip, { capture: true, passive: true });
  window.addEventListener("resize", positionTooltip);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") hideTooltip();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) collapse();
  });

  return { attach, collapse };
})();