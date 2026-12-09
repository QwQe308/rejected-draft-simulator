import en from "./locales/en.js";
import zhCN from "./locales/zh-CN.js";

const languages = new Map([
  ["en", { label: "English", messages: en }],
  ["zh-CN", { label: "简体中文", messages: zhCN }],
]);
const storageKey = "rejected-draft-simulator.language";
const defaultLanguage = "en";
const englishKeys = new Map(Object.entries(en)
  .filter(([key]) => !/^(?:SKETCH_.+_NAME|STAT_.+_(?:FULL|LABEL)|CURRENCY_.+_LABEL|RARITY_(?:SCRAP|ROUGH|FRAMED|OPUS|MASTERPIECE))$/.test(key))
  .map(([key, value]) => [value, key]));

function initialLanguage() {
  if (typeof window === "undefined") return defaultLanguage;
  const requested = new URL(window.location.href).searchParams.get("lang");
  if (languages.has(requested)) return requested;
  try {
    const saved = window.localStorage.getItem(storageKey);
    if (languages.has(saved)) return saved;
  } catch {
    // The URL can still select a language when storage is unavailable.
  }
  return defaultLanguage;
}

export const language = initialLanguage();

export function t(key, values = {}) {
  const template = message(key) ?? key;
  return template.replace(/\{(\w+)\}/g, (match, token) =>
    Object.hasOwn(values, token) ? String(values[token]) : match);
}

export function labelForCode(prefix, code, fallback = "") {
  const key = prefix + String(code ?? "").replaceAll("-", "_").toUpperCase();
  return message(key) ?? fallback;
}

function message(key) {
  const messages = languages.get(language).messages;
  if (Object.hasOwn(messages, key)) return messages[key];
  return Object.hasOwn(en, key) ? en[key] : undefined;
}

function gameLabel(key, fallback) {
  return language === defaultLanguage ? fallback : message(key) ?? fallback;
}

export function sketchName(sketch) {
  if (!sketch) return undefined;
  const { id, name } = sketch;
  return gameLabel(`SKETCH_${String(id).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_NAME`, name);
}

export function rarityName(rarity) {
  return gameLabel(`RARITY_${String(rarity).toUpperCase()}`, rarity);
}

export function currencyName(currency) {
  return gameLabel(`CURRENCY_${String(currency).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_LABEL`, currency);
}

const statAliases = { hp: "MAXHP", critDamage: "CRITDMG" };

export function gameStatName(stat, fallback) {
  const key = Object.hasOwn(statAliases, stat) ? statAliases[stat] : String(stat).toUpperCase();
  return gameLabel(`STAT_${key}_FULL`, fallback);
}

// Static HTML keeps its English text readable before JavaScript runs.
function translateMarkup(doc) {
  const localize = (text) => {
    const key = englishKeys.get(text.trim());
    return key ? text.replace(text.trim(), () => t(key)) : text;
  };
  const walker = doc.createTreeWalker(doc.documentElement, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement.closest("style, script, textarea, svg, code")) continue;
    if (node.parentElement.matches("option:not([value])")) node.parentElement.value = node.parentElement.value;
    node.data = localize(node.data);
  }
  const attributes = ["title", "aria-label", "placeholder", "data-tooltip", "data-file-empty"];
  for (const attribute of attributes) {
    for (const element of doc.querySelectorAll(`[${attribute}]`)) {
      element.setAttribute(attribute, localize(element.getAttribute(attribute)));
    }
  }
}

function chooseLanguage(next) {
  if (next === language) return;
  const url = new URL(window.location.href);
  try {
    window.localStorage.setItem(storageKey, next);
    url.searchParams.delete("lang");
  } catch {
    url.searchParams.set("lang", next);
  }
  if (url.href === window.location.href) window.location.reload();
  else window.location.replace(url);
}

function addLanguageMenu(doc) {
  const header = doc.querySelector(".topbar, .log-heading");
  if (!header) return;
  const menu = doc.createElement("div");
  menu.className = "language-picker";
  const trigger = doc.createElement("button");
  trigger.className = "language-trigger";
  trigger.type = "button";
  trigger.textContent = `${t("LANGUAGE")} ▾`;
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "language-options");
  const options = doc.createElement("div");
  options.className = "language-options";
  options.id = "language-options";
  options.hidden = true;
  options.setAttribute("role", "group");
  options.setAttribute("aria-label", t("LANGUAGE"));
  for (const [code, { label }] of languages) {
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.lang = code;
    button.setAttribute("aria-pressed", String(code === language));
    button.addEventListener("click", () => {
      setOpen(false);
      trigger.focus();
      chooseLanguage(code);
    });
    options.append(button);
  }
  menu.append(trigger, options);
  header.append(menu);

  let pinned = false;
  function setOpen(open) {
    options.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  }
  trigger.addEventListener("click", () => {
    pinned = !pinned;
    setOpen(pinned);
  });
  menu.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") setOpen(true);
  });
  menu.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && !pinned && !options.contains(doc.activeElement)) setOpen(false);
  });
  menu.addEventListener("focusout", (event) => {
    if (!menu.contains(event.relatedTarget)) {
      pinned = false;
      setOpen(false);
    }
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !options.hidden) {
      event.preventDefault();
      pinned = false;
      setOpen(false);
      trigger.focus();
    } else if (event.key === "ArrowDown" && event.target === trigger) {
      event.preventDefault();
      setOpen(true);
      options.querySelector("button").focus();
    }
  });
  doc.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target)) {
      pinned = false;
      setOpen(false);
    }
  });
}

if (typeof document !== "undefined") {
  document.documentElement.lang = language;
  if (language !== defaultLanguage) translateMarkup(document);
  addLanguageMenu(document);
}
