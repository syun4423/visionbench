// 同條件設備比較與跨案件快照比較（對應 Python views/compare.py）
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { pyFormat } from "../core/py.js";
import { FAMILIES, evaluate, routeFamily } from "../selection/engine.js";
import { addComparison, checked, sourceNotes } from "../selection/bench.js";
import { checklistOnly, shortages, history, load, snapshot, total, versions as docVersions } from "../selection/projects.js";
import { pinned, request, stage, switchFamily } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { dataTable } from "../ui/form.js";
import { money } from "./projects.js";

const g = (x) => pyFormat(x, "g");
const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);
// Python 的 float 以 .4g 顯示；這些欄位在 Python 是 float
const FLOATS = new Set(["WD mm", "特徵 mm", "速度 mm/s", "曝光 µs", "需求 fps", "水平視野 mm", "特徵 px", "景深 mm", "每路 MB/s", "行頻 kHz"]);

export function render(app, params, route) {
  const draw = () => render(app, params, route);
  const tray = S.setdefault("mv_plans", []);
  const versions = Object.fromEntries(history().map(([i, at, t]) => [i, `#${i}　${t}　·　${at.replace("T", " ")}`]));
  const V = S.page("compare", { mode: null, family: null, models: null, picked: null, diff: false, view: null });
  if (S.get("mv_open_compare")) { S.del("mv_open_compare"); V.mode = "案件與暫存方案"; V.picked = null; }
  const initial = tray.length || Object.keys(versions).length || S.get("mv_project") ? "案件與暫存方案" : "同條件設備";
  const mode = V.mode || initial;
  const out = [...pageHeader("專案管理 › 多方案比較", "多方案比較", "最多並排四案。設備試算共用目前評估條件，案件比較保留各自的選型、成本與實測紀錄。"),
    h("div.seg", {}, ["案件與暫存方案", "同條件設備"].map((m) => h("button" + (m === mode ? ".on" : ""), { type: "button", onclick: () => { V.mode = m; draw(); } }, m)))];
  let cases = {};
  const multi = (label, all, chosen, set) => h("div.field", {}, h("span", {}, label + "（最多四項）"), h("div.pills", {}, all.map((k) => h("button.pill-btn" + (chosen.includes(k) ? ".on" : ""), {
    type: "button", onclick: () => { if (chosen.includes(k)) set(chosen.filter((x) => x !== k)); else if (chosen.length < 4) set([...chosen, k]); else alert("最多選四項"); },
  }, k))));
  if (mode === "同條件設備") {
    const fam = V.family || routeFamily(request());
    out.push(h("div.seg", {}, Object.keys(FAMILIES).map((f) => h("button" + (f === fam ? ".on" : ""), { type: "button", onclick: () => { V.family = f; V.models = null; draw(); } }, f))));
    const q = switchFamily({ ...request(), camera: "", lens: "", controller: "" }, fam);
    out.push(h("p.muted", {}, `${q.name}　·　${q.task}　·　${g(q.width)} × ${g(q.height)} mm　·　WD ${g(q.wd)} mm。鏡頭與 FH 控制器各自自動配對。`));
    const choices = Object.fromEntries(evaluate(q).map((r) => [r.model, r]));
    if (!Object.keys(choices).length) { out.push(note("此路線沒有符合檢測方式的設備，請切回原路線。", "warn")); app.replaceChildren(...out); return; }
    const groups = {};
    for (const [k, v] of Object.entries(choices)) if (!(v.route in groups)) groups[v.route] = k;
    const init = [...new Set([...Object.values(groups), ...Object.keys(choices)])].slice(0, Math.min(4, Math.max(2, Object.keys(groups).length)));
    const models = (V.models || init).filter((m) => m in choices);
    const sel = h("select", {}, h("option", { value: "" }, "＋ 加入相機或讀碼器…"), Object.keys(choices).filter((m) => !models.includes(m)).map((m) => h("option", {}, m)));
    sel.addEventListener("change", () => { if (sel.value && models.length < 4) { V.models = [...models, sel.value]; draw(); } else if (sel.value) alert("最多選四項"); });
    out.push(h("div.field", {}, h("span", {}, "選擇相機或讀碼器（最多四項）"), h("div.pills", {}, models.map((m) => h("button.pill-btn.on", { type: "button", onclick: () => { V.models = models.filter((x) => x !== m); draw(); } }, m + " ✕"))), sel));
    for (const m of models) cases[m] = snapshot({ ...q, camera: m }, checked(q, choices[m]));
  } else {
    const pool = {};
    tray.forEach((c, i) => { pool[`暫存 ${i + 1} · ${c.r.model}`] = c; });
    const cur = S.get("mv_project");
    if (cur) pool["目前專案 · " + cur.q.name] = cur;
    for (const [i, label] of Object.entries(versions)) pool[label] = +i;
    if (!Object.keys(pool).length) { out.push(note("可從方案評估或單項試算加入方案，也可切換至「同條件設備」直接比較。")); app.replaceChildren(...out); return; }
    const keys = Object.keys(pool);
    const defaults = tray.length ? keys.slice(0, tray.length) : Object.values(versions).slice(0, 2).length ? Object.values(versions).slice(0, 2) : keys.slice(0, 1);
    const chosen = (V.picked || defaults).filter((k) => k in pool);
    out.push(multi("選擇暫存方案、目前專案或歷史版本", keys, chosen, (x) => { V.picked = x; draw(); }));
    for (const k of chosen) cases[k] = typeof pool[k] === "number" ? load(pool[k]) : pool[k];
    if (tray.length) out.push(h("details", {}, h("summary", {}, "管理本次暫存"), h("p.muted", {}, "暫存僅保留在本次瀏覽。移除不影響專案與歷史版本。"),
      ...tray.map((item, i) => btn(`移除暫存 ${i + 1} · ${item.q.name} · ${item.r.model}`, () => { tray.splice(i, 1); S.set("mv_plans", tray); V.picked = null; draw(); }))));
  }
  const n = Object.keys(cases).length;
  if (!n) { app.replaceChildren(...out); return; }
  if (n < 2) out.push(note("再選一個方案即可並排比較。"));
  const cost = (c) => money(total(c.bom, "單位成本"));
  const summary = (c) => {
    const { q, r } = c;
    if (checklistOnly(c)) return { 案件: q.name, 限制: "清單尚未驗算", 待確認: shortages(c).join("、") || "請先核對清單與需求", "成本 TWD": cost(c) };
    const s = r.stats, warns = [...r.warn];
    if (JSON.stringify(c.versions) !== JSON.stringify(docVersions())) warns.push("型錄版本已變更");
    else if (mode !== "同條件設備") warns.push(...sourceNotes(r));
    return { 案件: q.name, 檢測: q.task, "需求 mm": `${g(q.width)} × ${g(q.height)}`, "WD mm": q.wd, "特徵 mm": q.defect, "速度 mm/s": q.speed, "曝光 µs": q.expo,
      "需求 fps": q.task !== "連續線掃" ? q.fps : null, 架構: r.route, 相機: r.model, 鏡頭: r.lens || "內建或待配", 控制器: r.controller, 光源: r.light, 調光器: r.driver,
      視點台數: q.count, "水平視野 mm": s.fov_x, "特徵 px": s.pixels, "景深 mm": s.dof, "每路 MB/s": s.mb, "行頻 kHz": s.line_rate, "成本 TWD": cost(c),
      客供配件: Object.entries(c.provided || {}).map(([m, n]) => `${m} × ${n}`).join("、") || "—", 成本來源: cost(c) !== "待補" ? "BOM 單位成本 × 數量" : "待供應商報價",
      "容許拖影 px": q.motion_px ?? 1, "每件或每幀預算 ms": s.budget_ms, "整站估算 ms／視點": s.station_ms, "等待 ms": q.wait_ms ?? 0, 實測筆數: c.tests.length,
      限制: r.bad.join(" ／ ") || "未發現衝突", 待確認: [...new Set(warns)].join(" ／ ") || "—" };
  };
  const table = Object.fromEntries(Object.entries(cases).map(([k, c]) => [k, summary(c)]));
  const display = (f, x) => (typeof x === "number" && FLOATS.has(f) ? pyFormat(x, ".4g") : x != null && x !== "" ? String(x) : "—");
  const fields = [...new Set(Object.values(table).flatMap((v) => Object.keys(v)))];
  const diff = h("input", { type: "checkbox", checked: V.diff, disabled: n < 2 });
  diff.addEventListener("change", () => { V.diff = diff.checked; draw(); });
  const rows = fields.filter((f) => !V.diff || n === 1 || new Set(Object.values(table).map((v) => JSON.stringify(v[f] ?? null))).size > 1)
    .map((f) => ({ 項目: f, ...Object.fromEntries(Object.entries(table).map(([k, v]) => [k.startsWith("#") ? k.split("　")[0] : k, display(f, v[f])])) }));
  out.push(h("label.toggle", {}, diff, "僅顯示差異"), rows.length ? dataTable(rows) : note("目前列出的比較項目相同。"),
    h("p.muted", {}, "設備與限制依選型快照顯示。成本採 BOM 合計，手動增減的品項不會改寫選型結果。"));
  const keys = Object.keys(cases);
  if (!keys.includes(V.view)) V.view = keys[0];
  const sel = h("select", {}, keys.map((k) => h("option", { selected: k === V.view }, k)));
  sel.addEventListener("change", () => { V.view = sel.value; draw(); });
  const c = cases[V.view];
  out.push(h("div.fcols.n3", {}, h("label.field", {}, h("span", {}, "檢視方案"), sel), btn("帶入方案評估", () => stage(pinned(c)), { primary: true, disabled: checklistOnly(c) }),
    mode === "同條件設備" ? btn("暫存方案", () => { const e = addComparison(c); if (e) alert(e); }) : h("span")),
    h("details", {}, h("summary", {}, "檢視限制與待確認項目"), h("p", {}, table[V.view]["限制"]), h("p", {}, table[V.view]["待確認"])));
  app.replaceChildren(...out);
}
