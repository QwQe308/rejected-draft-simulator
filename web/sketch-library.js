import { formatAmount, statLabel } from "./stat-format.js";
import { currencyName, language, rarityName, sketchName, t } from "./i18n.js";

const $ = id => document.getElementById(id);
const glossary = {
  vulnerability: t("GLOSSARY_VULNERABILITY"),
  remedy: t("GLOSSARY_REMEDY"),
  opacity: t("GLOSSARY_OPACITY"),
  thorns: t("GLOSSARY_THORNS"),
  leap: t("GLOSSARY_LEAP"),
  counter: t("GLOSSARY_COUNTER"),
  varnish: t("GLOSSARY_VARNISH"),
  armor: t("GLOSSARY_ARMOR"),
  rewardDecay: t("GLOSSARY_REWARD_DECAY")
};
function element(tag, value) { const el = document.createElement(tag); el.textContent = value; return el; }
for (const [name, description] of Object.entries(glossary)) $("glossary").append(element("dt", language === "en" ? name : statLabel(name)), element("dd", description));
const normalize = text => String(text).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[_-]/g, " ");
let catalog;
let generation = 0;
let requestedId;
function historicalNames(item) { return catalog.previousNames?.[item.id] ?? []; }
function selectMatches(preferred = $("sketch").value, keepRequested = false) {
  const query = normalize($("search").value.trim());
  const matches = catalog.sketches.filter(s => {
    const stats = [...Object.keys(s.stats), ...(s.vulnerability ?? []), ...(s.immunities ?? []), ...s.rewards.map(r => r.statName)];
    const currencies = s.currencyRewards.map(r => r.name);
    return normalize([s.name, sketchName(s), s.id, s.rarity, rarityName(s.rarity), ...s.tags, ...s.aliases, ...historicalNames(s),
      ...stats, ...stats.map(statLabel), ...currencies, ...currencies.map(currencyName)].join(" ")).includes(query);
  });
  $("sketch").replaceChildren(...matches.map(s => new Option(sketchName(s) + " · " + rarityName(s.rarity), s.id)));
  if (matches.some(s => s.id === preferred)) $("sketch").value = preferred;
  const version = catalog.metadata?.gameVersion ?? t("UNKNOWN_PATCH");
  const build = catalog.metadata?.buildId;
  $("libraryStatus").textContent = [
    t(matches.length === 1 ? "SKETCH_COUNT_ONE" : "SKETCH_COUNT_MANY", { count: matches.length, version }),
    build && t("BUILD_NUMBER", { build }),
  ].filter(Boolean).join(" · ");
  if (keepRequested && preferred && !matches.some(s => s.id === preferred)) {
    $("sketch").selectedIndex = -1;
    $("libraryStatus").textContent = t("LINKED_SKETCH_UNAVAILABLE");
  }
  if (catalog.warnings?.length) $("libraryStatus").textContent += " " + catalog.warnings.join(" ");
  render();
}
function render() {
  const item = catalog.sketches.find(s => s.id === $("sketch").value);
  $("sketchName").textContent = sketchName(item) ?? t("NO_MATCHING_SKETCH");
  const facts = $("sketchFacts");
  facts.replaceChildren();
  if (!item) {
    $("patchDiff").hidden = true;
    return;
  }
  const url = new URL(location.href);
  url.searchParams.set("sketch", item.id); url.searchParams.set("edition", $("edition").value); url.searchParams.set("revision", $("revision").value);
  history.replaceState(null, "", url);
  function group(title, values) {
    facts.append(element("h3", title));
    const list = element("dl", ""); list.className = "log-stats";
    for (const [name, value] of values) list.append(element("dt", name), element("dd", value));
    facts.append(list);
  }
  group(t("CATALOG"), [["ID", item.id], [t("RARITY"), rarityName(item.rarity)], [t("ALIASES_AND_NAMES"), [...new Set([...item.aliases, ...historicalNames(item)])].join(", ") || t("NONE_RECORDED")],
    [t("VULNERABILITY"), vulnerabilityLabel(item.vulnerability) || t("NONE_LISTED")], [t("IMMUNITIES"), item.immunities?.map(statLabel).join(", ") || t("NONE_LISTED")]]);
  group(t("VICTORY_REWARDS"), [...item.rewards.map(r => [statLabel(r.statName), formatAmount(r.amount)]), ...item.currencyRewards.map(r => [currencyName(r.name), formatAmount(r.amount)])]);
  if (!item.rewards.length && !item.currencyRewards.length) facts.append(element("p", t("NO_CATALOG_REWARD")));
  group(t("ENEMY_STATS_EFFECTS"), Object.entries(item.stats).map(([key, value]) => [statLabel(key), formatAmount(value)]));
  if (item.advice) facts.append(element("h3",t("APPROACH")), element("p", item.advice + " Tags: " + item.tags.map(tag => String(tag).replaceAll("_", " ")).join(", ")));
  if (item.countermeasures?.length) group(t("CATALOG_COUNTERMEASURES"),
    item.countermeasures.map(rule => [rule.counter, statLabel(rule.stat) + " " + formatAmount(rule.value) + " · " + rule.advice]));
  const relevant = catalog.changes.filter(x => x.field === "sketches." + item.id || x.field.startsWith("sketches." + item.id + "."));
  $("patchDiff").hidden = $("revision").value === "current";
  $("changes").replaceChildren(...(relevant.length ? relevant.map(x => element("p", x.field + ": " + JSON.stringify(x.before) + " → " + JSON.stringify(x.after))) : [element("p", t("NO_SKETCH_CHANGES"))]));
}
// Vulnerability is stored as [source, multiplier]; name the source and keep the multiplier readable.
function vulnerabilityLabel(vulnerability) {
  if (!vulnerability?.length) return "";
  return vulnerability.map((part, index) => index === 0 ? statLabel(part) : formatAmount(part)).join(" × ");
}
async function load(preferred) {
  requestedId = preferred;
  catalog = null;
  const run = ++generation;
  $("sketch").replaceChildren(); $("sketchName").textContent = t("LOADING_SKETCH");
  $("sketchFacts").replaceChildren(); $("patchDiff").hidden = true;
  $("libraryStatus").textContent = t("LOADING_CATALOG"); $("reload").hidden = true; $("sketch").disabled = true;
  try {
    const revision = $("revision").value;
    const response = await fetch("/api/sketch-library?" + new URLSearchParams({ edition: $("edition").value, revision }));
    const data = await response.json(); if (!response.ok) throw new Error(data.error);
    if (run !== generation) return;
    catalog = data;
    const revisions = [new Option(t("CURRENT"), "current"), ...data.revisions.map(r => new Option(r.gameVersion + " · " + (r.buildId || r.id.slice(0,8)), r.id))];
    // A linked archive that the list does not include still loaded, so keep it selectable.
    if (!revisions.some(option => option.value === revision)) revisions.push(new Option(t("ARCHIVED_REVISION", { revision: revision.slice(0, 8) }), revision));
    $("revision").replaceChildren(...revisions);
    $("revision").value = revision; $("sketch").disabled = false;
    selectMatches(preferred, true);
  } catch (error) {
    if (run !== generation) return;
    catalog = null; $("sketch").replaceChildren(); $("sketchName").textContent = t("CATALOG_UNAVAILABLE"); $("sketchFacts").replaceChildren();
    $("patchDiff").hidden = true; $("libraryStatus").textContent = error.message; $("reload").hidden = false;
  }
}
$("edition").onchange = () => { $("revision").value = "current"; void load(); };
$("revision").onchange = () => load($("sketch").value);
$("search").oninput = () => { if (catalog) selectMatches(); };
$("sketch").onchange = render;
$("reload").onclick = () => load(requestedId);
const params = new URLSearchParams(location.search);
if (params.get("edition") === "web") $("edition").value = "web";
const revision = params.get("revision");
if (revision && /^[a-f0-9]{64}$/.test(revision)) $("revision").add(new Option(t("ARCHIVED"), revision, true, true));
await load(params.get("sketch"));
