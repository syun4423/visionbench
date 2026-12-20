// 3D 視覺評估（對應 Python views/eval_3d.py）
import { h } from "../core/dom.js";
import { S as SS } from "../core/session.js";
import { fmtNum, pyFormat } from "../core/py.js";
import { MOTIONS, THREE_D_DEFAULTS, evaluate3d } from "../eval/evaluate_3d_ai.js";
import { PURPOSES_3D, SURFACES } from "../eval/specs_3d_ai.js";
import { findOut, outText } from "../ui/evalkit.js";
import { cols } from "../ui/form.js";
import { card, evalPage } from "./eval_page.js";

const d = THREE_D_DEFAULTS, g = (x) => pyFormat(x, "g");
const MODES = ["高度公差帶（套用 10:1）", "直接指定 Z 解析度"];
const DEF = { ...d, mode: MODES[0], zrq: 1000.0 };
const base = (S) => ({ purpose: S.purpose, size_x: S.size_x, size_y: S.size_y, z_range: S.z_range, xy_res: S.xy_res, motion: S.motion, speed: S.speed,
  cycle_ms: S.cycle_ms, surface: S.surface, z_tol: S.mode === MODES[0] ? S.z_tol : 0.0, z_res_req: S.mode === MODES[0] ? 0.0 : S.zrq });

export function render(app) {
  const S = SS.page("e3d", DEF);
  // 案件選型帶入的尺寸與速度（對應 Python wizard_3d）
  const w3 = SS.get("wizard_3d");
  if (w3) { SS.del("wizard_3d"); Object.assign(S, { size_x: w3.sx, size_y: w3.sy, z_range: w3.zr, speed: w3.speed, cycle_ms: w3.cycle }); }
  evalPage(app, {
    S, crumb: "案件評估 › 3D 視覺", title: "🧊 3D 視覺評估",
    desc: "比較雷射輪廓儀、結構光、主動雙目、ToF 四種技術，推算台數、點距、Z 精度與節拍。精度為經驗估算，需打樣確認。",
    tabNames: ["📝 需求輸入", "🖼️ 架設示意", "📊 詳細結果", "🧊 技術比較", "📄 匯出報告"],
    inputs: (F, S) => {
      const zBox = h("div"), motionBox = h("div");
      const drawZ = () => {
        if (S.mode === MODES[0]) {
          const cap = h("p.muted"), show = () => { cap.textContent = `→ 需求 Z 解析度 ${g(S.z_tol * 100)} µm`; };
          const f = F.num("z_tol", "高度公差帶（mm）", { min: 0.001, fmt: "%.3f", help: "例如 ±0.05 mm → 0.1 mm" });
          f.addEventListener("input", show); show();
          zBox.replaceChildren(f, cap);
        } else zBox.replaceChildren(F.num("zrq", "需求 Z 解析度（µm）", { min: 0.1 }));
      };
      const drawMotion = () => motionBox.replaceChildren(F.num("speed", "移動速度（mm/s）", { min: 0, disabled: S.motion === MOTIONS[2] }));
      const mode = F.radio("mode", "以何者指定", MODES); mode.addEventListener("change", drawZ);
      const motion = F.select("motion", "工件狀態", MOTIONS); motion.addEventListener("change", drawMotion);
      drawZ(); drawMotion();
      return h("div.stack", {},
        h("div.grid2.gap-m", {},
          card("① 檢測目的與範圍", F.select("purpose", "檢測目的", PURPOSES_3D),
            cols(F.num("size_x", "檢測寬度 X（mm）", { min: 1, help: "垂直移動方向" }), F.num("size_y", "檢測長度 Y（mm）", { min: 1, help: "沿移動方向" })),
            cols(F.num("z_range", "高度範圍（mm）", { min: 0.1, help: "工件高低差＋擺放誤差＋振動" }), F.num("xy_res", "需求 XY 點距（mm）", { min: 0, fmt: "%.3f", help: "最小特徵 ÷ 3 左右；0 = 不限制" }))),
          card("② 精度需求", mode, zBox, F.select("surface", "表面材質", Object.keys(SURFACES)))),
        card("③ 動態與節拍", h("div.fcols.n3", {}, motion, motionBox, F.num("cycle_ms", "節拍時間（ms／件）", { min: 1 }))));
    },
    evaluate: (S, choice) => evaluate3d({ ...base(S), tech_choice: choice }),
    candKey: "技術", candLabel: "採用技術",
    candCaption: "依「綜合判斷 → 問題項目數 → 台數」排序。精度與速度為各技術典型值的經驗估算，實際依機種而異。",
    figCaption: "依目前評估結果繪製（示意，非等比例），改輸入或改選技術會即時更新。",
    reportName: "3D 視覺案件評估",
    kpis: (res, S) => {
      const x = res.extra, n = findOut(res, "2.", "感測器台數"), z = findOut(res, "3.", "估計 Z 重複性"), xy = findOut(res, "3.", "X 點距");
      const t = findOut(res, "5.", "合計"), m = findOut(res, "5.", "工件狀態");
      return [
        ["技術", res.chosen.split("（")[0], `${n.value} 台｜視野 ${fmtNum(x.per)} mm`, n.status],
        ["Z 精度（估）", `${fmtNum(z.value)} µm`, "需求 " + outText(findOut(res, "1.", "需求 Z")), z.status],
        ["XY 點距", `${fmtNum(xy.value)} µm`, S.xy_res ? `需求 ${g(S.xy_res * 1000)} µm` : "未指定", xy.status],
        ["動態", outText(m), "", m.status],
        ["節拍", outText(t).replace(" ms", "").split(" / ")[0] + " ms", `節拍 ${g(S.cycle_ms)} ms`, t.status],
      ];
    },
  });
}
