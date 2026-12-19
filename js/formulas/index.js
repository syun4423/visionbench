// 公式登錄：資料（標題、輸入、教學）來自 Python 匯出的 data/formulas.js，計算邏輯在本資料夾。
import META from "../data/formulas.js";
import basic from "./basic.js";
import om, { charts } from "./optics_motion.js";
import qi from "./quality_image.js";
import ta from "./threed_ai.js";

const COMPUTE = { ...basic, ...om, ...qi, ...ta };

export const FORMULAS = Object.fromEntries(META.map((f) => [f.id, { ...f, compute: COMPUTE[f.id], chart: f.chart ? charts[f.id] : null }]));

export function defaults(f) {
  const vals = {};
  for (const v of f.inputs) {
    if (v.kind === "select") {
      const hit = v.options.find(([label]) => label === v.default);
      vals[v.key] = (hit || v.options[0])[1];
    } else vals[v.key] = v.default;
  }
  return vals;
}

export const run = (f, kw = {}) => f.compute({ ...defaults(f), ...kw });

const missing = META.filter((f) => !COMPUTE[f.id]).map((f) => f.id);
if (missing.length) throw new Error("缺少計算邏輯：" + missing.join(", "));
