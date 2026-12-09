import { labelForCode } from "./i18n.js";

export function describeDecision(code) {
  if (code == null || code === "") return "--";
  const text = String(code).replaceAll("_", " ");
  return labelForCode("DECISION_", code, text.charAt(0).toUpperCase() + text.slice(1));
}

export function describeDecisionReason(reason) {
  if (!reason) return "";
  return labelForCode("REASON_", reason, String(reason).replaceAll("_", " "));
}
