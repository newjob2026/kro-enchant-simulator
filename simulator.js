"use strict";

const { groups, items } = ENCHANT_DATA;
const $ = id => document.getElementById(id);
const number = new Intl.NumberFormat("en-US");
const grades = ["ไม่มีเกรด", "D", "C", "B", "A"];
const modes = {
  general: ["General", "สุ่มเอนชานต์", "สุ่มเอนชานต์"],
  perfect: ["Perfect", "เลือกเอนชานต์", "ใส่เอนชานต์ที่เลือก"],
  upgrade: ["Upgrade", "อัปเกรดแบบเลือกผล", "อัปเกรดเอนชานต์"],
  randomUpgrade: ["Random Upgrade", "สุ่มอัปเกรด", "สุ่มอัปเกรด"],
  reset: ["Reset", "รีเซ็ตเอนชานต์", "ลองรีเซ็ตเอนชานต์"],
};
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
const formatChance = rate => `${(rate / 1000).toFixed(rate % 10 === 0 ? 2 : 3)}%`;
const formatZeny = value => `${number.format(value)} z`;
const nextSlot = () => state.group.order.find(slot => !state.occupied[slot]);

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
  button.append(itemIcon(key), elt("span", text));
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
  state.choice = "";
}

function pickItem(key) {
  if (key === state.key) return;
  state.key = key;
  clearRun();
  const recipes = index.get(key);
  state.refine = recipes[0].refine;
  state.grade = recipes[0].grade;
  fillSelect($("recipe"), recipes.map(group => [group.id, recipeName(group)]));
  pickGroup(recipes[0].id);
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
  state.mode = Object.keys(modes).find(mode => availableMode(mode)) ?? "general";
  state.choice = "";
  state.last = "";
  render();
}

function availableMode(mode) {
  if (mode === "reset") return Boolean(state.group.reset);
  return Object.values(state.group.slots).some(slot => slot[mode]);
}

function plan(mode) {
  const { group, occupied, grade } = state;
  const slot = nextSlot();
  const config = group.slots[slot];
  if (mode === "reset") {
    const populated = Object.keys(occupied).length > 0;
    return { options: populated && group.reset ? [{ ...group.reset }] : [], empty: "ต้องมีเอนชานต์อย่างน้อยหนึ่งช่อง" };
  }
  if (mode === "upgrade" || mode === "randomUpgrade") {
    const options = group.order.flatMap(id => {
      const first = occupied[id];
      if (!first) return [];
      const row = group.slots[id];
      if (mode === "upgrade") {
        return (row.upgrade ?? []).filter(rule => rule.from === first).map(rule => ({
          ...rule, slot: id, chance: 100_000, label: `ช่อง ${id} · ${name(first)} → ${name(rule.to)}`,
        }));
      }
      const rule = row.randomUpgrade?.[first];
      return rule ? [{ ...rule, slot: id, chance: 100_000, label: `ช่อง ${id} · ${name(first)}` }] : [];
    });
    return { options, empty: "ยังไม่มีเอนชานต์ที่อัปเกรดด้วยวิธีนี้ได้" };
  }
  const empty = slot === undefined ? "เอนชานต์ครบทุกช่องในตารางนี้แล้ว" : `ช่อง ${slot} ใช้วิธีนี้ไม่ได้ในเงื่อนไขปัจจุบัน`;
  if (mode === "perfect") {
    return { options: (config?.perfect ?? []).map(rule => ({ ...rule, label: name(rule.to), slot, chance: 100_000 })), empty };
  }
  const pool = config?.general?.[grade] ?? config?.general?.[0];
  if (!pool) return { options: [], empty };
  const chance = Math.min(100_000, config.chance + (config.bonus?.[grade] ?? 0));
  return { options: [{ ...config.cost, slot, chance, outcomes: pool }], empty };
}

function currentPlan() {
  const { options, empty } = plan(state.mode);
  return { options, action: options[Number(state.choice) || 0], empty };
}

function render() {
  const { group, grade, refine, mode } = state;
  const item = items[state.key];
  $("item-icon").replaceChildren(itemIcon(state.key));
  $("item-id").textContent = `ITEM #${item.id}`;
  const itemInfoTrigger = $("item-info-trigger");
  itemInfoTrigger.textContent = name(state.key);
  linkItemInfo(itemInfoTrigger, state.key);
  $("workbench").dataset.activeMode = mode;
  const gradeMin = group.grade ? `Grade ${grades[group.grade]} ขึ้นไป` : "ไม่บังคับเกรด";
  $("conditions").textContent = `ขั้นต่ำ +${group.refine} · ${gradeMin} · ตาราง #${group.id}`;
  $("refine").value = refine;
  $("grade").value = grade;
  $("recipe-label").hidden = index.get(state.key).length === 1;
  const next = nextSlot();
  $("slots").replaceChildren(...group.order.map(slot => {
    const filled = state.occupied[slot];
    const tile = elt("div", undefined, `slot ${filled ? "filled" : slot === next ? "next" : ""}`);
    const socket = elt("span", undefined, "socket");
    socket.setAttribute("aria-hidden", "true");
    if (filled) socket.append(itemIcon(filled));
    const result = elt("strong", filled ? name(filled) : slot === next ? "ช่องถัดไป" : "ว่าง");
    tile.append(elt("span", `ช่อง ${slot}`, "slot-number"));
    if (filled) {
      const button = elt("button", undefined, "socket-info item-info-trigger");
      linkItemInfo(button, filled);
      button.append(socket, result);
      tile.append(button);
    } else {
      tile.append(socket, result);
    }
    return tile;
  }));
  $("modes").replaceChildren(...Object.keys(modes).filter(availableMode).map(key => {
    const button = elt("button", modes[key][0]);
    button.type = "button";
    button.dataset.mode = key;
    button.setAttribute("aria-pressed", String(key === mode));
    return button;
  }));
  const { options, action, empty } = currentPlan();
  const [label, title, execute] = modes[mode];
  $("mode-title").textContent = title;
  $("mode-help").textContent = action?.slot !== undefined ? `ช่อง ${action.slot} · ${label}` : action ? "ล้างเอนชานต์ทุกช่องของอุปกรณ์" : empty;
  const choices = $("choices");
  choices.replaceChildren();
  if (options[0]?.label) {
    const field = elt("label", mode === "perfect" ? "เอนชานต์ที่ต้องการ" : "เอนชานต์ที่จะอัปเกรด");
    const select = elt("select");
    select.id = "mode-choice";
    fillSelect(select, options.map((option, i) => [i, option.label]), Number(state.choice) || 0);
    field.append(select);
    choices.append(field);
    if (action?.to) choices.append(itemLabel(action.to));
  }
  $("chance").hidden = !action;
  $("chance").textContent = action && mode !== "randomUpgrade" ? `สำเร็จ ${formatChance(action.chance)}` : "สุ่มผลตามตาราง";
  $("chance").hidden ||= mode === "randomUpgrade";
  const cost = elt("div", undefined, "cost");
  if (action) {
    if (action.zeny) cost.append(elt("span", formatZeny(action.zeny), "chip currency"));
    for (const [key, amount] of action.materials) {
      const chip = elt("span", undefined, "chip");
      chip.append(itemLabel(key, `${name(key)} × ${number.format(amount)}`));
      cost.append(chip);
    }
    if (!cost.childElementCount) cost.append(elt("span", "ไม่มีค่าใช้จ่าย", "chip"));
  }
  $("attempt-cost").replaceChildren(cost);
  const eligible = grade >= group.grade && refine >= group.refine;
  const notice = eligible ? state.last : `ต้องใช้ Refine +${group.refine} ขึ้นไป${group.grade ? ` และ ${gradeMin}` : ""}`;
  $("notice").hidden = !notice;
  $("notice").textContent = notice;
  $("notice").dataset.result = eligible && notice ? state.lastResult : "";
  $("execute").textContent = execute;
  $("execute").disabled = !action || !eligible;
  const rates = action?.outcomes;
  const details = $("rates");
  details.hidden = !rates;
  $("rate-table").replaceChildren();
  if (rates) {
    const rows = elt("div", undefined, "rate-scroll");
    if (action.chance < 100_000) rows.append(line("ไม่สำเร็จ", formatChance(100_000 - action.chance)));
    for (const [key, chance] of rates) rows.append(line(itemLabel(key), formatChance(chance * action.chance / 100_000)));
    $("rate-table").append(rows);
  }
  renderLedger();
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
  $("new-run").disabled = state.attempts === 0;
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
  const slot = action.slot === undefined ? "" : ` · ช่อง ${action.slot}`;
  state.history.unshift({ success, result, note: `ครั้งที่ ${state.attempts} · ${modes[state.mode][0]}${slot} · ${formatZeny(action.zeny)}` });
  state.history.length = Math.min(state.history.length, 50);
  state.last = result;
  state.lastResult = success ? "success" : "failure";
  state.choice = "";
  render();
}

$("search").addEventListener("input", renderCatalog);
$("workbench").addEventListener("click", event => {
  const trigger = event.target.closest("button[data-item-info]");
  if (trigger) showItemInfo(trigger.dataset.itemInfo);
});
$("item-info").addEventListener("click", event => {
  const dialog = event.currentTarget;
  if (event.target !== dialog) return;
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
});
$("catalog-list").addEventListener("click", event => {
  const item = event.target.closest("[data-item]");
  if (item) pickItem(item.dataset.item);
});
$("recipe").addEventListener("change", event => pickGroup(Number(event.target.value)));
for (const field of ["refine", "grade"]) {
  $(field).addEventListener("change", event => {
    state[field] = Number(event.target.value);
    state.choice = "";
    state.last = "";
    render();
  });
}
$("modes").addEventListener("click", event => {
  const tab = event.target.closest("[data-mode]");
  if (!tab || state.mode === tab.dataset.mode) return;
  state.mode = tab.dataset.mode;
  state.choice = "";
  state.last = "";
  render();
  $("modes").querySelector('[aria-pressed="true"]').focus();
});
$("choices").addEventListener("change", event => {
  state.choice = event.target.value;
  state.last = "";
  render();
  $("mode-choice")?.focus();
});
$("execute").addEventListener("click", execute);
$("new-run").addEventListener("click", () => {
  clearRun();
  render();
});

const themeToggle = $("theme-toggle");
const themeKey = "kro-enchant-theme";
const root = document.documentElement;

function setTheme(dark) {
  root.dataset.theme = dark ? "dark" : "light";
  themeToggle.setAttribute("aria-pressed", String(dark));
}

try {
  setTheme(localStorage.getItem(themeKey) === "dark");
} catch {
  setTheme(false);
}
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
pickItem(index.has("Gray_W_Suits") ? "Gray_W_Suits" : sortedItems[0][0]);
renderCatalog();
$("workbench").hidden = false;
