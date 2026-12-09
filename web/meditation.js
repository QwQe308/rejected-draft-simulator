import { formatZeroBuffNote } from "./board-tools.js";
import { gameStatName, labelForCode, sketchName, t } from "./i18n.js";

const percent = value => (value * 100).toFixed(1) + "%";

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function statLabel(stat) {
  return gameStatName(stat, stat.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase());
}

function statsLabel(item, profile) {
  const names = item.stats.map(statLabel).join(", ");
  if (profile) return t("MED_PRIORITY_STATS", { names });
  if (item.drawCount === item.stats.length) return t("MED_BUFFS", { names });
  return t("MED_ROLLED_STATS", { count: item.drawCount, total: item.stats.length, names });
}

function formatRolls(bestRolls = []) {
  return bestRolls.map(roll => `${roll.stats.map(statLabel).join(" + ")} (${percent(roll.winRate)})`).join(", ");
}

function formatBuffs(buffs = []) {
  return buffs.map(buff => `${statLabel(buff.stat)} +${Number(((buff.multiplier - 1) * 100).toFixed(2))}%`).join(", ");
}

function showCandidates(output, candidates, profile) {
  const first = candidates[0];
  output.append(element("p", statsLabel(first, profile)));
  if (!profile && first.bestRolls?.length) {
    output.append(element("p", t("MED_BEST_ROLLS", { rolls: formatRolls(first.bestRolls) })));
  }
  if (!profile && first.zeroStats?.length) {
    output.append(element("p", t("MED_ZERO_STATS", { stats: first.zeroStats.map(statLabel).join(", ") })));
  }
  if (candidates.length < 2) return;
  const details = document.createElement("details");
  const list = document.createElement("ol");
  for (const item of candidates) {
    const name = sketchName(item);
    const row = element("li", profile ? name : t("NAMED_WIN_CHANCE", { name, chance: percent(item.winRate) }));
    let detail = statsLabel(item, profile);
    if (!profile && item.bestRolls?.length) detail += " · " + t("MED_BEST_SHORT", { rolls: formatRolls(item.bestRolls) });
    row.append(element("small", detail));
    list.append(row);
  }
  details.append(element("summary", t("MED_COMPARE_SKETCHES", { count: candidates.length })), list);
  output.append(details);
}

export function initMeditation({ api, requestSettings }) {
  const panel = document.querySelector("#meditationPanel");
  const button = document.querySelector("#compareMeditations");
  const status = document.querySelector("#meditationStatus");
  const output = document.querySelector("#meditationResult");
  let target;
  let controller;

  function setTarget(next) {
    controller?.abort();
    controller = null;
    target = next;
    panel.hidden = !next;
    button.disabled = !next;
    output.replaceChildren();
    status.textContent = next ? t("MED_FIND_BEFORE_FIGHT", { name: sketchName(next) }) : "";
  }

  button.addEventListener("click", async () => {
    if (!target || button.disabled) return;
    controller = new AbortController();
    const { signal } = controller;
    button.disabled = true;
    output.replaceChildren();
    status.textContent = t("MED_COMPARING", { name: sketchName(target) });
    try {
      const { plan } = await api("/api/meditation", {
        method: "POST", signal, body: JSON.stringify({ ...requestSettings(), targetId: target.id }),
      });
      if (signal.aborted) return;
      const first = plan.candidates?.[0];
      const names = { name: sketchName(first), target: sketchName(target) };
      if (plan.status === "profile") {
        status.textContent = first ? t("MED_FOR_TARGET", names) : t("MED_NO_TARGET_PRIORITY");
        if (first) {
          output.append(element("p", t("MED_LEGACY_PRIORITIES")));
          showCandidates(output, plan.candidates, true);
        }
      } else if (first) {
        status.textContent = t(first.clearGain ? "MED_FOR_TARGET"
          : first.winRate > plan.baselineWinRate ? "MED_SAMPLE_LEAD" : "MED_KEEP_FOR_TARGET", names);
        output.append(element("p", t("MED_COMPARISON_SETUP", {
          name: names.name, baseline: percent(plan.baselineWinRate), chance: percent(first.winRate),
        })));
        if (plan.activeBuffs?.length) {
          const source = plan.activeSketch ? t("MED_BUFF_SOURCE", { name: sketchName(plan.activeSketch) }) : "";
          output.append(element("p", t("MED_ACTIVE_BUFFS", { buffs: formatBuffs(plan.activeBuffs), source })
            + formatZeroBuffNote(plan.activeZeroStats)));
        }
        showCandidates(output, plan.candidates, false);
        const limitNote = plan.horizonExtended
          ? " " + t("MED_LIMIT_NOTE", { minutes: Number((plan.maxSeconds / 60).toFixed(1)) })
          : "";
        output.append(element("small", t("MED_SAMPLE_GOLD", {
          count: plan.trials.toLocaleString("en-US"), bonus: Number(((plan.multiplier - 1) * 100).toFixed(2)),
        }) + limitNote));
        if (plan.cooldownSeconds > 0) output.append(element("p", t("MED_COOLDOWN_SECONDS", { count: plan.cooldownSeconds })));
      } else {
        status.textContent = labelForCode("MED_REASON_", plan.reason, t("MED_NO_ELIGIBLE"));
      }
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message;
    } finally {
      if (!signal.aborted) button.disabled = false;
    }
  });
  return { setTarget };
}
