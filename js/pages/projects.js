// 專案版本與工程紀錄（對應 Python views/projects.py）。BOM 與評估報告、測試紀錄共用。
// 網頁版：版本存在使用者自己瀏覽器的 localStorage，可匯出／匯入備份檔。
import { lab } from "./precision.js";
import { h } from "../core/dom.js";
import { S, go } from "../core/session.js";
import { TITLES } from "../core/nav.js";
import { pyFormat } from "../core/py.js";
import { DOCS, ITEMS } from "../selection/catalog.js";
import { currentProject } from "../selection/bench.js";
import { routeFamily } from "../selection/engine.js";
import { COLUMNS, TESTS, checklistOnly, shortages, equipment, csvFile, exportAll, history, importAll, load, report, row, save, total, versions as docVersions } from "../selection/projects.js";
import { evaluation, loadProject, pinned, stage } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { dataTable, download, numberBox } from "../ui/form.js";

const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);
export const money = (v) => (v == null ? "待補" : pyFormat(Number(v), ",.2f"));
const today = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

/** 備份區：匯出全部版本／匯入備份 */
export function backupBox(after) {
  const file = h("input", { type: "file", accept: "application/json,.json" });
  file.addEventListener("change", async () => {
    const f = file.files[0];
    if (!f) return;
    try { const n = importAll(await f.text()); alert(`已匯入 ${n} 個版本`); after(); } catch (e) { alert("匯入失敗：" + e.message); }
  });
  return h("div.btnrow", {}, download("匯出全部案件備份", () => `VisionBench-案件備份-${today()}.json`, exportAll, "application/json"),
    h("label.btn", {}, "匯入備份…", file), h("small.muted", {}, "案件只存在這台電腦的這個瀏覽器；換電腦或清除瀏覽資料前請先匯出備份。"));
}

export function render(app, params, route) {
  const isTests = route === "records";
  const title = TITLES[route];
  const draw = () => render(app, params, route);
  const out = [...pageHeader("專案管理 › " + title, title, isTests ? "記錄打樣條件、過殺率與漏檢率，與設備清單共用同一專案。" : "編輯設備清單、成本與報價，匯出客戶版或工程版報告。金額以新台幣計。")];
  const c = S.get("mv_project");
  const saveCase = () => S.set("mv_project", c);
  const notice = S.get("saved_notice");
  if (notice) { S.del("saved_notice"); out.push(note(notice, "ok")); }
  const versions = history();
  const hist = h("details", { open: !c || null }, h("summary", {}, `歷史案件　·　${versions.length} 個版本`));
  if (versions.length) {
    const term = h("input", { type: "search", placeholder: "查找案件名稱" });
    const pick = h("div");
    const redraw = () => {
      const t = term.value.toLowerCase();
      const filtered = versions.filter(([, , tt]) => tt.toLowerCase().includes(t));
      if (!filtered.length) { pick.replaceChildren(h("p.muted", {}, "查無案件。")); return; }
      const sel = h("select", {}, filtered.map(([i, at, tt]) => h("option", { value: i }, `#${i}　${tt}　·　${at.replace("T", " ")}`)));
      const protect = c && JSON.stringify(S.get("mv_saved")) !== JSON.stringify(c);
      const cb = h("input", { type: "checkbox" });
      const b = btn("載入此版本", () => { loadProject(load(+sel.value)); draw(); }, { disabled: protect });
      cb.addEventListener("change", () => { b.disabled = !cb.checked; });
      pick.replaceChildren(h("label.field", {}, h("span", {}, "選擇版本"), sel), protect ? h("label.toggle", {}, cb, "置換目前未儲存的草稿") : null, b);
    };
    term.addEventListener("input", redraw);
    redraw();
    hist.append(term, pick);
  } else hist.append(note("尚未儲存案件，可直接從目前評估建立草稿。"));
  hist.append(backupBox(draw));
  out.push(hist);

  if (!c) {
    const draft = currentProject();
    out.push(h("p.muted", {}, "目前評估　" + draft.q.name + "　·　" + draft.r.model),
      h("div.btnrow", {}, btn("從目前評估建立草稿", () => { S.set("mv_project", draft); S.set("mv_edit", S.get("mv_edit", 0) + 1); draw(); }, { primary: true }),
        btn("前往方案評估", () => go(evaluation(routeFamily(draft.q))))));
    app.replaceChildren(...out);
    return;
  }
  const { q, r } = c;
  const nameIn = h("input", { type: "text", value: q.name }), custIn = h("input", { type: "text", value: q.customer }), budIn = h("input", { type: "number", min: 0, step: "any", value: q.budget });
  nameIn.addEventListener("input", () => { q.name = nameIn.value; saveCase(); status(); });
  custIn.addEventListener("input", () => { q.customer = custIn.value; saveCase(); status(); });
  budIn.addEventListener("change", () => { q.budget = Math.max(0, +budIn.value || 0); saveCase(); status(); sums(); });
  out.push(h("div.fcols.n3", {}, h("label.field", {}, h("span", {}, "案件名稱"), nameIn), h("label.field", {}, h("span", {}, "客戶"), custIn), h("label.field", {}, h("span", {}, "預算 TWD"), budIn)),
    h("p.muted", {}, `選型快照　${r.route}　／　${r.model}　／　${q.task}　·　調整清單不會重新計算相容性。`));
  const reviewBox = h("div"), shortBox = h("div");
  out.push(reviewBox);
  if (c.supply) out.push(h("p.muted", {}, "採購分工　" + c.supply));
  if (r.bad.length) out.push(note("草案不符合條件　·　" + r.bad.join("　／　"), "err"));
  if (JSON.stringify(c.versions) !== JSON.stringify(docVersions())) out.push(note("原始型錄版本與目前資料庫不同，重新選型前請複核。", "warn"));

  // 儲存列
  const stateText = h("span.muted"), warnBox = h("div");
  const saveBtn = btn("儲存新版本", () => {
    const id = save(c);
    S.set("mv_saved", structuredClone(c));
    S.set("saved_notice", `已儲存版本 #${id}`);
    draw();
  }, { primary: true });
  const valid = () => Boolean(q.name.trim() && c.bom.length && c.bom.every((v) => v["型號"] && v["數量"] && v["品項"]));
  const outputs = [];
  function status() {
    stateText.textContent = JSON.stringify(S.get("mv_saved")) !== JSON.stringify(c) ? "內容有變更，請儲存" : "已儲存";
    const ok = valid();
    saveBtn.disabled = !ok;
    outputs.forEach((b) => { b.disabled = !ok; });
    warnBox.replaceChildren(ok ? "" : note("請填寫案件名稱、清單品項、型號與數量。", "warn"));
    reviewBox.replaceChildren(checklistOnly(c) ? note("尚未完成驗算，匯出只列設備，不引用舊判定。", "warn") : "");
    shortBox.replaceChildren(...shortages(c).map((x) => note(x + "。儲存與匯出將標示尚未驗算。", "warn")));
  }
  out.push(h("div.savebar", {}, stateText, btn("帶回重新評估", () => stage(pinned(c)), { disabled: !r.model }), saveBtn,
    h("a", { href: "#/" + (isTests ? "projects" : "records") }, isTests ? "編輯 BOM 與匯出報告" : `測試紀錄（${c.tests.length+(c.validation?.length||0)} 筆）`)), shortBox, warnBox);

  if (isTests) {
    const pending=S.get("precision_plan");
    if(pending) out.push(h("details",{},h("summary",{},"檢視實務速算快照"),h("p",{},pending.summary),
      btn("附加這份初評至本案",()=>{c.sampling_plan=pending.summary;saveCase();draw();})));
    if(c.sampling_plan)out.push(note("本案初評快照　"+c.sampling_plan),btn("移除本案初評快照",()=>{delete c.sampling_plan;saveCase();draw();}));
    out.push(lab("records",entry=>{
      (c.validation??=[]).push(entry);
      saveCase(); S.set("saved_notice","已加入草稿，請儲存新版本。");draw();
    }));
    for (const [i,row] of (c.validation||[]).entries())out.push(h("details",{},
      h("summary",{},[row.day,row.type,row.batch,row.verdict].join(" · ")),
      h("p",{},row.condition),h("p",{},row.criteria),h("p",{},row.summary),
      h("pre",{style:"white-space:pre-wrap;overflow-wrap:anywhere"},row.raw),
      btn("從草稿移除",()=>{c.validation.splice(i,1);saveCase();draw();})));
    out.push(h("h3",{},"批次與節拍紀錄"));
  }
  let sums = () => {};
  if (!isTests) {
    // ── 設備與成本
    const metrics = h("div.metrics"), warns = h("div");
    sums = () => {
      const cost = total(c.bom, "單位成本"), price = total(c.bom, "單位報價");
      metrics.replaceChildren(...[["設備成本", money(cost)], ["報價合計", money(price)], ["毛利金額", money(price != null && cost != null ? Number(price) - Number(cost) : null)]]
        .map(([k, v]) => h("div.metric", {}, h("span", {}, k), h("b", {}, v))));
      const w = [];
      if (q.budget && price != null && Number(price) > q.budget) w.push(note("報價合計超出預算。", "warn"));
      const shortage = c.bom.filter((v) => v["庫存"] != null && v["庫存"] !== "" && (v["數量"] || 0) > v["庫存"]).map((v) => v["型號"]);
      if (shortage.length) w.push(note("庫存不足　" + shortage.join("、"), "warn"));
      warns.replaceChildren(...w);
    };
    const NUMS = { 數量: { min: 1, step: 1, int: true }, 庫存: { min: 0, step: 1, int: true }, 單位成本: { min: 0, step: 0.01 }, 單位報價: { min: 0, step: 0.01 } };
    const tbody = h("tbody");
    let drawRows = () => tbody.replaceChildren(...c.bom.map((rw, i) => h("tr", {}, COLUMNS.map((k) => {
      const spec = NUMS[k];
      const inp = h("input", spec ? { type: "number", min: spec.min, step: spec.step, value: rw[k] ?? "", placeholder: "待填" } : { type: "text", value: rw[k] ?? "", placeholder: "待填" });
      inp.addEventListener("change", () => {
        if (spec) {
          const s = inp.value.trim();
          let v = s === "" ? null : Number(s);
          if (v != null && (!Number.isFinite(v) || v < spec.min)) v = k === "數量" ? 1 : null;
          if (v != null && spec.int) v = Math.round(v);
          if (k === "數量" && v == null) v = 1;
          rw[k] = v; inp.value = v ?? "";
        } else rw[k] = inp.value;
        saveCase(); drawProvided(); status(); sums();
      });
      return h("td", {}, inp);
    }), h("td", {}, h("button.btn.small", { type: "button", title: "刪除此列", onclick: () => { c.bom.splice(i, 1); saveCase(); drawRows(); status(); sums(); } }, "✕")))));
    // 客戶自備配件（與採購數量分開）
    const providedBox = h("div");
    const drawProvided = () => {
      if (r.unverified || !(r.model in ITEMS) || !(r.driver in ITEMS)) { providedBox.replaceChildren(); return; }
      const supplied = {}, fields = [];
      for (const item of equipment(q, r).slice(1)) {
        const model = item["型號"], bought = c.bom.filter((v) => v["型號"] === model).reduce((a, v) => a + (v["數量"] || 0), 0), gap = item["數量"] - bought;
        if (gap <= 0) continue;
        const cur = { n: Math.min(gap, (c.provided || {})[model] || 0) };
        if (cur.n) supplied[model] = cur.n;
        fields.push(numberBox(item["品項"] + " " + model + " 客供數量", () => cur.n, (v) => {
          cur.n = v;
          const p = { ...(c.provided || {}) };
          if (v) p[model] = v; else delete p[model];
          if (Object.keys(p).length) c.provided = p; else delete c.provided;
          saveCase(); status();
        }, { int: true, min: 0, max: gap, step: 1, fmt: "%d" }));
      }
      if (Object.keys(supplied).length) c.provided = supplied; else delete c.provided;
      const d = h("details", { open: providedBox.firstChild?.open || null }, h("summary", {}, "客戶自備配件（與採購數量分開）"),
        h("p.muted", {}, "請先從採購清單扣除客供數量，再逐項登記相同型號。客供數量會列在兩版報告，不計入報價。"), ...fields);
      providedBox.replaceChildren(d);
    };
    const drawRows0 = drawRows;
    drawRows = () => { drawRows0(); drawProvided(); };
    drawRows();
    const extra = h("input", { type: "text", list: "allmodels", placeholder: "輸入或選擇型號" });
    const dl = h("datalist", { id: "allmodels" }, Object.keys(ITEMS).map((m) => h("option", { value: m })));
    const bomPane = h("div", {}, h("p.muted", {}, "直接編輯表格，底部可加列。空白表示未報價，填 0 才會以零元計算。"),
      h("div.tablewrap.data.bomedit", {}, h("table", {}, h("thead", {}, h("tr", {}, [...COLUMNS, ""].map((k) => h("th", {}, k)))), tbody)),
      providedBox,
      h("div.btnrow", {}, btn("＋ 新增空白列", () => { c.bom.push(row("", "", 1)); saveCase(); drawRows(); status(); })),
      h("div.fcols.n2", {}, h("label.field", {}, h("span", {}, "從產品庫加選設備"), extra, dl),
        btn("加入清單", () => { if (!(extra.value in ITEMS)) { alert("請選擇產品庫中的型號"); return; } c.bom.push(row(ITEMS[extra.value].group, extra.value, 1, "人工加選，請複核相容性")); saveCase(); drawRows(); status(); sums(); })),
      metrics, warns);
    // ── 報告與匯出
    const pub = download("客戶版 HTML", "客戶提案.html", () => report(c), "text/html;charset=utf-8");
    const eng = download("工程版 HTML", "工程評估_內部.html", () => report(c, true), "text/html;charset=utf-8");
    const csv = download("BOM 與成本 CSV", "設備成本_內部.csv", () => csvFile(c.bom), "text/csv;charset=utf-8");
    outputs.push(pub, eng, csv);
    const outPane = h("div", {}, h("p", {}, h("b", {}, "客戶提案")), h("p.muted", {}, "僅提供檢測條件、架設圖、選型限制及清單中的品項、型號、數量。送出前請核對公開欄位。"), pub, h("hr"),
      h("p", {}, h("b", {}, "工程內部資料")), h("p.muted", {}, "內部報告含單價、庫存、交期、工程備註及實測紀錄，請勿轉寄客戶。"), h("div.btnrow", {}, eng, csv));
    const V = S.page("projects.view", { tab: 0 });
    const bar = h("div.tabs", { role: "tablist" }), holder = h("div");
    const show = (i) => { V.tab = i; bar.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-selected", String(i === j))); holder.replaceChildren([bomPane, outPane][i]); };
    ["設備與成本", "報告與匯出"].forEach((n, i) => bar.append(h("button", { type: "button", role: "tab", onclick: () => show(i) }, n)));
    show(V.tab || 0);
    out.push(bar, holder);
    sums();
  } else {
    // ── 實測紀錄
    const f = { batch: h("input", { type: "text" }), day: h("input", { type: "date", value: today() }), cond: h("input", { type: "text", placeholder: "記錄 WD、光圈、曝光、光源、判定門檻" }),
      good: h("input", { type: "number", min: 0, step: 1, value: 0 }), over: h("input", { type: "number", min: 0, step: 1, value: 0 }), ng: h("input", { type: "number", min: 0, step: 1, value: 0 }),
      miss: h("input", { type: "number", min: 0, step: 1, value: 0 }), elapsed: h("input", { type: "number", min: 0, step: 0.1, value: 0 }),
      verdict: h("select", {}, ["待確認", "需調整", "通過", "未通過"].map((x) => h("option", {}, x))) };
    const lab = (t, el) => h("label.field", {}, h("span", {}, t), el);
    const err = h("div");
    const form = h("form.card", {}, h("div.fcols.n2", {}, lab("樣品／批次", f.batch), lab("測試日期", f.day)), lab("測試條件", f.cond),
      h("div.fcols.n4", {}, lab("良品數", f.good), lab("過殺數", f.over), lab("不良品數", f.ng), lab("漏檢數", f.miss)),
      h("div.fcols.n2", {}, lab("實測耗時 ms", f.elapsed), lab("結論", f.verdict)), err, h("button.btn.primary", { type: "submit" }, "加入實測紀錄"));
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const n = (el) => Math.max(0, Math.round(+el.value || 0));
      const [good, over, ng, miss] = [f.good, f.over, f.ng, f.miss].map(n);
      if (over > good || miss > ng || !(good + ng) || !f.batch.value.trim()) { err.replaceChildren(note("請填批次與樣本數。過殺、漏檢不得超過各自樣本數。", "err")); return; }
      c.tests.push(Object.fromEntries(TESTS.map((k, i) => [k, [f.day.value || today(), f.batch.value, f.cond.value, good, over, ng, miss, Math.max(0, +f.elapsed.value || 0), f.verdict.value][i]])));
      saveCase(); draw();
    });
    out.push(form);
    if (c.tests.length) {
      const rate = (a, b) => (b ? pyFormat(a / b, ".2%") : "無樣本");
      out.push(dataTable(c.tests.map((t) => ({ ...t, 過殺率: rate(t["過殺"], t["良品數"]), 漏檢率: rate(t["漏檢"], t["不良數"]) }))));
    }
    const ta = h("textarea", { rows: 4 }, c.note);
    ta.addEventListener("input", () => { c.note = ta.value; saveCase(); status(); });
    out.push(h("label.field", {}, h("span", {}, "工程師內部備註"), ta));
  }
  app.replaceChildren(...out);
  status();
}
