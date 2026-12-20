// 案件選型：從需求找到設備（對應 Python views/wizard.py）
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { pyFormat } from "../core/py.js";
import { CODE_TASK, DEFAULT, LINE_TASK, TASKS, fromArea, need } from "../selection/engine.js";
import { AREA_DEFAULTS } from "../eval/evaluate.js";
import { CASE_INPUT } from "../learn/beginner.js";
import { addComparison, sourceNotes } from "../selection/bench.js";
import { candidates, startGuide } from "../selection/journey.js";
import { snapshot } from "../selection/projects.js";
import { pinned, stage } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { dataTable, makeForm } from "../ui/form.js";

const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);

export function render(app, params, route) {
  const draw = () => render(app, params, route);
  if (S.get("wizard_current")) { S.del("wizard_current"); S.set("wiz.source", "目前案件"); }
  if (!S.has("wiz.source") && S.get("wizard_saved")) S.set("wiz.source", S.get("wizard_saved")[0]);
  const source = S.get("wiz.source", "自行輸入");
  const out = [...pageHeader("案件選型", "從需求找到設備", "① 需求確認　→　② 方案推薦　→　③ 設備選型　→　④ 相容驗證　→　⑤ BOM 與報告"),
    h("div.radios", { role: "radiogroup", "aria-label": "需求來源" }, ["自行輸入", "金屬蓋板練習", "目前案件"].map((m) => {
      const r = h("input", { type: "radio", name: "wizsrc", checked: m === source });
      r.addEventListener("change", () => { S.set("wiz.source", m); draw(); });
      return h("label", {}, r, m);
    }))];
  let base;
  if (source === "金屬蓋板練習") base = { ...fromArea({ ...AREA_DEFAULTS, ...CASE_INPUT }), name: "金屬蓋板刮傷檢查" };
  else if (source === "目前案件") {
    base = S.get("mv_case");
    if (!base) { out.push(note("目前還沒有案件。請先選自行輸入或金屬蓋板練習。")); app.replaceChildren(...out); return; }
    out.push(h("p.muted", {}, "沿用工件與產線條件，解除設備與介面指定，重新比較各系列。"));
  } else base = { ...DEFAULT, name: "新案件", fps: 1.0 };
  const saved = S.get("wizard_saved");
  if (saved && saved[0] === source && saved[1] === S.get("mv_rev", 0)) base = saved[2];
  const key = `wiz.${source}.${S.get("mv_rev", 0)}`;
  const q = S.page(key, { ...base, position: base.position ?? 0, confirm: false });
  const F = makeForm(q, (k) => { if (["task", "code", "mark"].includes(k)) draw(); else { delete q.__; results(); } });
  const tasks = [...Object.keys(TASKS), "量高度或平面度", "不確定"];
  out.push(h("div.fcols.n2", {}, F.text("name", "案件名稱"), F.select("task", "檢測目的", tasks)));
  if (!Object.keys(TASKS).includes(q.task)) {
    out.push(note("先確認最小缺陷、允收界線與樣品。高度量測請進入 3D 評估，避免用平面解析度推估高度能力。"),
      h("p", {}, h("a", { href: "#/portfolio" }, "認識產品與檢測方式")), h("p", {}, h("a", { href: "#/eval_3d" }, "進入 3D 視覺評估")));
    app.replaceChildren(...out);
    return;
  }
  if (q.task === CODE_TASK) out.push(h("div.fcols.n2", {}, F.select("code", "碼種", ["Data Matrix", "QR Code", "Code 128", "Code 39"]), F.radio("mark", "標記方式", ["印刷", "DPM"])),
    h("p.muted", {}, "尺寸需含靜區，最小特徵請填單一模組寬度。"));
  else if (q.task === LINE_TASK) out.push(note("適合連續長料。請填橫向寬度、每幅取像長度及實際移速。套裝路線未提供連續線掃。"));
  else out.push(h("p.muted", {}, "單件外觀先以面掃評估。若背景紋理與瑕疵相近，可另做 AI 可行性評估。"), h("p", {}, h("a", { href: "#/eval_ai" }, "另看 AI 視覺評估")));
  out.push(h("h4", {}, "① 確認工件與產線"), h("p.muted", {}, "欄位已填入試算值。請換成客戶資料，無法確認的項目先向客戶索取。"),
    h("div.fcols.n3", {}, F.num("width", "工件寬度 mm", { min: 0.001, fmt: "%.4f" }), F.num("height", "工件高度或取像長度 mm", { min: 0.001, fmt: "%.4f" }), F.num("defect", "最小特徵 mm", { min: 0.0001, fmt: "%.4f" }),
      F.num("wd", "工作距離 mm", { min: 1, fmt: "%.4f" }), F.num("speed", "移動速度 mm/s", { min: 0, fmt: "%.4f" }), q.task !== LINE_TASK ? F.num("fps", "每秒需要拍幾張（fps）", { min: 0.01, fmt: "%.4f" }) : null),
    h("details", { open: true }, h("summary", {}, "取樣、照明與節拍條件"), h("div.fcols.n3", {},
      F.num("position", "定位誤差 ±mm", { min: 0, fmt: "%.4f" }), F.num("margin", "視野餘量 %", { min: 0, fmt: "%.4f" }), F.num("px", "特徵至少占幾個像素", { min: 0.1, fmt: "%.4f" }),
      F.num("depth", "高低差全距 mm", { min: 0, fmt: "%.4f" }), F.num("expo", "預計曝光 µs", { min: 0.01, fmt: "%.4f" }), F.num("proc", "每張平均處理時間 ms", { min: 0, fmt: "%.4f" }),
      F.num("tol", "全公差帶 mm，0 略過", { min: 0, fmt: "%.4f" }), F.select("surface", "表面", ["反光金屬", "鏡面", "曲面", "霧面", "透明"]), F.int("count", "同規格視點數", { min: 1, max: 64 }))));
  const res = h("div");
  out.push(res);
  function results() {
    const plain = Object.fromEntries(Object.entries(q).filter(([k]) => k !== "confirm"));
    const parts = [];
    if (q.task === LINE_TASK && !q.speed) { res.replaceChildren(note("連續線掃需要大於零的移動速度。", "warn")); return; }
    const [w, hh] = need(plain);
    parts.push(h("h4", {}, `② 比較候選方案　·　視野 ${pyFormat(w, ".2f")} × ${pyFormat(hh, ".2f")} mm`));
    if (q.task === "尺寸量測" && !q.tol) { parts.push(note("請先輸入全公差帶。", "warn")); res.replaceChildren(...parts); return; }
    const cb = h("input", { type: "checkbox", checked: q.confirm });
    cb.addEventListener("change", () => { q.confirm = cb.checked; results(); });
    parts.push(h("label.toggle", {}, cb, "已確認試算條件，列出各系列候選"));
    if (!q.confirm) { res.replaceChildren(...parts); return; }
    S.set("wizard_saved", [source, S.get("mv_rev", 0), { ...plain }]);
    const offers = candidates(plain);
    for (const [, , r] of offers) r.warn = [...r.warn, ...sourceNotes(r)];
    parts.push(dataTable(offers.map(([brand, , r]) => ({ 系列: brand, 型號: r.model, 初篩: r.bad.length ? "未通過" : r.warn.length ? "待確認" : "通過",
      "每個特徵 px": r.stats.pixels != null ? pyFormat(r.stats.pixels, ".4g") : "", 鏡頭: r.lens || "內建或待確認", 控制器: r.controller || "—", 光源: r.light, 調光器: r.driver }))));
    if (!offers.some(([, , r]) => !r.bad.length)) parts.push(note("各系列目前都未通過。請檢視原因與調整建議，確認能否調整架設或以多機分區。", "warn"));
    for (const [brand, c, r] of offers) {
      const bad = r.bad;
      const status = bad.length ? "未通過" : r.warn.length ? "需確認" : "通過初篩";
      const draft = snapshot(c, r);
      parts.push(h("div.card", {}, h("p", {}, h("b", {}, `${brand}　·　${r.model}　｜　${status}`)),
        h("p", {}, [["lens", "鏡頭"], ["controller", "控制器"], ["light", "光源"], ["driver", "調光器"]].filter(([k]) => r[k] || k === "lens").map(([k, l]) => `${l} ${r[k] || "內建或待確認"}`).join("　／　")),
        bad.length ? note(bad.join("、"), "err") : null, r.warn.length ? h("p.muted", {}, r.warn.join("、")) : null,
        h("details", {}, h("summary", {}, "設備清單與試拍項目"), dataTable(draft.bom.map((v) => ({ 品項: v["品項"], 型號: v["型號"], 數量: v["數量"] }))), h("p.muted", {}, "成本待報價。請用允收邊界樣品確認成像、漏檢與整站節拍。")),
        h("div.btnrow", {}, btn(bad.length ? "查看調整建議" : "檢視方案", () => stage(bad.length ? c : pinned(draft))),
          btn("加入比較", () => { const e = addComparison(draft); if (e) alert(e); }),
          btn("③ 選擇設備與配件", () => { stage(pinned(draft), false); startGuide(brand, Object.fromEntries(draft.bom.map((v) => [v["型號"], v["數量"]])), c, draft.bom); }, { disabled: Boolean(bad.length), primary: true }))));
    }
    res.replaceChildren(...parts);
  }
  results();
  app.replaceChildren(...out);
}
