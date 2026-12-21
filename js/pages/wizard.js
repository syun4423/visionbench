// 案件選型：從需求找到設備（對應 Python views/wizard.py）
import { h } from "../core/dom.js";
import { S, go } from "../core/session.js";
import { pyFormat, pyRepr, pyRound } from "../core/py.js";
import { BUS_OPTIONS, CODE_TASK, DEFAULT, LINE_TASK, TASKS, fromArea, need } from "../selection/engine.js";
import { AREA_DEFAULTS } from "../eval/evaluate.js";
import { CASE_INPUT } from "../learn/beginner.js";
import { addComparison, sourceNotes } from "../selection/bench.js";
import { candidates, startGuide } from "../selection/journey.js";
import { snapshot } from "../selection/projects.js";
import { pinned, stage } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { dataTable, download, makeForm, multiSelect, numberBox, staticTable } from "../ui/form.js";

const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);

const STRUCT = ["task", "code", "mark", "goal", "moving", "pipeline", "pending", "other_tasks"];
const UI_KEYS = ["confirm", "goal", "moving", "pending", "notes", "sub"];
/** 主目的之外的另案初篩（沿用相同工件條件，只套用主目的的採用按鈕另外處理） */
function subCase(q, t, state) {
  const V = (state[t] ||= { tol: 0, height: q.height, proc: q.proc, fps: 1, defect: q.defect });
  const redraw = () => { box.replaceWith(subCase(q, t, state)); };
  const num = (k, label, min, fmt = "%.2f") => numberBox(label, () => V[k], (v) => { V[k] = v; redraw(); }, { min, fmt });
  const kids = [h("p.muted", {}, "沿用相同工件條件，須分站確認視野、特徵與打光。下方採用按鈕只套用主目的。")];
  const sub = { ...q, task: t, other_tasks: [] };
  const box = h("details", { open: true }, h("summary", {}, "另案初篩 · " + t), kids);
  if (t === "尺寸量測" && !sub.tol) {
    kids.push(num("tol", "此目的全公差帶 mm", 0, "%.4f"));
    sub.tol = V.tol;
    if (!sub.tol) { kids.push(note("請填全公差帶。", "info")); box.replaceChildren(box.firstChild, ...kids); return box; }
  }
  if (t === LINE_TASK) {
    if (!q.speed) { kids.push(note("請確認線掃移速。", "info")); box.replaceChildren(box.firstChild, ...kids); return box; }
    kids.push(num("height", "每幀取像長度 mm", 0.001), num("proc", "每幀處理時間 ms", 0));
    Object.assign(sub, { height: V.height, proc: V.proc });
  } else if (q.task === LINE_TASK) {
    kids.push(num("fps", "另案平均需求 fps", 0.01), num("height", "另案工件高度 mm", 0.001), num("proc", "另案每張處理 ms", 0));
    Object.assign(sub, { fps: V.fps, height: V.height, proc: V.proc });
  }
  kids.push(num("defect", t === CODE_TASK ? "最小模組 mm" : "此目的最小特徵 mm", 0.0001, "%.4f"));
  sub.defect = V.defect;
  kids.push(staticTable(["系列", "型號", "判斷"], candidates(sub).map(([brand, , r]) => [brand, r.model, (r.bad.length ? r.bad : r.warn).join("、") || "初篩通過"])),
    btn("以此目的繼續選型", () => stage(sub)));
  box.replaceChildren(box.firstChild, ...kids);
  return box;
}

const dfNum = (v) => (v == null ? "" : String(pyRound(v, 4)));

export function render(app, params, route) {
  const draw = () => render(app, params, route);
  if (S.get("wizard_current")) { S.del("wizard_current"); S.set("wiz.source", "目前案件"); }
  if (!S.has("wiz.source") && S.get("wizard_saved")) S.set("wiz.source", S.get("wizard_saved")[0]);
  const source = S.get("wiz.source", "自行輸入");
  const out = [...pageHeader("案件選型", "從需求找到設備", "① 需求確認　→　② 方案推薦　→　③ 設備選型　→　④ 相容驗證　→　⑤ BOM 與報告"),
    h("div.field", {}, h("span", {}, "需求來源")), h("div.radios", { role: "radiogroup", "aria-label": "需求來源" }, ["自行輸入", "金屬蓋板練習", "目前案件"].map((m) => {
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
  let res;
  const F = makeForm(q, (k) => { if (!res || STRUCT.includes(k)) draw(); else results(); });
  const tasks = [...Object.keys(TASKS), "量高度或平面度", "不確定"];
  out.push(h("div.fcols.n2", {}, F.text("name", "案件名稱"), F.select("task", "檢測目的", tasks)));
  out.push(F.select("bus", "工業相機取像介面（僅套用於 PC 方案）", BUS_OPTIONS));
  // 不確定時，依希望的輸出結果建議檢測目的
  let task = q.task;
  if (q.task === "不確定") {
    const goals = ["外觀是否合格", "尺寸數值", "有無或裝配方向", "顏色", "印刷文字", "條碼內容", "高度或段差", "尚無明確標準"];
    const map = ["表面刮傷", "尺寸量測", "有無／組裝", "顏色辨識", "文字辨識", CODE_TASK, "量高度或平面度"];
    out.push(F.radio("goal", "先選希望設備輸出的結果", goals));
    if (q.goal && q.goal !== "尚無明確標準") {
      task = map[goals.indexOf(q.goal)];
      if (q.goal === "外觀是否合格") {
        q.moving ??= "單件到位";
        out.push(F.radio("moving", "材料如何移動？", ["單件到位", "連續捲料"]));
        if (q.moving === "連續捲料") task = LINE_TASK;
      }
      out.push(note("建議先評估「" + task + "」，向客戶確認判定方向、最小特徵和允收邊界。", "info"));
    } else out.push(note("先收集良品、不良品與允收邊界照片，記下客戶希望排除的差異，再交由 FAE 確認。", "info"));
  }
  const extra = tasks.slice(0, -1).filter((t) => t !== task);
  q.other_tasks = (q.other_tasks || []).filter((t) => extra.includes(t));
  out.push(multiSelect("其他檢測目的（可複選，各項獨立試算）", extra, q.other_tasks, (v) => { q.other_tasks = v; draw(); }));
  const allTasks = [task, ...q.other_tasks];
  if (allTasks.includes(CODE_TASK)) out.push(h("div.fcols.n2", {}, F.select("code", "碼種", ["Data Matrix", "QR Code", "Code 128", "Code 39"]), F.radio("mark", "標記方式", ["印刷", "DPM"])),
    h("p.muted", {}, "尺寸需含靜區，最小特徵請填單一模組寬度。"));
  if (task === LINE_TASK) out.push(note("適合連續長料。請填橫向寬度、每幅取像長度及實際移速。套裝路線未提供連續線掃。", "info"));
  else if (task in TASKS && task !== CODE_TASK) out.push(h("p.muted", {}, "單件外觀先以面掃評估。若背景紋理與瑕疵相近，可另做 AI 可行性評估。"), h("a.pagelink", { href: "#/eval_ai" }, "另看 AI 視覺評估"));
  const labels = {};
  const field = (key, label, min = 0) => { labels[key] = label; q[key] ??= DEFAULT[key] ?? 0; return F.num(key, label, { min, fmt: "%.4f" }); };
  out.push(h("h4", {}, "① 確認工件與產線"), h("p.muted", {}, "欄位已填入試算值。請換成客戶資料，無法確認的項目先向客戶索取。"),
    h("div.fcols.n3", {}, field("width", "工件寬度 mm", 0.001), field("height", "工件高度或取像長度 mm", 0.001), field("defect", "最小特徵 mm", 0.0001),
      field("wd", "工作距離 mm", 1), field("speed", "移動速度 mm/s"), task !== LINE_TASK ? field("fps", "每秒需要拍幾張（fps）", 0.01) : null),
    h("details", { open: true }, h("summary", {}, "取樣、照明與節拍條件"), h("div.fcols.n3", {},
      field("position", "定位誤差 ±mm"), field("margin", "視野餘量 %"), field("px", "特徵至少占幾個像素", 0.1),
      field("depth", "高低差全距 mm"), field("expo", "預計曝光 µs", 0.01), field("proc", task === LINE_TASK ? "每幀處理時間 ms" : "每張平均處理時間 ms"),
      field("tol", "全公差帶 mm，0 略過"), F.select("surface", "表面", ["反光金屬", "鏡面", "曲面", "霧面", "透明"]), F.int("count", "同規格視點數", { min: 1, max: 64 }))));
  q.parallel ??= 1; q.subpix ??= 1; q.shots ??= 1;
  const adv = [field("motion_px", "容許拖影 px", 0.01), field("wait_ms", "通訊及機構等待 ms"), F.int("parallel", "處理並行路數", { min: 1, max: 128 }),
    field("ratio", "量測能力比 n 比 1", 1), F.num("subpix", "次像素係數", { min: 0.01, max: 1, step: 0.05 })];
  labels.subpix = "次像素係數";
  if (task !== LINE_TASK) adv.push(F.int("shots", "每件張數", { min: 1 }), field("peak", "連拍峰值 fps（0 略過）"), h("div.field", {}, F.toggle("pipeline", "取像與處理重疊")));
  out.push(h("details", {}, h("summary", {}, "進階節拍與量測條件"), h("div.fcols.n3", {}, adv),
    h("p.muted", {}, "輸入平均需求 fps，另以峰值核對連拍。整站為每視點估算，含曝光、已知 PC 傳輸、處理與等待。線掃依每幀長度與移速換算週期。")));
  Object.assign(labels, { surface: "表面", count: "視點數", parallel: "並行路數" });
  if (task !== LINE_TASK) Object.assign(labels, { shots: "每件張數", pipeline: "取像重疊" });
  if (allTasks.includes(CODE_TASK)) Object.assign(labels, { code: "碼種", mark: "標記方式" });
  q.pending = (q.pending || []).filter((k) => k in labels);
  out.push(multiSelect("待確認欄位（未確認前不推薦型號）", Object.keys(labels), q.pending, (v) => { q.pending = v; draw(); }, { fmt: (k) => labels[k] }));
  // FAE 交接單（Python 的 str()：整數照印、小數帶 .0、布林 True／False）
  const pyStr = (k, v) => (typeof v === "boolean" ? (v ? "True" : "False") : typeof v === "number" ? (["count", "parallel", "shots"].includes(k) ? String(v) : pyRepr(v)) : String(v));
  const notes = h("textarea", {}, q.notes || "");
  notes.addEventListener("input", () => { q.notes = notes.value; });
  out.push(h("details", { open: q.pending.length || !(task in TASKS) || null }, h("summary", {}, "FAE 交接與試拍需求"),
    h("label.field", {}, h("span", {}, "樣品編號、允收邊界及現場限制"), notes),
    download("下載 FAE 交接單", "FAE_交接.txt", () => [q.name, "目的　" + allTasks.join("、"), "試算資料，請核對客戶規格",
      ...Object.entries(labels).map(([k, l]) => l + "　" + (q.pending.includes(k) ? "待確認" : pyStr(k, k === "task" ? task : q[k]))),
      "先試拍不同批次良品、典型不良與邊界樣本。記錄光源、位置及最慢節拍。", q.notes || ""].join("\n"))));
  if (q.pending.length) out.push(note("請確認 " + q.pending.map((k) => labels[k]).join("、") + "，補齊後移除待確認標記。", "info"));
  if (q.pending.length || task === "不確定") { app.replaceChildren(...out); return; }
  if (allTasks.includes("量高度或平面度")) {
    out.push(note("段差需高度資料。進入 3D 評估後確認高度範圍、移動方式和 Z 公差。", "info"),
      btn("帶入尺寸與速度到 3D 評估", () => { S.set("wizard_3d", { sx: Math.max(1, q.width), sy: Math.max(1, q.height), zr: Math.max(0.1, q.depth), speed: q.speed, cycle: Math.max(1, (1000 * q.shots) / q.fps) }); go("eval_3d"); }));
    if (!(task in TASKS)) { app.replaceChildren(...out); return; }
  }
  if (task === LINE_TASK && !q.speed) { out.push(note("線掃需指定移動速度。", "warn")); app.replaceChildren(...out); return; }
  res = h("div");
  out.push(res);
  function results() {
    const plain = { ...Object.fromEntries(Object.entries(q).filter(([k]) => !UI_KEYS.includes(k))), task };
    const parts = [];
    const [w, hh] = need(plain);
    parts.push(h("h4", {}, `② 比較候選方案　·　視野 ${pyFormat(w, ".2f")} × ${pyFormat(hh, ".2f")} mm`));
    if (task === "尺寸量測" && !q.tol) { parts.push(note("請先輸入全公差帶。", "warn")); res.replaceChildren(...parts); return; }
    const cb = h("input", { type: "checkbox", checked: q.confirm });
    cb.addEventListener("change", () => { q.confirm = cb.checked; results(); });
    parts.push(h("label.toggle", {}, cb, "已確認試算條件，列出各系列候選"));
    if (!q.confirm) { res.replaceChildren(...parts); return; }
    S.set("wizard_saved", [source, S.get("mv_rev", 0), { ...plain }]);
    q.sub ||= {};
    for (const t of q.other_tasks) if (t in TASKS) parts.push(subCase(plain, t, q.sub));
    const offers = candidates(plain);
    if (plain.bus !== "不限" && !offers.some(([, c]) => c.family === "工業相機")) {
      parts.push(note(`目前沒有符合「${plain.bus}」的工業相機。套裝視覺獨立評估，不套用 PC 介面限制。`, "warn"));
      if (!offers.length) { res.replaceChildren(...parts); return; }
    }
    for (const [, , r] of offers) r.warn = [...r.warn, ...sourceNotes(r)];
    parts.push(dataTable(offers.map(([brand, c, r]) => ({ 系列: brand, 型號: r.model, 初篩: r.bad.length ? "未通過" : r.warn.length ? "待確認" : "通過",
      台數: c.count, "整站估算 ms": dfNum(r.stats.station_ms), "預算 ms": dfNum(r.stats.budget_ms), 成本來源: "待 BOM 報價",
      "每個特徵 px": dfNum(r.stats.pixels), 鏡頭: r.lens || "內建或待確認", 控制器: r.controller || "—", 光源: r.light, 調光器: r.driver }))));
    if (!offers.some(([, , r]) => !r.bad.length)) parts.push(note("各系列目前都未通過。請檢視原因與調整建議，確認能否調整架設或以多機分區。", "warn"));
    for (const [brand, c, r] of offers) {
      const bad = r.bad;
      const status = bad.length ? "未通過" : r.warn.length ? "需確認" : "通過初篩";
      const draft = snapshot(c, r);
      parts.push(h("div.card", {}, h("p", {}, h("b", {}, `${brand}　·　${r.model}　｜　${status}`)),
        h("p", {}, [["lens", "鏡頭"], ["controller", "控制器"], ["light", "光源"], ["driver", "調光器"]].filter(([k]) => r[k] || k === "lens").map(([k, l]) => `${l} ${r[k] || "內建或待確認"}`).join("　／　")),
        bad.length ? note(bad.join("、"), "err") : null, r.warn.length ? h("p.muted", {}, r.warn.join("、")) : null,
        h("details", {}, h("summary", {}, "設備清單與試拍項目"), staticTable(["品項", "型號", "數量"], draft.bom.map((v) => [v["品項"], v["型號"], v["數量"]])), h("p.muted", {}, "成本待報價。請用允收邊界樣品確認成像、漏檢與整站節拍。")),
        h("div.fcols.n3", {}, btn(bad.length ? "查看調整建議" : "檢視方案", () => stage(bad.length ? c : pinned(draft))),
          btn("加入比較", () => { const e = addComparison(draft); if (e) alert(e); }),
          btn("③ 選擇設備與配件", () => { stage(pinned(draft), false); startGuide(brand, Object.fromEntries(draft.bom.map((v) => [v["型號"], v["數量"]])), c, draft.bom); }, { disabled: Boolean(bad.length), primary: true }))));
    }
    res.replaceChildren(...parts);
  }
  results();
  app.replaceChildren(...out);
}
