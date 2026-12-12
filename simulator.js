"use strict";

const { groups, items } = ENCHANT_DATA;
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat("en-US");
const grades = ["ไม่มีเกรด", "D", "C", "B", "A"];
const modes = {
  general: ["Random", "สุ่มเอนชานต์", "สุ่มเอนชานต์"],
  perfect: ["Perfect", "เลือกเอนชานต์", "ใส่เอนชานต์ที่เลือก"],
  upgrade: ["Perfect Upgrade", "อัปเกรดแบบเลือกผล", "อัปเกรดเอนชานต์"],
  randomUpgrade: ["Random Upgrade", "สุ่มอัปเกรด", "สุ่มอัปเกรด"],
  reset: ["Reset", "รีเซ็ตเอนชานต์", "ลองรีเซ็ตเอนชานต์"],
};
const modeGroups = [
  ["Common", ["general", "perfect"]],
  ["Upgrade", ["upgrade", "randomUpgrade"]],
  ["Reset", ["reset"]],
];
const commonModes = modeGroups[0][1];
const upgradeModes = modeGroups[1][1];
const socketPositions = [0, 3, 1, 2];
const slotLabel = slot => `ช่อง ${slot + 1}`;
const index = new Map();
for (const group of groups) {
  for (const key of group.targets) {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(group);
  }
}

function name(key) {
  const item = items[key];
  return item.cardSlots > 0 ? `${item.name} [${item.cardSlots}]` : item.name;
}

const sortedItems = [...index.keys()]
  .sort((a, b) => name(a).localeCompare(name(b), "en", { numeric: true }))
  .map(key => [key, [key, name(key), items[key].id, items[key].kr].join(" ").toLowerCase()]);

const state = { key: "", occupied: {}, attempts: 0, zeny: 0, spent: new Map(), history: [] };
const runKey = "kro-enchant-run-v1";
const historyLimit = 50;
const formatChance = rate => `${(rate / 1000).toFixed(rate % 10 === 0 ? 2 : 3)}%`;
const formatZeny = value => `${number.format(value)} z`;
const nextSlot = () => state.group.order.find(slot => !state.occupied[slot]);
const isCount = value => Number.isSafeInteger(value) && value >= 0;

function readRun() {
  try {
    const saved = JSON.parse(localStorage.getItem(runKey));
    return index.has(saved?.key) ? saved : null;
  } catch {
    return null;
  }
}

function saveRun() {
  const status = $("save-status");
  try {
    localStorage.setItem(runKey, JSON.stringify({
      ...state, group: state.group.id, spent: [...state.spent], search: $("search").value,
    }));
    status.textContent = "บันทึกรอบนี้ในเบราว์เซอร์แล้ว";
  } catch {
    status.textContent = "เบราว์เซอร์บันทึกรอบนี้ไม่ได้";
  }
}

function updateRun() {
  render();
  saveRun();
}

function elt(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function itemIcon(key) {
  const position = items[key].icon;
  const icon = elt("span", position ? undefined : "✦", position ? "item-icon has-image" : "item-icon placeholder");
  icon.setAttribute("aria-hidden", "true");
  if (position) icon.style.backgroundPosition = position.map(offset => `${-offset}px`).join(" ");
  return icon;
}

function linkItemInfo(button, key) {
  button.type = "button";
  button.dataset.itemInfo = key;
  button.setAttribute("aria-haspopup", "dialog");
}

function itemLabel(key, text = name(key)) {
  const button = elt("button", undefined, "item-label item-info-trigger");
  linkItemInfo(button, key);
  button.append(itemIcon(key), elt("span", text, "item-name"));
  return button;
}

const itemInfoColors = {
  "777777": "#596474",
  "4d4dff": "#3838c8",
  ff0000: "#b52222",
  "32cd32": "#21714c",
};

function renderDescription(lines) {
  const fragment = document.createDocumentFragment();
  let color = "";
  for (const line of lines) {
    // Retain the visible captions of client links and omit their metadata.
    const clean = line.replace(/<INFO>[\s\S]*?<\/INFO>/gi, "").replace(/<\/?(?:NAVI|TIPBOX|URL)>/gi, "");
    if (/^_{3,}$/.test(clean.trim())) {
      fragment.append(document.createTextNode("\n"));
      continue;
    }
    for (const part of clean.split(/(\^[0-9a-f]{6})/gi)) {
      if (/^\^[0-9a-f]{6}$/i.test(part)) {
        color = part.slice(1).toLowerCase();
      } else if (part) {
        if (color === "ffffff" && part === "_") continue;
        if (!color || color === "000000" || color === "ffffff") {
          fragment.append(document.createTextNode(part));
        } else {
          const span = elt("span", part);
          span.style.color = `var(--info-${color}, var(--info-other, ${itemInfoColors[color] ?? `#${color}`}))`;
          fragment.append(span);
        }
      }
    }
    fragment.append(document.createTextNode("\n"));
  }
  return fragment;
}

function showItemInfo(key) {
  const item = items[key];
  $("item-info-icon").replaceChildren(itemIcon(key));
  $("item-info-id").textContent = `ITEM #${item.id}`;
  $("item-info-title").textContent = name(key);
  const original = $("item-info-original");
  original.textContent = item.kr ?? "";
  original.hidden = !item.kr || item.kr === item.name;
  const body = $("item-info-body");
  const description = item.descriptionEn ?? item.description;
  const hasDescription = description?.some(line => line.trim());
  body.lang = item.descriptionEn ? "en" : hasDescription ? "ko" : "th";
  body.replaceChildren(hasDescription
    ? renderDescription(description)
    : "ไม่พบคำอธิบายใน iteminfo ของไคลเอนต์");
  const source = $("item-info-source");
  const databaseUrl = item.id ? `https://www.divine-pride.net/database/item/${item.id}` : "";
  const credits = {
    roenglishre: ["ROenglishRE", "https://github.com/llchrisll/ROenglishRE"],
    divinepride: ["Divine Pride (dpRO)", databaseUrl],
  };
  const credit = credits[item.descriptionSource];
  source.hidden = !item.descriptionSource;
  source.textContent = credit ? "คำแปลอังกฤษจาก " : "คำแปลฉบับทดลองจาก Item Info เกาหลี";
  if (credit) {
    const [label, url] = credit;
    const link = elt("a", label);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    source.append(link);
  }
  const korean = $("item-info-korean");
  korean.open = false;
  korean.hidden = !item.descriptionEn || !item.description?.some(line => line.trim());
  $("item-info-korean-text").replaceChildren();
  if (!korean.hidden) $("item-info-korean-text").append(renderDescription(item.description));
  const databaseLink = $("item-info-divine-pride");
  databaseLink.hidden = !databaseUrl;
  if (databaseUrl) databaseLink.href = databaseUrl;
  $("item-info").showModal();
  body.parentElement.scrollTop = 0;
}

function fillSelect(select, entries, selected) {
  select.replaceChildren(...entries.map(([value, text]) => new Option(text, value)));
  if (selected !== undefined) select.value = selected;
}

function recipeName(group) {
  const available = Object.keys(modes).filter(mode => mode !== "reset" && Object.values(group.slots).some(slot => slot[mode]));
  return `#${group.id} · ${available.map(mode => modes[mode][0]).join(" / ")}`;
}

function renderCatalog() {
  const terms = $("search").value.toLowerCase().trim().split(/\s+/).map(term => term.replace(/^#(?=\d)/, ""));
  const results = sortedItems.filter(([, text]) => terms.every(term => text.includes(term)));
  $("search-count").textContent = `${number.format(results.length)} รายการ`;
  const fragment = document.createDocumentFragment();
  for (const [key] of results) {
    const button = elt("button", undefined, "catalog-option");
    button.type = "button";
    button.dataset.item = key;
    button.setAttribute("aria-pressed", String(key === state.key));
    const label = elt("span", name(key), "catalog-name");
    label.append(elt("small", `#${items[key].id} · ${index.get(key).length} ตาราง`));
    button.append(itemIcon(key), label);
    fragment.append(button);
  }
  if (results.length === 0) fragment.append(elt("p", "ไม่พบอุปกรณ์ที่ตรงกับคำค้น", "empty"));
  $("catalog-list").replaceChildren(fragment);
}

function clearRun() {
  state.occupied = {};
  state.attempts = 0;
  state.zeny = 0;
  state.spent.clear();
  state.history = [];
  state.last = "";
  state.lastResult = "";
  state.choice = "";
  state.upgradeSlot = null;
}

function restoreRun(saved) {
  for (const field of ["refine", "grade"]) {
    if (isCount(saved[field]) && saved[field] < $(field).options.length) state[field] = saved[field];
  }
  for (const slot of socketPositions) {
    const key = saved.occupied?.[slot];
    if (typeof key === "string" && Object.hasOwn(items, key)) state.occupied[slot] = key;
  }
  if (isCount(saved.attempts)) state.attempts = saved.attempts;
  if (isCount(saved.zeny)) state.zeny = saved.zeny;
  if (Array.isArray(saved.spent)) {
    for (const row of saved.spent) {
      if (!Array.isArray(row)) continue;
      const [key, amount] = row;
      if (typeof key === "string" && Object.hasOwn(items, key) && isCount(amount)) state.spent.set(key, amount);
    }
  }
  if (Array.isArray(saved.history)) {
    state.history = saved.history.slice(0, historyLimit).filter(entry =>
      typeof entry?.success === "boolean" && typeof entry.result === "string" && typeof entry.note === "string");
  }
  if (saved.last && saved.last === state.history[0]?.result) {
    state.last = saved.last;
    state.lastResult = state.history[0].success ? "success" : "failure";
  }
  state.mode = typeof saved.mode === "string" && Object.hasOwn(modes, saved.mode)
    ? saved.mode : preferredMode(Object.keys(modes)) ?? "general";
  if (currentPlan().upgradeSlots.has(saved.upgradeSlot)) state.upgradeSlot = saved.upgradeSlot;
  if (isCount(saved.choice) && currentPlan().options[saved.choice]?.label) state.choice = saved.choice;
  if (typeof saved.search === "string") $("search").value = saved.search;
  $("save-status").textContent = "เปิดรอบที่บันทึกไว้แล้ว";
}

function pickItem(key, saved = null) {
  if (key === state.key) return;
  state.key = key;
  clearRun();
  const recipes = index.get(key);
  state.group = recipes.find(group => group.id === saved?.group) ?? recipes[0];
  state.refine = state.group.refine;
  state.grade = state.group.grade;
  state.mode = preferredMode(Object.keys(modes)) ?? "general";
  fillSelect($("recipe"), recipes.map(group => [group.id, recipeName(group)]));
  if (saved) restoreRun(saved);
  render();
  const list = $("catalog-list");
  list.querySelector('[aria-pressed="true"]')?.setAttribute("aria-pressed", "false");
  for (const option of list.querySelectorAll("[data-item]")) {
    if (option.dataset.item === key) {
      option.setAttribute("aria-pressed", "true");
      break;
    }
  }
}

function pickGroup(id) {
  state.group = index.get(state.key).find(group => group.id === id);
  state.mode = preferredMode(Object.keys(modes)) ?? "general";
  state.choice = "";
  state.upgradeSlot = null;
  state.last = "";
  updateRun();
}

function availableMode(mode) {
  if (mode === "reset") return Boolean(state.group.reset);
  return Object.values(state.group.slots).some(slot => slot[mode]);
}

function preferredMode(keys) {
  const available = keys.filter(availableMode);
  return available.find(key => plan(key).options.length) ?? available[0];
}

function plan(mode) {
  const { group, occupied, grade } = state;
  const slot = nextSlot();
  const config = group.slots[slot];
  if (mode === "reset") {
    const empty = group.reset ? "ต้องมีเอนชานต์อย่างน้อยหนึ่งช่อง" : "อุปกรณ์นี้รีเซ็ตเอนชานต์ไม่ได้";
    return { options: group.reset ? [group.reset] : [], empty };
  }
  if (upgradeModes.includes(mode)) {
    const options = group.order.flatMap(id => {
      const first = occupied[id];
      if (!first) return [];
      const row = group.slots[id];
      if (mode === "upgrade") {
        return (row.upgrade ?? []).filter(rule => rule.from === first).map(rule => ({
          ...rule, slot: id, chance: 100_000, preview: rule.to, label: `${slotLabel(id)} · ${name(first)} → ${name(rule.to)}`,
        }));
      }
      const rule = row.randomUpgrade?.[first];
      return rule ? [{ ...rule, slot: id, chance: 100_000, preview: first, label: `${slotLabel(id)} · ${name(first)}` }] : [];
    });
    return { options, empty: "ยังไม่มีเอนชานต์ที่อัปเกรดด้วยวิธีนี้ได้" };
  }
  const empty = slot === undefined ? "เอนชานต์ครบทุกช่องในตารางนี้แล้ว" : `${slotLabel(slot)} ใช้วิธีนี้ไม่ได้ในเงื่อนไขปัจจุบัน`;
  if (mode === "perfect") {
    return { options: (config?.perfect ?? []).map(rule => ({ ...rule, preview: rule.to, label: name(rule.to), slot, chance: 100_000 })), empty };
  }
  if (mode !== "general") return { options: [], empty };
  const pool = config?.general?.[grade] ?? config?.general?.[0];
  if (!pool) return { options: [], empty };
  const chance = Math.min(100_000, config.chance + (config.bonus?.[grade] ?? 0));
  return { options: [{ ...config.cost, slot, chance, outcomes: pool }], empty };
}

function currentPlan() {
  const { options: allOptions, empty } = plan(state.mode);
  const upgradeSlots = upgradeModes.includes(state.mode) ? new Set(allOptions.map(option => option.slot)) : new Set();
  const options = state.upgradeSlot === null ? allOptions : allOptions.filter(option => option.slot === state.upgradeSlot);
  const selected = options[0]?.label ? state.choice : 0;
  return { options, selected, action: options[selected], empty, upgradeSlots };
}

function render() {
  const { group, grade, refine, mode } = state;
  const item = items[state.key];
  const icon = $("item-icon");
  icon.replaceChildren(itemIcon(state.key));
  linkItemInfo(icon, state.key);
  icon.setAttribute("aria-label", `ดูรายละเอียด ${name(state.key)}`);
  $("item-id").textContent = `ITEM #${item.id}`;
  const itemInfoTrigger = $("item-info-trigger");
  itemInfoTrigger.textContent = name(state.key);
  linkItemInfo(itemInfoTrigger, state.key);
  const gradeMin = group.grade ? `Grade ${grades[group.grade]} ขึ้นไป` : "ไม่บังคับเกรด";
  $("conditions").textContent = `ขั้นต่ำ +${group.refine} · ${gradeMin} · ตาราง #${group.id}`;
  $("recipe").value = group.id;
  $("refine").value = refine;
  $("grade").value = grade;
  $("recipe-label").hidden = index.get(state.key).length === 1;
  const next = nextSlot();
  const { options, selected, action, empty, upgradeSlots } = currentPlan();
  $("slots").replaceChildren(...socketPositions.map(slot => {
    const supported = group.order.includes(slot);
    const filled = supported ? state.occupied[slot] : null;
    const tile = elt("div", undefined, `slot ${filled ? "filled" : slot === next ? "next" : supported ? "" : "unavailable"}`);
    tile.dataset.slot = slot;
    const socket = elt("span", undefined, "socket");
    socket.setAttribute("aria-hidden", "true");
    if (filled) socket.append(itemIcon(filled));
    const result = elt("strong", filled ? name(filled) : slot === next ? "ช่องถัดไป" : supported ? "ว่าง" : "ใช้ไม่ได้");
    tile.append(elt("span", slotLabel(slot), "slot-number"));
    if (filled) {
      const button = elt("button", undefined, "socket-info item-info-trigger");
      linkItemInfo(button, filled);
      if (upgradeSlots.has(slot)) {
        button.dataset.upgradeSlot = slot;
        button.removeAttribute("aria-haspopup");
        button.setAttribute("aria-pressed", String(state.upgradeSlot === slot));
        button.setAttribute("aria-label", `เลือกอัปเกรด ${slotLabel(slot)} ${name(filled)}`);
        tile.classList.add("upgradeable");
      }
      button.append(socket, result);
      tile.append(button);
    } else {
      tile.append(socket, result);
    }
    return tile;
  }));
  const family = modeGroups.find(([, keys]) => keys.includes(mode));
  $("workbench").dataset.enchantMode = mode;
  $("modes").replaceChildren(...modeGroups.map(([label, keys], i) => {
    const button = elt("button", label);
    button.type = "button";
    button.dataset.family = i;
    button.setAttribute("aria-pressed", String(keys.includes(mode)));
    return button;
  }));
  const submodes = $("submodes");
  submodes.hidden = family[1].length < 2;
  submodes.replaceChildren(...family[1].map(key => {
    const button = elt("button", key === "upgrade" ? "Perfect" : key === "randomUpgrade" ? "Random" : modes[key][0]);
    button.type = "button";
    button.dataset.mode = key;
    const unavailableForSlot = commonModes.includes(key) && next !== undefined && !plan(key).options.length;
    button.disabled = !availableMode(key) || unavailableForSlot;
    button.setAttribute("aria-pressed", String(key === mode));
    return button;
  }));
  const [, title, execute] = modes[mode];
  $("mode-title").textContent = title;
  const resetEmpty = mode === "reset" && !Object.keys(state.occupied).length;
  let instruction = empty;
  if (action?.slot !== undefined) instruction = slotLabel(action.slot);
  else if (options.length && !action) instruction = "เลือกจากรายการก่อนเริ่ม";
  else if (action && !resetEmpty) instruction = "";
  $("mode-help").textContent = instruction;
  renderChoices(options, selected, action);
  $("chance").hidden = !action;
  $("chance").textContent = action && mode !== "randomUpgrade" ? `สำเร็จ ${formatChance(action.chance)}` : "สุ่มผลตามตาราง";
  $("chance").hidden ||= mode === "randomUpgrade";
  const materials = $("attempt-materials");
  const fee = $("attempt-fee");
  materials.replaceChildren();
  fee.hidden = !action;
  $("material-title").hidden = !action?.materials.length;
  if (action) {
    if (action.materials.length) {
      const grid = elt("div", undefined, "material-grid");
      const ordered = [...action.materials].sort(([a], [b]) => items[a].id - items[b].id);
      for (const [key, amount] of ordered) {
        const material = itemLabel(key);
        material.classList.add("material-card");
        material.append(elt("strong", `× ${number.format(amount)}`));
        grid.append(material);
      }
      materials.append(grid);
    }
    fee.replaceChildren(elt("span", "ค่าธรรมเนียม"), elt("strong", formatZeny(action.zeny)));
  }
  const eligible = grade >= group.grade && refine >= group.refine;
  const notice = eligible ? state.last : `ต้องใช้ Refine +${group.refine} ขึ้นไป${group.grade ? ` และ ${gradeMin}` : ""}`;
  $("notice").hidden = !notice;
  $("notice").textContent = notice;
  $("notice").dataset.result = eligible && notice ? state.lastResult : "";
  $("execute").textContent = execute;
  $("execute").disabled = !action || !eligible || resetEmpty;
  $("reset-status").textContent = group.reset ? `โอกาสรีเซ็ตสำเร็จ ${formatChance(group.reset.chance)}` : "อุปกรณ์นี้รีเซ็ตเอนชานต์ไม่ได้";
  renderLedger();
}

function renderChoices(options, selected, action) {
  const choices = $("choices");
  const rates = $("rate-table");
  choices.replaceChildren();
  rates.replaceChildren();
  const directUpgrade = state.mode === "randomUpgrade" && state.upgradeSlot !== null;
  if (options[0]?.label && !directUpgrade) {
    $("selection-title").textContent = state.mode === "perfect" ? "เลือกผลเอนชานต์" : "เลือกช่องที่จะอัปเกรด";
    choices.replaceChildren(...options.map((option, index) => {
      const row = elt("div", undefined, "choice-row");
      const button = elt("button", undefined, "choice-select");
      button.type = "button";
      button.dataset.choice = index;
      button.dataset.preview = option.preview;
      button.setAttribute("aria-pressed", String(index === selected));
      button.append(itemIcon(option.preview), elt("span", option.label));
      const info = elt("button", "ⓘ", "choice-info item-info-trigger");
      info.setAttribute("aria-label", `ดูรายละเอียด ${name(option.preview)}`);
      linkItemInfo(info, option.preview);
      row.append(button, info);
      return row;
    }));
  } else {
    $("selection-title").textContent = state.mode === "reset" ? "ผลของการรีเซ็ต" : "ผลที่เป็นไปได้";
    if (state.mode === "reset") choices.append(elt("p", "เอนชานต์ที่ใส่ไว้จะหายทุกช่องเมื่อรีเซ็ตสำเร็จ", "muted"));
  }
  if (action?.outcomes) {
    const rows = elt("div", undefined, "rate-scroll");
    if (action.chance < 100_000) rows.append(line("ไม่สำเร็จ", formatChance(100_000 - action.chance)));
    for (const [key, chance] of action.outcomes) rows.append(line(itemLabel(key), formatChance(chance * action.chance / 100_000)));
    rates.append(rows);
  }
}

function line(label, value) {
  const row = elt("div", undefined, "line");
  row.append(typeof label === "string" ? elt("span", label) : label, elt("span", value, "line-value"));
  return row;
}

function renderLedger() {
  $("attempt-count").textContent = `${number.format(state.attempts)} ครั้ง`;
  $("total-zeny").textContent = formatZeny(state.zeny);
  $("total-materials").replaceChildren(...(state.spent.size
    ? [...state.spent].map(([key, amount]) => line(itemLabel(key), `× ${number.format(amount)}`))
    : [elt("p", "ยังไม่ได้ใช้วัตถุดิบ", "muted")]));
  $("history").replaceChildren(...(state.history.length
    ? state.history.map(entry => {
      const row = elt("li", undefined, entry.success ? "" : "failure");
      row.append(elt("strong", entry.result), elt("span", entry.note));
      return row;
    })
    : [elt("li", "ยังไม่มีผลการจำลอง", "muted")]));
  $("new-run").disabled = state.attempts === 0 && state.choice === "" && state.upgradeSlot === null;
}

function roll() {
  // Rejection sampling avoids modulo bias on the 0–99,999 scale used by the client.
  const bits = new Uint32Array(1);
  do { crypto.getRandomValues(bits); } while (bits[0] >= 4_294_900_000);
  return bits[0] % 100_000;
}

function pickOutcome(pool) {
  let remaining = roll();
  for (const [key, weight] of pool) {
    if (remaining < weight) return key;
    remaining -= weight;
  }
  throw new Error("Invalid enchant probability table");
}

function execute() {
  const { action } = currentPlan();
  if (!action || $("execute").disabled) return;
  state.attempts++;
  state.zeny += action.zeny;
  for (const [key, amount] of action.materials) state.spent.set(key, (state.spent.get(key) ?? 0) + amount);
  const success = roll() < action.chance;
  let result = "ไม่สำเร็จ";
  if (success && state.mode === "reset") {
    state.occupied = {};
    result = "รีเซ็ตสำเร็จ";
  } else if (success) {
    const previous = state.occupied[action.slot];
    const outcome = action.to ?? pickOutcome(action.outcomes);
    state.occupied[action.slot] = outcome;
    result = outcome === previous ? `${name(outcome)} · ระดับเดิม` : name(outcome);
  }
  const slot = action.slot === undefined ? "" : ` · ${slotLabel(action.slot)}`;
  state.history.unshift({ success, result, note: `ครั้งที่ ${state.attempts} · ${modes[state.mode][0]}${slot} · ${formatZeny(action.zeny)}` });
  state.history.length = Math.min(state.history.length, historyLimit);
  state.last = result;
  state.lastResult = success ? "success" : "failure";
  state.choice = "";
  state.upgradeSlot = null;
  if (success && commonModes.includes(state.mode) && !plan(state.mode).options.length) {
    state.mode = preferredMode(commonModes);
  }
  updateRun();
}

$("search").addEventListener("input", () => {
  renderCatalog();
  saveRun();
});
$("workbench").addEventListener("click", event => {
  const trigger = event.target.closest("button[data-item-info]");
  if (trigger && !trigger.hasAttribute("data-upgrade-slot")) showItemInfo(trigger.dataset.itemInfo);
});
$("workbench").addEventListener("contextmenu", event => {
  const trigger = event.target.closest("button[data-item-info], button[data-item], button[data-preview]");
  if (!trigger) return;
  event.preventDefault();
  showItemInfo(trigger.dataset.itemInfo ?? trigger.dataset.item ?? trigger.dataset.preview);
});
$("enchant-help-trigger").addEventListener("click", () => $("enchant-help").showModal());
$("item-info").addEventListener("click", event => {
  const dialog = event.currentTarget;
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
});
$("catalog-list").addEventListener("click", event => {
  const item = event.target.closest("[data-item]");
  if (!item || item.dataset.item === state.key) return;
  pickItem(item.dataset.item);
  saveRun();
});
$("recipe").addEventListener("change", event => pickGroup(Number(event.target.value)));
for (const field of ["refine", "grade"]) {
  $(field).addEventListener("change", event => {
    state[field] = Number(event.target.value);
    state.choice = "";
    state.last = "";
    updateRun();
  });
}
function setMode(mode) {
  if (!mode || state.mode === mode) return;
  state.mode = mode;
  state.choice = "";
  state.upgradeSlot = null;
  state.last = "";
  updateRun();
}

$("modes").addEventListener("click", event => {
  const tab = event.target.closest("[data-family]");
  if (!tab || tab.getAttribute("aria-pressed") === "true") return;
  const keys = modeGroups[Number(tab.dataset.family)][1];
  setMode(preferredMode(keys) ?? keys[0]);
  $("modes").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});
$("submodes").addEventListener("click", event => {
  const tab = event.target.closest("[data-mode]");
  if (!tab) return;
  setMode(tab.dataset.mode);
  $("submodes").querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
});
$("choices").addEventListener("click", event => {
  const choice = event.target.closest("[data-choice]");
  if (!choice) return;
  state.choice = Number(choice.dataset.choice);
  state.last = "";
  updateRun();
  $("choices").querySelector('[aria-pressed="true"]')?.focus();
});
$("slots").addEventListener("click", event => {
  const button = event.target.closest("[data-upgrade-slot]");
  if (!button) return;
  const slot = Number(button.dataset.upgradeSlot);
  state.upgradeSlot = state.upgradeSlot === slot ? null : slot;
  state.choice = state.mode === "randomUpgrade" && state.upgradeSlot !== null ? 0 : "";
  state.last = "";
  updateRun();
  $("slots").querySelector(`[data-upgrade-slot="${slot}"]`)?.focus();
});
$("execute").addEventListener("click", execute);
$("new-run").addEventListener("click", () => {
  if (!confirm("ล้างผลเอนชานต์ ประวัติ และค่าใช้จ่ายของรอบนี้ แล้วเริ่มจำลองใหม่ใช่ไหม?")) return;
  clearRun();
  state.mode = preferredMode(Object.keys(modes)) ?? "general";
  updateRun();
});

const themeToggle = $("theme-toggle");
const themeKey = "kro-enchant-theme";
const root = document.documentElement;

function setTheme(dark) {
  root.dataset.theme = dark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(dark));
}

setTheme(root.dataset.theme === "dark");
themeToggle.hidden = false;
themeToggle.addEventListener("click", () => {
  const dark = root.dataset.theme !== "dark";
  setTheme(dark);
  try {
    localStorage.setItem(themeKey, root.dataset.theme);
  } catch {
    // The toggle still works when browser storage is unavailable.
  }
});

fillSelect($("refine"), Array.from({ length: 21 }, (_, i) => [i, `+${i}`]));
fillSelect($("grade"), grades.map((grade, i) => [i, grade]));
$("count").textContent = `${number.format(index.size)} อุปกรณ์ · ${number.format(groups.length)} ตาราง`;
const savedRun = readRun();
const defaultItem = index.has("Gray_W_Suits") ? "Gray_W_Suits" : sortedItems[0][0];
pickItem(savedRun?.key ?? defaultItem, savedRun);
renderCatalog();
$("workbench").hidden = false;
$("new-run").hidden = false;
