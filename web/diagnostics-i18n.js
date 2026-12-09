import { gameStatName, labelForCode, language, t } from "./i18n.js";

const warningKeys = {
  special_immunities: "IMMUNITY",
  vulnerability_model: "VULNERABILITY",
  sphere_native_series: "SPHERE",
  status_scaling_model: "STATUS_SCALING",
  enemy_buff_scaling_model: "BUFF_SCALING",
  opacity_remedy_model: "OPACITY",
  unknown_game_version: "UNKNOWN_VERSION",
};

function namedDiagnostic(key, values) {
  return { title: t(`DIAG_${key}_TITLE`, values), detail: t(`DIAG_${key}_DETAIL`, values) };
}

export function diagnosticBuild(build) {
  if (!build) return "";
  if (language === "en" || build.status === "mismatch") return build.label;
  return labelForCode("DIAG_BUILD_", build.status)
    ? t(`DIAG_BUILD_${build.status.toUpperCase()}`, build) : build.label;
}

export function diagnosticReason(item, number, percent) {
  if (language === "en") return { title: item.title ?? item.code, detail: item.detail ?? item.code };
  if (item.causeType) {
    return {
      title: t(item.causeType === "failure" ? "DIAG_FAILURE" : "DIAG_VICTORY", {
        cause: labelForCode("CAUSE_", item.code, item.code),
      }),
      detail: t("DIAG_CAUSE_SHARE", {
        explanation: labelForCode("DIAG_CAUSE_", item.code, t("DIAG_CAUSE_DEFAULT")),
        rate: percent(item.rate), count: item.count,
      }),
    };
  }
  if (item.threshold) {
    const { stat, current, target, reason } = item.threshold;
    return {
      title: t("DIAG_THRESHOLD", { stat: gameStatName(stat, stat) }),
      detail: t("DIAG_THRESHOLD_DETAIL", {
        current: number(current), target: number(target), reason: labelForCode("DIAG_THRESHOLD_", stat, reason ?? ""),
      }).trim(),
    };
  }
  if (item.code === "no_dominant_cause") return namedDiagnostic("NO_CAUSE", { rate: percent(item.winRate) });
  if (item.code === "sustain_check") return namedDiagnostic("SUSTAIN");
  return item;
}

export function diagnosticSanity(item, percent) {
  if (language === "en") {
    const includesStatus = String(item.title ?? "").toLowerCase().includes(String(item.status ?? "").toLowerCase());
    return { title: includesStatus ? item.title : `${item.status}: ${item.title}`, detail: item.detail };
  }
  const values = { cause: labelForCode("CAUSE_", item.dominant?.code, t("ECONOMY_UNKNOWN_ETA")), rate: percent(item.dominant?.rate ?? 1) };
  if (item.code === "zero_win_rate") return namedDiagnostic(item.status === "hard_wall" ? "ZERO_WALL" : "ZERO_SUSPICIOUS", values);
  if (item.code === "full_win_rate") return namedDiagnostic(item.status === "dominant" ? "FULL_RELIABLE" : "FULL_SUSPICIOUS", values);
  if (item.code === "rate_range") return namedDiagnostic("RANGE");
  return item;
}

export function diagnosticWarning(item) {
  const key = warningKeys[item.code];
  const severity = labelForCode("SEVERITY_", item.severity, item.severity);
  if (language === "en" || !key) return { title: `${severity}: ${item.title}`, detail: item.detail };
  const [stat, factor] = item.vulnerability ?? [];
  const warning = namedDiagnostic(key, {
    stats: item.immunities?.map(stat => gameStatName(stat, stat)).join("、"),
    stat: gameStatName(stat, stat), factor,
  });
  return { title: `${severity} · ${warning.title}`, detail: warning.detail };
}

export function diagnosticExtreme(item, number) {
  const stat = gameStatName(item.stat, item.stat);
  const severity = labelForCode("SEVERITY_", item.severity, item.severity);
  return {
    title: `${severity}: ${stat}`,
    detail: language === "en" ? item.interpretation : t(item.kind === "large_number" ? "DIAG_EXTREME_SCALAR" : "DIAG_EXTREME_CHANCE", {
      stat, value: number(item.value), chance: number(item.interpretedChance),
    }),
  };
}
