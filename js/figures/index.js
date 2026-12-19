// 公式圖解入口：formulaFigure(id, 輸入值) → SVG 字串；畫圖出錯時回傳 null（與 Python 版相同，不影響計算）
import FORMULA_FIGS from "./formula_figs.js";
import FIGS_3D_AI from "./figs_3d_ai.js";

const ALL = { ...FORMULA_FIGS, ...FIGS_3D_AI };

export function formulaFigure(id, vals) {
  const fn = ALL[id];
  if (!fn) return null;
  try { return fn({ ...vals }); } catch { return null; }
}
export const hasFigure = (id) => id in ALL;
