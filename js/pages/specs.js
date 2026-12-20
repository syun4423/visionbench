// 規格對照表（對應 Python views/specs.py）
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { fixed, pyFormat } from "../core/py.js";
import C from "../data/constants.js";
import META from "../data/meta.js";
import FIGS from "../data/static_figs.js";
import { AREA_SENSORS, LINE_SENSORS } from "../eval/sensors.js";
import { AI_HARDWARE, AI_MODELS, AI_TASKS, TECH_3D } from "../eval/specs_3d_ai.js";
import { figure, pageHeader } from "../ui/common.js";
import { dataTable } from "../ui/form.js";

const DOMAINS = Object.keys(META.domains), ICON = META.domain_icon;
const g = (x) => pyFormat(x, "g");
const r = (x, n) => Number(fixed(x, n));
const MOTION = { scan: "需移動掃描", static: "需靜止", single: "單張，可動態" };
const TABS = {
  "3D 視覺": ["🧊 技術比較", "📋 典型規格（評估用）"],
  "AI 視覺": ["🧠 任務型式", "⚡ 推論硬體與模型"],
  "2D 視覺": ["💡 打光方式圖鑑", "面掃感測器", "線掃感測器", "介面頻寬", "光學格式 / 鏡頭"],
};

function body(dom, tab) {
  if (dom === "3D 視覺") {
    if (tab === 0) return [figure(FIGS.tech3d), dataTable(TECH_3D.map((t) => ({ 技術: t.name, 原理: t.principle, 工件狀態: MOTION[t.motion], 金屬亮面: t.shiny, 黑色吸光: t.dark, 透明: t.clear, 典型用途: t.uses })))];
    return [dataTable(TECH_3D.map((t) => ({ 技術: t.name, "單台 X 視野 mm": `${g(t.fov_min)} ~ ${g(t.fov_max)}`,
      "Z 重複性估算": `視野 × 1/${pyFormat(Math.round(1 / t.z_factor), ",")}（≥ ${g(t.z_floor_um)} µm）`, "典型點數（X）": t.points_x,
      取像: `${g(t.acq_ms)} ms` + (t.motion === "scan" ? "／條" : "／次") }))),
      h("p.muted", {}, "Z 重複性以「視野 × 係數」粗估，用於初步比較；實際依機種、材質與量測條件差異很大。")];
  }
  if (dom === "AI 視覺") {
    if (tab === 0) return [figure(FIGS.ai_tasks), dataTable(Object.values(AI_TASKS).map((t) => ({ 任務: t.name, 輸出: t.out, 適合情境: t.fit,
      "每類建議 NG 張數": t.need_ng ? t.per_cls : "不需（OK 約 500 張）", "標註時間／目標": `約 ${t.label_s} 秒`, 瑕疵建議最小像素: `≥ ${t.min_px} px` })))];
    return [h("div.grid2", {},
      h("div", {}, h("b", {}, "推論硬體等級（評估用）"), dataTable(Object.entries(AI_HARDWARE).map(([k, v]) => ({ 等級: k, "實用算力 TOPS": v })))),
      h("div", {}, h("b", {}, "模型規模（輸入 640 時）"), dataTable(Object.entries(AI_MODELS).map(([k, v]) => ({ 規模: k, GFLOPs: v[0], "參數量 M": v[1] }))))),
      h("p.muted", {}, "硬體等級與模型規模為通用分級，用於粗估；請以實際硬體 benchmark 為準。")];
  }
  if (tab === 0) return [h("p.muted", {}, "打光決定 70% 的成敗：依瑕疵特性選擇光源型式。"), h("div.grid2.gap-m", {}, FIGS.lighting.map(([, svg]) => h("div.card", {}, figure(svg))))];
  if (tab === 1) return [dataTable(AREA_SENSORS.map((s) => ({ 感測器: s.name, 像素: `${s.h} × ${s.v}`, MP: r(s.mp, 1), "像素尺寸 µm": s.pixel, "寬 mm": r(s.width_mm, 2), "高 mm": r(s.height_mm, 2),
    "對角 mm": r(s.diag_mm, 1), 光學格式: s.fmt, 快門: s.shutter, "Nyquist lp/mm": Math.round(1000 / (2 * s.pixel)) }))), h("p.muted", {}, "光學格式依對角線推估；同一感測器在不同相機廠牌的幀率與介面不同。")];
  if (tab === 2) return [dataTable(LINE_SENSORS.map((s) => ({ 類型: s.name, 像素數: s.n, "像素尺寸 µm": s.pixel, "感測器長 mm": r(s.length_mm, 1), "典型最大行頻 kHz": s.max_khz })))];
  if (tab === 3) return [dataTable(Object.entries(C.interfaces).map(([k, v]) => ({ 介面: k, "實際可用頻寬 MB/s": v })))];
  return [h("div.grid2", {},
    h("div", {}, h("b", {}, "光學格式與典型對角線"), dataTable(C.formats.map(([a, b]) => ({ 光學格式: a, "對角線 mm": b })))),
    h("div", {}, h("b", {}, "常見鏡頭像圈"), dataTable(Object.entries(C.circles).map(([a, b]) => ({ 鏡頭: a, "像圈 mm": b }))),
      h("p", {}, h("b", {}, "常見 FA 鏡頭焦距："), C.focals.map((f) => `${f} mm`).join("、")),
      h("p", {}, h("b", {}, "常用光源波長："), (Array.isArray(C.wavelengths) ? C.wavelengths : Object.keys(C.wavelengths)).join("、"))))];
}

export function render(app) {
  const P = S.page("specs", { dom: "2D 視覺", tab: {} });
  const draw = () => render(app);
  const tab = P.tab[P.dom] || 0;
  app.replaceChildren(...pageHeader("參考 › 規格對照表", "📋 規格對照表", "評估用典型值，實際規格以各廠商型錄為準。① 選領域 → 再選分頁。"),
    h("div.label", {}, "① 領域"),
    h("div.seg", {}, DOMAINS.map((d) => h("button", { type: "button", "aria-pressed": String(d === P.dom), onclick: () => { P.dom = d; draw(); } }, `${ICON[d]} ${d}`))),
    h("div.tabs", { role: "tablist", style: "margin-top:12px" }, TABS[P.dom].map((t, i) => h("button", { type: "button", role: "tab", "aria-selected": String(i === tab), onclick: () => { P.tab = { ...P.tab, [P.dom]: i }; draw(); } }, t))),
    h("div", { style: "margin-top:10px" }, ...body(P.dom, tab)));
}
