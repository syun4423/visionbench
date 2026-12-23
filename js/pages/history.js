// 依名稱和版本回查專案（對應 Python views/history.py），預覽不變動工作中的草稿。
import { h } from "../core/dom.js";
import { S, go } from "../core/session.js";
import { addComparison } from "../selection/bench.js";
import { checklistOnly, history, load, total } from "../selection/projects.js";
import { loadProject, pending } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { dataTable } from "../ui/form.js";
import { backupBox, money } from "./projects.js";

const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);

export function render(app, params, route) {
  const draw = () => render(app, params, route);
  const versions = history();
  const out = [...pageHeader("專案管理 › 歷史案件", "歷史案件", "每次儲存都會建立一個新版本。預覽或加入比較時會保留目前草稿。"),
    h("p.muted", {}, `共 ${versions.length} 個版本　·　存在這台電腦的瀏覽器`), backupBox(draw)];
  if (S.get("mv_project")) out.push(btn("繼續編輯目前專案", () => go("projects")));
  if (!versions.length) {
    out.push(note("尚未儲存案件。可先從目前評估建立草稿，在 BOM 或測試紀錄頁儲存新版本。"), btn("前往 BOM 與評估報告", () => go("projects"), { primary: true }));
    app.replaceChildren(...out);
    return;
  }
  const V = S.page("history", { query: "", key: null });
  const qIn = h("input", { type: "search", value: V.query, placeholder: "案件名稱、#版本" });
  const box = h("div");
  const redraw = () => {
    const query = V.query.trim().toLowerCase();
    const labels = versions.filter(([i, , t]) => `#${i} ${t}`.toLowerCase().includes(query));
    if (!labels.length) { box.replaceChildren(note("查無符合的案件。")); return; }
    if (!labels.some(([i]) => i === V.key)) V.key = labels[0][0];
    const sel = h("select", {}, labels.map(([i, at, t]) => h("option", { value: i, selected: i === V.key }, `#${i}　${t}　·　${at.replace("T", " ")}`)));
    sel.addEventListener("change", () => { V.key = +sel.value; redraw(); });
    const c = load(V.key), { q, r } = c;
    const card = h("div.card", {}, h("h3", {}, q.name), h("p.muted", {}, [q.customer, q.task, r.route, r.model, r.lens].filter(Boolean).join("　／　")),
      h("div.metrics", {}, [["BOM 項目", c.bom.length], ["實測筆數", c.tests.length+(c.validation?.length||0)], ["成本 TWD", money(total(c.bom, "單位成本"))]].map(([k, v]) => h("div.metric", {}, h("span", {}, k), h("b", {}, String(v))))));
    if (checklistOnly(c)) card.append(note("設備清單尚未驗算", "warn"));
    if (r.bad.length) card.append(note(r.bad.join(" ／ "), "warn"));
    if (c.validation?.length) card.append(dataTable(c.validation.map(v=>({"批次":v.batch,"任務":v.type,"允收條件":v.criteria,"結果":v.verdict}))));
    if (c.tests.length) card.append(dataTable(c.tests));
    const need = pending();
    const cb = h("input", { type: "checkbox" });
    const b1 = btn("開啟 BOM 與報告", () => { loadProject(load(V.key)); go("projects"); }, { primary: true, disabled: need });
    const b2 = btn("開啟測試紀錄", () => { loadProject(load(V.key)); go("records"); }, { disabled: need });
    cb.addEventListener("change", () => { b1.disabled = b2.disabled = !cb.checked; });
    card.append(...(need ? [h("label.toggle", {}, cb, "載入時置換目前未儲存的草稿")] : []),
      h("div.btnrow", {}, b1, b2, btn("加入多方案比較", () => { const e = addComparison(c); if (e) alert(e); })));
    box.replaceChildren(h("label.field", {}, h("span", {}, "選擇版本"), sel), card);
  };
  qIn.addEventListener("input", () => { V.query = qIn.value; redraw(); });
  redraw();
  out.push(h("label.field", {}, h("span", {}, "查找案件名稱或版本"), qIn), box);
  app.replaceChildren(...out);
}
