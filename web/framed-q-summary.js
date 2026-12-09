import { currencyName, labelForCode, language, sketchName, t } from "./i18n.js";

export function duration(seconds) {
  if (seconds > 0 && seconds < 0.1) return t("UNIT_SECONDS", { amount: Number(seconds.toPrecision(2)) });
  if (seconds < 60) return t("UNIT_SECONDS", { amount: Number(seconds.toFixed(1)) });
  if (seconds < 3600) return t("UNIT_MINUTES", { amount: Number((seconds / 60).toFixed(1)) });
  return t("UNIT_HOURS", { amount: Number((seconds / 3600).toFixed(2)) });
}

// Name the Concept milestones a forecast relies on the player to buy and the
// first one it leaves out, so a short window does not hide a large jump.
const MILESTONE_NOTE_SECONDS = 30 * 24 * 3600;

export function describeMilestoneOutlook({ manualMilestones = [], nextMilestone = null } = {}) {
  const notes = [];
  if (manualMilestones?.length) {
    const levels = manualMilestones.map(({ currency, level, seconds }) => t(seconds > 0 ? "MILESTONE_AT" : "MILESTONE_NOW", {
      currency: currencyName(currency), level, time: seconds > 0 ? duration(seconds) : "",
    })).join(", ");
    notes.push(t(manualMilestones.length === 1 ? "MILESTONE_MANUAL_ONE" : "MILESTONE_MANUAL_MANY", { levels }));
  }
  if (nextMilestone && nextMilestone.seconds <= MILESTONE_NOTE_SECONDS) {
    notes.push(t(nextMilestone.automatic ? "MILESTONE_NEXT_AUTO" : "MILESTONE_NEXT_MANUAL", {
      currency: currencyName(nextMilestone.currency), level: nextMilestone.level, time: duration(nextMilestone.seconds),
    }));
  }
  return notes.join(" ");
}

// Charges average across sampled paths, so a count can be fractional.
export function describeTimeSkips({ timeSkipsUsed = 0, timeSkipSeconds = 0 } = {}) {
  if (!(timeSkipsUsed > 0)) return "";
  const count = Number(timeSkipsUsed.toFixed(1));
  const key = count === 1 ? "TIME_SKIP_ONE" : Number.isInteger(count) ? "TIME_SKIP_MANY" : "TIME_SKIP_AVERAGE";
  return t(key, { count, time: duration(timeSkipSeconds) });
}

export function describeForecastNotes(projection = {}) {
  return [describeTimeSkips(projection), describeMilestoneOutlook(projection)].filter(Boolean).join(" ");
}

// Reported Q outside the finite Number range travels through JSON as scientific notation.
export function formatReportedNumber(value, formatFinite) {
  if (value == null) return "unknown";
  const number = Number(value);
  if ((!Number.isFinite(number) || number === 0) && typeof value === "string" && /^[1-9](?:\.\d+)?e[+-]?\d+$/i.test(value)) return value;
  return Number.isFinite(number) ? formatFinite(number) : "unknown";
}

function amount(value, digits = 4) {
  const [mantissa, exponent = 0] = String(value).toLowerCase().split("e");
  const n = Number(value);
  if (Number(mantissa) === 0) return "0";
  if (n >= 0.01 && n < 100000) return Number(n.toPrecision(digits)).toString();
  if (Number.isFinite(n) && n > 0) return n.toExponential(digits - 1);
  return `${Number(mantissa).toPrecision(digits)}e${exponent}`;
}

export function boardQReason(reason) {
  return labelForCode("Q_REASON_", reason, language === "en"
    ? String(reason ?? "Estimate unavailable").replaceAll("_", " ")
    : t("Q_UNAVAILABLE"));
}

export function describeBoardQ(plan) {
  if (plan.status !== "ok") return { type: "q_forecast_unavailable", title: t("Q_FORECAST_UNAVAILABLE"),
    detail: boardQReason(plan.reason ?? plan.status) };
  if (plan.goalDecisionAvailable === false) return {
    type: "q_forecast_unavailable", title: t("Q_GOAL_SEARCH_INCOMPLETE"),
    detail: t("Q_ESTIMATES_INCOMPLETE"),
  };
  const best = bestBoardQRow(plan);
  const digits = boardQDigits(plan);
  const detail = t(best?.sampledPaths ? "Q_MEAN_PENDING_AT_REDRAW" : "Q_PENDING_AT_REDRAW", {
    amount: amount(best ? best.pendingQ : plan.baseline, digits), time: duration(plan.horizonSeconds),
  });
  const farm = best ? t(best.switchAfter ? "Q_ROUTE_BEFORE_SYNTHESIS" : "Q_FARM_BEFORE_SYNTHESIS", { wins: boardWins(best) }) : "";
  const switchNote = best?.switchAfter ? describeBoardQSwitch(best) + (language === "en" ? "." : "。") : "";
  const goalChance = best?.goalChance ?? plan.baselineGoalChance;
  const comparison = plan.goalAmount != null
    ? t("Q_GOAL_CHANCE", { chance: Number((100 * goalChance).toFixed(1)), amount: plan.goalAmount })
    : best ? t("Q_BASELINE_YIELD", { amount: amount(plan.baseline, digits) }) : t("Q_NO_FARM_GAIN");
  const sample = plan.combatSample;
  return {
    type: best ? "farm_for_q" : "synthesis_only",
    title: best ? t("ACTION_FARM", { name: boardQRouteName(best) }) : t("Q_SYNTHESIZE_UNTIL_REDRAW"),
    detail: [
      detail, comparison, switchNote, farm, sample && describeCombatSample(sample),
      sample && t(best ? "Q_RARE_WIN_ADVANTAGE" : "Q_RARE_WIN_ORDER"),
      !plan.complete && t("Q_ROUTES_INCOMPLETE"), describeForecastNotes(best ?? plan.baselineNotes),
    ].filter(Boolean).join(" "),
  };
}

function describeCombatSample(sample) {
  const { wins, trials, interval } = sample;
  const percent = rate => `${Number((rate * 100).toPrecision(2))}%`;
  const range = interval ? " · " + t("Q_SAMPLE_RANGE", { low: percent(interval.lower), high: percent(interval.upper) }) : "";
  return t("Q_SAMPLE_DETAIL", {
    name: sketchName(sample), wins, trials, winLabel: t(wins === 1 ? "Q_SAMPLE_WIN" : "Q_SAMPLE_WINS"), range,
  });
}

export function boardQRouteName(row) {
  if (language === "en") return row.name;
  return row.steps?.length ? row.steps.map(sketchName).join(" → ") : sketchName(row);
}

export function describeBoardQSwitch(row) {
  return t(row.switchAfter === "first_win" ? "Q_SWITCH_FIRST_WIN" : "Q_SWITCH_VICTORY_LIMIT", { name: sketchName(row.steps[0]) });
}

export function boardWins(row) {
  const singular = row.wins === 1;
  return t(row.sampledPaths ? "Q_WIN_COUNT_MEAN" : singular ? "Q_WIN_COUNT_ONE" : "Q_WIN_COUNT_MANY", {
    count: amount(row.wins), winLabel: t(singular ? "Q_SAMPLE_WIN" : "Q_SAMPLE_WINS"),
  });
}

function bestBoardQRow(plan) {
  return plan.rows.find(row => row.id === plan.bestId) ?? plan.routes?.find(row => row.id === plan.bestId);
}

export function boardQDigits(plan) {
  const best = bestBoardQRow(plan);
  let digits = 4;
  while (best && digits < 13 && amount(best.pendingQ, digits) === amount(plan.baseline, digits)) digits++;
  return digits;
}

export function formatPendingQ(value, digits) {
  return value == null ? t("Q_UNAVAILABLE") : amount(value, digits);
}

function forecast(result, horizon, sampledPaths, combatSample) {
  if (result.status === "unsupported") return t("FRAMED_Q_PROJECTION_UNAVAILABLE");
  let eta = t(combatSample ? "FRAMED_Q_NO_SOFTCAP_SAMPLE" : "FRAMED_Q_SOFTCAP_OUTSIDE");
  if (result.secondsToSoftcap != null) {
    const time = duration(result.secondsToSoftcap);
    eta = result.softcapProbability != null
      ? t("FRAMED_Q_SOFTCAP_PROBABILITY", { chance: amount(100 * result.softcapProbability, 3), time })
      : t(sampledPaths ? "FRAMED_Q_SOFTCAP_MEAN_TIME" : "FRAMED_Q_SOFTCAP_TIME", { time });
  }
  return eta + " · " + t(sampledPaths ? "FRAMED_Q_MEAN_AMOUNT" : "FRAMED_Q_AMOUNT", {
    amount: amount(result.projectedPendingQuintessence), time: duration(horizon),
  });
}

export function describeFramedQ(plan) {
  if (plan.status !== "ok") {
    const messages = { steam_only: "FRAMED_Q_STEAM_ONLY", invalid_window: "FRAMED_Q_INVALID_WINDOW",
      missing_synthesis_state: "Q_REASON_MISSING_SYNTHESIS_STATE", reward_range: "Q_REASON_REWARD_RANGE" };
    const key = messages[plan.reason] ?? messages[plan.status];
    return { verdict: key ? t(key) + (key === "Q_REASON_REWARD_RANGE" ? language === "en" ? "." : "。" : "")
      : t("FRAMED_Q_UNAVAILABLE", { reason: boardQReason(plan.reason ?? "unknown") }), rows: [], details: [] };
  }
  const { direct, framed, route, preparationSeconds, horizonSeconds } = plan;
  let verdict = labelForCode("FRAMED_Q_DECISION_", plan.decision, t("FRAMED_Q_PROJECTION_UNAVAILABLE"));
  if (framed.softcapProbability != null && ["farm_framed", "start_now"].includes(plan.decision)) {
    verdict = t(plan.decision === "farm_framed" ? "FRAMED_Q_FARM_PROBABILITY" : "FRAMED_Q_DIRECT_PROBABILITY");
  }
  const complete = route.filter(step => step.victories === step.goal).length;
  if (plan.combatSample) {
    if (plan.decision === "outside_window") verdict = t("FRAMED_Q_NO_NEXT_SOFTCAP");
    verdict += " " + t("FRAMED_Q_RARE_WIN_NOTE");
  }
  const allPaths = plan.sampledPaths ? t("FRAMED_Q_ALL_PATHS") : "";
  const retryTime = t(plan.sampledPaths ? "FRAMED_Q_MEAN_RETRY_TIME" : "FRAMED_Q_RETRY_TIME", { time: duration(preparationSeconds) });
  const details = [
    t("FRAMED_Q_MAXED", { count: complete, total: route.length }) + allPaths + (language === "en" ? ". " : "。") + retryTime,
    ...route.map(step => {
      const reason = step.reason === "no_sampled_win" ? (language === "en" ? "no sampled win" : t("Q_REASON_NO_SAMPLED_WIN"))
        : step.reason === "removed" ? t("FRAMED_Q_REMOVED") : "";
      const credits = t(plan.sampledPaths ? "FRAMED_Q_MEAN_CREDITS" : "FRAMED_Q_CREDITS", { count: amount(step.victories), goal: step.goal });
      return [sketchName(step), credits, reason].filter(Boolean).join(" · ");
    }),
  ];
  const currency = Object.entries(plan.resources).filter(([, gain]) => gain > 0);
  if (plan.combatSample) details.push(describeCombatSample(plan.combatSample));
  if (currency.length) details.push(`${t("FRAMED_Q_EARNINGS")} · ${currency.map(([name, gain]) => `${amount(gain)} ${currencyName(name)}`).join(", ")}`);
  details.push(t("FRAMED_Q_COMMON_ASSUMPTIONS"));
  if (framed.reachedDuringPreparation) details.push(t("FRAMED_Q_REACHED_DURING_PREP"));
  if (framed.reason === "quintessence_time_cap") details.push(t("FRAMED_Q_CAPPED_HOUR"));
  const directMilestones = describeForecastNotes(direct);
  const framedMilestones = describeForecastNotes(framed);
  if (directMilestones && directMilestones === framedMilestones) details.push(directMilestones);
  else {
    if (directMilestones) details.push(`${t("FRAMED_Q_START_NOW")} · ${directMilestones}`);
    if (framedMilestones) details.push(`${t("FRAMED_Q_FARM_FIRST")} · ${framedMilestones}`);
  }
  const rows = [
    { title: t("FRAMED_Q_START_NOW"), detail: forecast(direct, horizonSeconds) },
    { title: t("FRAMED_Q_FARM_FIRST"), detail: forecast(framed, horizonSeconds, plan.sampledPaths, plan.combatSample) },
  ];
  if (plan.allFramedNow?.status && plan.allFramedNow.status !== "unsupported") {
    rows.push({ title: t("FRAMED_Q_ALL_NOW"), detail: `${forecast(plan.allFramedNow, horizonSeconds)} · ${t("FRAMED_Q_INSTANT_CLEAR")}` });
  }
  return { verdict, target: t("FRAMED_Q_TARGET_TIER", { tier: direct.nextTier, amount: amount(direct.threshold) }),
    coverage: route.length ? t("FRAMED_Q_COVERAGE", { count: complete, total: route.length, sample: allPaths, time: duration(horizonSeconds) }) : "", rows, details };
}
