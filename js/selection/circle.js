// 像圈與感測器對角的判定（對應 Python mvtk/circle.py）
import { fixed, pyFormat } from "../core/py.js";

export const TOLERANCE = 0.05;
export const OK = "涵蓋", EDGE = "臨界", SHORT = "不足";
export const circleFit = (diag, circle) => (diag <= circle ? OK : diag < circle + TOLERANCE ? EDGE : SHORT);
export function circleNote(diag, circle) {
  const fit = circleFit(diag, circle), c = pyFormat(circle, "g"), d = fixed(diag, 3);
  if (fit === OK) return `像圈 ${c} mm ≥ 對角 ${d} mm`;
  if (fit === EDGE) return `像圈臨界：對角 ${d} mm 略大於標稱 ${c} mm，請試拍四角`;
  return `像圈 ${c} mm < 感測對角 ${d} mm`;
}
