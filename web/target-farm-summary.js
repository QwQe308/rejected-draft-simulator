import { currencyName, gameStatName, language, sketchName, t } from "./i18n.js";

const percentage = value => (value * 100).toFixed(1);
const percent = value => `${percentage(value)}%`;
const statLabel = stat => gameStatName(stat,
  stat.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/\bhp\b/g, "HP").replace(/\bdmg\b/g, "damage"));

function approximateTime(seconds) {
  if (seconds >= 3600) return t("UNIT_HOURS", { amount: Number((seconds / 3600).toFixed(1)) });
  if (seconds >= 60) return t("UNIT_MINUTES", { amount: Math.round(seconds / 60) });
  return t("UNIT_SECONDS", { amount: Math.round(seconds) });
}

export function describeFarmOpening(name, opening) {
  const { meditation, winRate, seconds, afterFirstWinRate } = opening;
  const gold = meditation && t("FARM_OPENING_GOLD", {
    name: sketchName(meditation), stats: meditation.stats.map(statLabel).join(language === "en" ? " and " : "、"),
  });
  const first = t("FARM_OPENING_FIRST", { name, chance: percent(winRate), time: approximateTime(seconds) });
  const next = afterFirstWinRate == null ? "" : t(opening.rematchAvailability < 1 - 1e-9 ? "FARM_OPENING_CONDITIONAL" : "FARM_OPENING_REMATCH",
    { chance: percent(afterFirstWinRate) });
  return [gold, first, next].filter(Boolean).join(" ");
}

export function describeTargetFarm(recommendation) {
  const { farm } = recommendation;
  const { best, baseline } = farm;
  const targetName = sketchName({ id: farm.targetId, name: farm.targetName });
  const notes = [t("FARM_PAIRED_SAMPLE", { count: farm.trials })];
  const purchaseList = purchases => purchases.map(({ stat, currency, from, to }) => t("FARM_PURCHASE_LEVEL", {
    stat: statLabel(stat), currency: currencyName(currency), from, to,
  })).join(" · ");
  if (baseline.purchases.length) notes.push(t("FARM_BUY_NOW", { purchases: purchaseList(baseline.purchases) }));
  if (farm.shopCoverage === "cost_range") notes.push(t("FARM_SHOP_RANGE"));
  if (farm.skipped.length) notes.push(t("FARM_SKIPPED_REWARDS", {
    names: farm.skipped.map(id => sketchName({ id, name: id })).join(", "),
  }));
  let detail = recommendation.action === "no_target_farm" && farm.currentWinRate === 0
    ? t("FARM_NO_WINS", { name: targetName, count: farm.trials })
    : t("FARM_CURRENT_ODDS", { name: targetName, chance: percent(farm.currentWinRate) });
  if (baseline.purchases.length) detail += " " + t("FARM_UPGRADES_GAIN", { chance: percent(baseline.winRate) });
  if (baseline.purchases.length && !best) return { detail, notes };
  if (!best) return {
    detail: detail + " " + t("FARM_SHORT_SEARCH", { count: farm.maxBatchWins }), notes,
  };
  const rate = Number(best.pointsPerMinute.toPrecision(3));
  const wins = t(best.wins === 1 ? "Q_WIN_COUNT_ONE" : "Q_WIN_COUNT_MANY", { count: best.wins });
  const batch = best.upTo ? t("FARM_BATCH_UP_TO", { wins }) : wins;
  const name = sketchName(best);
  const chance = percent(best.afterWinRate);
  const purchases = best.purchasePlans.length ? t("FARM_PLANNED_PURCHASES") : "";
  // Match the displayed endpoints. Ranking and gain per minute retain full precision.
  const points = Number(percentage(best.afterWinRate)) - Number(percentage(baseline.winRate));
  const gain = points === 0 ? t("FARM_GAIN_UNDER_POINT") : points.toFixed(1);
  detail += " " + t("FARM_BATCH_GAIN", { batch, name, purchases, chance });
  detail += " " + t(gain === "1.0" ? "FARM_GAIN_POINT" : "FARM_GAIN_POINTS", { gain, rate });
  if ((best.afterWinRate - baseline.winRate) * farm.trials < 5) detail += " " + t("FARM_RANK_SAMPLE");
  const duration = best.seconds < 10 ? Number(best.seconds.toFixed(1)) : Math.round(best.seconds);
  notes.unshift(best.opening ? t("FARM_BATCH_AVERAGE", { time: approximateTime(best.seconds) })
    : t("FARM_HELPER_ESTIMATE", { name, chance: percent(best.winRate), time: t("UNIT_SECONDS", { amount: duration }), batch }),
    t("FARM_WITHOUT_PURCHASES", { current: percent(farm.currentWinRate), after: percent(best.directWinRate) }));
  for (const { weight, purchases } of best.purchasePlans) {
    const condition = weight < 1 - 1e-9 ? t("FARM_PURCHASE_CONDITION", { chance: percent(weight) }) : "";
    notes.push(t("FARM_BUY_AFTER", { condition, purchases: purchaseList(purchases) }));
  }
  if (best.opening) {
    const opening = best.opening;
    notes.unshift(t("FARM_FIRST_WIN_SAMPLE", { count: opening.trials }));
    if (opening.meditation?.cooldownSeconds > 0) {
      notes.unshift(t("FARM_MEDITATION_WAIT", { time: approximateTime(opening.meditation.cooldownSeconds) }));
    }
    return { detail: describeFarmOpening(name, opening) + " " + t("FARM_OPENING_BATCH_GAIN", { batch, purchases, name: targetName, chance }), notes };
  }
  return { detail, notes };
}
