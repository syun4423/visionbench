// 選型引導（對應 Python views/guide.py）：工業相機與套裝視覺各一頁，每一步列出型錄這一類全部型號並標示相容性。
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { TITLES } from "../core/nav.js";
import { pyFormat } from "../core/py.js";
import { ITEMS, cite } from "../selection/catalog.js";
import { DIRECTORY, brief, section } from "../selection/finder.js";
import { ANY, CHECK, NO, OK, PLATFORMS, builtinLight, rows, warnings } from "../selection/guide.js";
import { guideDraft, guideRequest } from "../selection/journey.js";
import { row } from "../selection/projects.js";
import { changeProject, evaluation, openItem, pending, request, stage } from "../selection/workspace.js";
import { CAM_GROUPS, CODE_TASK, DEFAULT, evaluate } from "../selection/engine.js";
import { shortages } from "../selection/projects.js";
import { readerRequest } from "../selection/workspace.js";
import { msym, pageHeader } from "../ui/common.js";
import { dataTable, download, numberBox } from "../ui/form.js";

const ICON = { [OK]: "✅ 相容", [ANY]: "➖ 依需求", [CHECK]: "⚠️ 需確認", [NO]: "⛔ 不適用" };
const g = (x) => pyFormat(x, "g");
const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);

/** FQ-CR／FQ2／FHV7：先以碼種、最小模組或視野與距離試算，排列候選 */
function trialBox(platform, state, base, save, draw) {
  const reader = platform.startsWith("FQ-CR");
  const start = { ...(state.trial || base || (reader ? readerRequest(DEFAULT) : DEFAULT)), family: "套裝視覺", camera: "", lens: "", controller: "" };
  const seedKey = "trialEdit." + (state.seed || 0);
  const trial = (state[seedKey] ||= start);
  const kids = [];
  if (reader) {
    trial.task = CODE_TASK;
    const codes = ["Data Matrix", "QR Code", "Code 128", "Code 39"];
    const s = h("select", {}, codes.map((c) => h("option", { selected: c === trial.code }, c)));
    s.addEventListener("change", () => { trial.code = s.value; save(); draw(); });
    kids.push(h("label.field", {}, h("span", {}, "碼種"), s), h("div.field", {}, h("span", {}, "標記方式"), h("div.radios", {}, ["印刷", "DPM"].map((m) => {
      const r = h("input", { type: "radio", name: "trialmark", checked: trial.mark === m });
      r.addEventListener("change", () => { trial.mark = m; save(); draw(); });
      return h("label", {}, r, m);
    }))));
  }
  kids.push(h("div.fcols.n4", {}, [["defect", reader ? "最小模組 mm" : "最小特徵 mm"], ["wd", "工作距離 mm"], ["width", "工件寬 mm"], ["height", "工件高 mm"]]
    .map(([k, l]) => numberBox(l, () => trial[k], (v) => { trial[k] = v; save(); draw(); }, { min: 0.0001, fmt: "%.4f" }))));
  kids.push(h("p.muted", {}, "讀碼範圍含靜區。未帶入案件時其餘條件為試算值，請進方案頁核對。"),
    btn("依上述條件排列候選", () => { state.trial = { ...trial }; state.step = 0; state.rev = (state.rev || 0) + 1; save(); draw(); }));
  if (state.trial) {
    const same = JSON.stringify(trial) === JSON.stringify(state.trial);
    if (!same) kids.push(note("欄位有變更，請重新排列候選後再帶入。", "warn"));
    kids.push(btn("帶入套裝視覺評估核對全部條件", () => stage(state.trial), { disabled: !same }), h("p.muted", {}, "候選依上次按下排列時的條件。清單仍依原案驗算。"));
  }
  return h("details", { open: (reader && !base) || null }, h("summary", {}, reader ? "碼種、最小模組與讀取距離" : "先核對視野與安裝距離"), ...kids);
}

export function render(app, params, route) {
  const family = route === "guide_kit" ? "套裝視覺" : "工業相機";
  const platforms = PLATFORMS[family];
  const seed = S.get("guide_seed");
  if (seed) S.del("guide_seed");
  if (seed && seed[0] in platforms) {
    const [platform, chosen, base, extras] = seed;
    S.set("guide.platform." + family, platform);
    const prev = S.get("guide." + platform, {});
    S.set("guide." + platform, { step: 0, picks: chosen, rev: (prev.rev || 0) + 1, seed: (prev.rev || 0) + 1, base, extras, initial: structuredClone(chosen), search: {} });
    S.set("purchase." + platform, base ? "完整系統" : "單品採購");
  }
  const body = h("div");
  app.replaceChildren(...pageHeader("產品選型 › " + (family === "套裝視覺" ? "套裝視覺選型" : "工業相機選型"), TITLES[route],
    "依序確認主體、鏡頭、打光和線材配件。每一步都列出型錄中這一類的全部型號，依已選的主體標示相容、需確認或不適用；" +
    (family === "套裝視覺" ? "只含 OMRON 套裝（FH／FHV7／FQ2／FQ-CR）與共用鏡頭、光源。" : "只含 SENTECH 工業相機與共用鏡頭、光源。")), body);

  function draw() {
    const names0 = Object.keys(platforms);
    let platform = S.get("guide.platform." + family);
    if (!names0.includes(platform)) platform = names0[0];
    const state = S.get("guide." + platform) || { step: 0, picks: {}, rev: 0, search: {} };
    state.search ||= {};
    const save = () => S.set("guide." + platform, state);
    save();
    const picks = state.picks;
    let steps = platforms[platform]();
    const base = state.base || null;
    const mode = S.get("purchase." + platform, "完整系統");
    const out = [];
    if (names0.length > 1) out.push(h("div.field", {}, h("span", {}, "平台")), h("div.seg", {}, names0.map((p) => h("button" + (p === platform ? ".on" : ""), { type: "button", onclick: () => { S.set("guide.platform." + family, p); draw(); } }, p))));
    out.push(h("h4", {}, "③ 設備選型"), h("div.field", {}, h("span", {}, "採購目的")), h("div.radios", { role: "radiogroup", "aria-label": "採購目的" }, ["完整系統", "單品採購", "既有設備擴充"].map((m) => {
      const r = h("input", { type: "radio", name: "purchase", checked: m === mode });
      r.addEventListener("change", () => { S.set("purchase." + platform, m); draw(); });
      return h("label", {}, r, m);
    })));
    if (platform.startsWith("FH ")) out.push(h("p.muted", {}, "先選相機與數量，再看主機埠數。已指定控制器可直接點主機。"));
    if (/^(FQ-CR|FQ2|FHV7)/.test(platform)) out.push(trialBox(platform, state, base, save, draw));
    if (base) out.push(h("p.muted", {}, `${base.name} · ${base.task} · ${g(base.width)} × ${g(base.height)} mm · WD ${g(base.wd)} mm`));
    const main = steps.find((s) => s.role === "camera");
    const camera = ITEMS[Object.keys(picks[main.title] || {})[0] ?? ""] || {};
    if (["內建", "自動對焦"].includes(camera.mount)) {
      steps = steps.filter((s) => (s.role !== "lens" && s.title !== "鏡頭配件") || Object.keys(picks[s.title] || {}).length);
      out.push(h("p.muted", {}, "本體含鏡頭，已略過未選的外接鏡頭步驟。"));
    }
    state.step = Math.min(state.step, steps.length);
    const names = [...steps.map((s) => s.title), "清單"];
    const goto = (i) => { state.step = i; save(); draw(); };
    out.push(h("div.steps", {}, names.map((n, i) => h("button.btn" + (i === state.step ? ".primary" : ""), { type: "button", onclick: () => goto(i) },
      `${i + 1}. ${n}` + (picks[n] && Object.keys(picks[n]).length ? " ✓" : "")))));
    const i = state.step;

    if (i < steps.length) {
      const step = steps[i];
      const sel = (picks[step.title] ||= {});
      out.push(h("h4", {}, `${i + 1}. ${step.title}` + (mode !== "單品採購" && !step.optional ? "　·　必選" : "　·　選配")), h("p.muted", {}, step.help));
      const parents = step.base ? Object.keys(picks[step.base] || {}) : [];
      if (parents.length) out.push(h("p.muted", {}, `依已選「${step.base}」：${parents.join("、")}`));
      else if (step.base) out.push(h("div.note.info.iconnote", {}, msym("info"), `尚未選「${step.base}」，相容性只能先標「依需求」。`));
      const data = rows(step, picks);
      if (step.role === "camera" && state.trial) {
        // 依試算條件逐台評估並排序
        const ranked = evaluate(state.trial, data.filter((r) => CAM_GROUPS.includes(r.item.group)).map((r) => r.model));
        const index = Object.fromEntries(ranked.map((r, k) => [r.model, k])), results = Object.fromEntries(ranked.map((r) => [r.model, r]));
        for (const row of data) {
          const hit = results[row.model];
          if (hit) { row.status = hit.bad.length ? NO : hit.warn.length ? CHECK : OK; row.reason = (hit.bad.length ? hit.bad : hit.warn).join("、") || "符合試算條件"; }
        }
        const n = Object.keys(index).length;
        data.sort((a, b) => (index[a.model] ?? n) - (index[b.model] ?? n));
      }
      if (step.role === "controller" && picks["相機"] && Object.keys(picks["相機"]).length) {
        const firstFit = [...data].sort((a, b) => (a.item.ports ?? 999) - (b.item.ports ?? 999)).find((r) => r.status === OK);
        if (firstFit) {
          out.push(h("p.muted", {}, "依相機台數與一般取像埠數，優先核對 " + firstFit.model + "，另確認授權、供貨及高速模式。"));
          data.sort((a, b) => (a === firstFit ? 0 : 1) - (b === firstFit ? 0 : 1));
        }
      }
      data.sort((a, b) => (a.model in sel ? 0 : 1) - (b.model in sel ? 0 : 1));
      if (step.role === "lens" && Object.keys(camera).length) out.push(h("p.muted", {}, "優先顯示接口與像圈相容的鏡頭，視野與工作距離請在清單驗證。"));
      if (base) out.push(btn("直接驗證已推薦設備 →", () => goto(steps.length)));
      if (Object.keys(sel).length) out.push(h("p", {}, "已選　" + Object.keys(sel).join("、")));
      if (step.role && !step.single) out.push(h("p.muted", {}, "更換型號請取消原勾選。多種主設備可列清單，請分站驗算。"));
      const F = (state.search[i] ||= { term: "", part: "全部", brand: "全部", hide: false });
      const sections = [...new Set(data.map((r) => section(r.item)))].sort();
      const brands = [...new Set(data.map((r) => r.item.doc))].sort();
      const term = h("input", { type: "search", value: F.term, placeholder: "例如 25 mm、GigE、環形" });
      term.addEventListener("change", () => { F.term = term.value; save(); draw(); });
      const sel2 = (key, label, vals) => {
        const s = h("select", {}, ["全部", ...vals].map((v) => h("option", { selected: v === F[key] }, v)));
        s.addEventListener("change", () => { F[key] = s.value; save(); draw(); });
        return h("label.field", {}, h("span", {}, label), s);
      };
      const hide = h("input", { type: "checkbox", checked: F.hide });
      hide.addEventListener("change", () => { F.hide = hide.checked; save(); draw(); });
      out.push(h("div.filterbar", {}, h("label.field", {}, h("span", {}, "搜尋型號或規格"), term), sections.length > 1 ? sel2("part", "分類", sections) : h("div"),
        brands.length > 1 ? sel2("brand", "品牌", brands) : h("div"), h("label.toggle", {}, hide, "隱藏不適用")));
      const count = Object.fromEntries(Object.keys(ICON).map((k) => [k, data.filter((r) => r.status === k).length]));
      out.push(h("p.muted", {}, `型錄共 ${data.length} 項　·　` + Object.entries(count).filter(([, v]) => v).map(([k, v]) => `${ICON[k]} ${v}`).join("　") + "　·　已選 " + Object.keys(sel).length));
      const t = F.term.trim().toUpperCase();
      const shown = data.filter((r) => (F.part === "全部" || section(r.item) === F.part) && (F.brand === "全部" || r.item.doc === F.brand) &&
        !(F.hide && r.status === NO && !(r.model in sel)) && (!t || (r.model + " " + brief(r.item) + " " + r.reason).toUpperCase().includes(t)));
      if (!shown.length) out.push(note("目前條件沒有型號，請清除搜尋或分類。"));
      else {
        const setPick = (m, on, qty) => {
          let next = { ...sel };
          if (on) next[m] = Math.max(1, Math.min(999, Math.round(qty) || 1)); else delete next[m];
          if (step.single && Object.keys(next).length > 1) next = { [m]: next[m] };
          picks[step.title] = next; state.rev++; save(); draw();
        };
        out.push(h("div.tablewrap.data.pick", {}, h("table", {}, h("thead", {}, h("tr", {}, ["選取", "數量", "型號", "相容性", "說明", "規格", "出處"].map((k) => h("th", {}, k)))),
          h("tbody", {}, shown.map((r) => {
            const on = r.model in sel;
            const cb = h("input", { type: "checkbox", checked: on, "aria-label": "選取 " + r.model });
            const qty = h("input", { type: "number", min: 1, max: 999, step: 1, value: sel[r.model] ?? 1, class: "qty" });
            cb.addEventListener("change", () => setPick(r.model, cb.checked, +qty.value));
            qty.addEventListener("change", () => { if (cb.checked) setPick(r.model, true, +qty.value); });
            return h("tr", { class: on ? "hl" : null }, h("td", {}, cb), h("td", {}, qty), h("td", {}, h("b", {}, r.model)), h("td", {}, ICON[r.status]), h("td", {}, r.reason), h("td", {}, brief(r.item)), h("td", {}, cite(r.item)));
          })))));
      }
      const nav = h("div.btnrow", {}, btn("上一步", () => goto(i - 1), { disabled: i === 0 }), btn("下一步", () => goto(i + 1), { primary: true }));
      if (Object.keys(sel).length) {
        const look = h("select", {}, Object.keys(sel).map((m) => h("option", {}, m)));
        nav.append(look, btn("開啟產品頁", () => openItem(look.value)));
      }
      out.push(nav);
      body.replaceChildren(...out);
      return;
    }

    // ── 清單
    out.push(h("h4", {}, "選型清單"));
    const lines = [];
    for (const s of steps) for (const [m, n] of Object.entries(picks[s.title] || {})) {
      const [status, reason] = s.rule ? s.rule(ITEMS[m], picks) : [ANY, ""];
      lines.push({ 步驟: s.title, 型號: m, 數量: n, 相容性: ICON[status], 說明: reason, 出處: cite(ITEMS[m]) });
    }
    out.push(h("h4", {}, "④ 相容驗證"));
    if (base) out.push(h("p.muted", {}, "若更換主體，系統會依目前選擇重新檢查。含未建規格設備時僅輸出清單。"));
    let issues = warnings(steps, picks);
    const supply = [mode];
    if (mode === "既有設備擴充") {
      const k = "installed." + platform, inp = h("input", { type: "text", value: S.get(k, "") });
      inp.addEventListener("change", () => { S.set(k, inp.value); draw(); });
      out.push(h("label.field", {}, h("span", {}, "現有設備型號、可用埠數與保留配件（工程內部）"), inp));
      const existing = S.get(k, "").trim();
      if (!existing) issues.push("待確認既有設備與可用容量"); else supply.push("既有設備 " + existing);
    }
    if (mode === "單品採購") issues = issues.filter((x) => !x.startsWith("尚未選"));
    else {
      const required = builtinLight(Object.keys(camera).length ? camera : null, picks) ? [] : ["光源", "調光器"];
      if (!required.length && Object.keys(camera).length) out.push(h("p.muted", {}, "本體已含照明，外接光源與調光器改為選配；打光效果仍須試拍確認。"));
      if (Object.keys(camera).length && !["內建", "自動對焦"].includes(camera.mount)) required.push(...steps.filter((s) => s.role === "lens").map((s) => s.title));
      if (family === "工業相機") {
        required.push("線材與配件");
        if (["Camera Link", "CoaXPress"].includes(camera.bus)) required.push("影像輸出與擷取");
      }
      const has = (n) => picks[n] && Object.keys(picks[n]).length;
      const missing = [...required.filter((n) => !has(n)), "供電及通訊"];
      missing.push(...steps.filter((s) => !s.optional && s.role !== "camera" && !has(s.title)).map((s) => s.title));
      if (platform.startsWith("FH ")) missing.push(...["網路與通訊", "AI USB 與授權"].filter((n) => !has(n)));
      const choices = ["待確認", "客戶已有", "已內建", "不適用", "另行採購"], boxes = [];
      for (const name of [...new Set(missing)]) {
        const key = `supply.${platform}.${mode}.${state.rev}.${name}`, reason = S.get(key, "待確認");
        const s = h("select", {}, choices.map((c) => h("option", { selected: c === reason }, c)));
        s.addEventListener("change", () => { S.set(key, s.value); draw(); });
        boxes.push(h("label.field", {}, h("span", {}, name + " · 供應方式"), s));
        supply.push(name + " " + reason);
        if (reason === "待確認" || reason === "另行採購") issues.push(reason + "「" + name + "」");
        else { const j = issues.indexOf("尚未選「" + name + "」"); if (j >= 0) issues.splice(j, 1); }
      }
      out.push(...boxes);
      if (platform.startsWith("FH ") && !(picks["主機"] && Object.keys(picks["主機"]).length)) out.push(h("p.muted", {}, "已有指定主機時請先選主機型號，才能核對相機接頭及數量。"));
    }
    issues.push(...lines.filter((v) => v["相容性"] === ICON[CHECK]).map((v) => v["型號"] + "：" + v["說明"]));
    if (issues.length) {
      out.push(note(issues.join("　／　"), "warn"));
      out.push(h("div.btnrow", {}, steps.map((s, idx) => (issues.some((x) => x.includes("「" + s.title + "」")) ? btn("補選" + s.title, () => goto(idx)) : null))));
    } else if (lines.length) out.push(note("清單基本檢查完成。仍須核對訂購規格及實機試拍。"));
    if (!lines.length) { out.push(note("尚未選任何品項。請從第 1 步開始。")); body.replaceChildren(...out); return; }
    out.push(dataTable(lines));
    const docs = [...new Set(lines.map((l) => ITEMS[l["型號"]].doc))].sort();
    const refs = docs.filter((d) => d in DIRECTORY && d !== "VST").map((d) => `${d}：` + Object.entries(DIRECTORY[d]).map(([k, v]) => `${k} p.${v}`).join("、"));
    out.push(h("details", {}, h("summary", {}, "下單前對照的原廠頁面"), h("p.muted", {}, "規格卡未列出的訂購細節（長度代碼、選購組合、停產替代）請以原頁為準。"), h("ul", {}, refs.map((r) => h("li", {}, r)))));
    const csvText = () => { const keys = Object.keys(lines[0]); const cell = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; return "\ufeff" + [keys, ...lines.map((l) => keys.map((k) => l[k]))].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n"; };
    let why = "";
    const ref = base || request();
    let q = guideRequest(ref, family, steps, picks);
    if (q && q.task !== ref.task) {
      const ok = S.get("guide.newtask", false);
      const cb = h("input", { type: "checkbox", checked: ok });
      cb.addEventListener("change", () => { S.set("guide.newtask", cb.checked); draw(); });
      out.push(note("此設備適用的檢測目的為「" + q.task + "」，與原案不同。請另行確認需求。", "warn"), h("label.toggle", {}, cb, "以此檢測目的另做評估"));
      if (!ok) { why = "所選設備的檢測目的與原案不同，尚未確認改用新目的"; q = null; }
    }
    out.push(h("h4", {}, "⑤ BOM 與報告"));
    const bom = lines.map((x) => row(x["步驟"], x["型號"], x["數量"], x["出處"] + " · 選型引導"));
    if (base && state.extras && state.extras.length) {
      const same = steps.filter((s) => s.role).every((s) => JSON.stringify(picks[s.title] || {}) === JSON.stringify((state.initial || {})[s.title] || {}));
      if (same) { bom.push(...state.extras); out.push(h("p.muted", {}, "一併帶入原方案待確認項目　" + state.extras.map((v) => v["品項"]).join("、"))); }
      else { issues.push("主設備已調整，請重查原方案待確認配件"); out.push(note(issues.at(-1), "warn")); }
    }
    if (!base) out.push(h("p.muted", {}, "直接選購可先存清單。若需要工程試算，請帶入方案評估確認工件與節拍。"));
    const draft = guideDraft(q, bom, issues, base, why);
    draft.supply = supply.join(" ／ ");
    for (const issue of shortages(draft)) out.push(note(issue + "，清單尚未驗算。", "warn"));
    if (draft.r.unverified) out.push(note("只能建立未驗算清單，不沿用其他案件的判定。原因：" + draft.r.why));
    else if (draft.r.bad.length) out.push(note("未通過　" + draft.r.bad.join(" ／ "), "err"));
    else out.push(h("p.muted", {}, draft.r.warn.join(" ／ ") || "通過規格初篩，仍需試拍。"));
    let ready = !pending();
    if (!ready) {
      const cb = h("input", { type: "checkbox", checked: S.get("guide.replace", false) });
      cb.addEventListener("change", () => { S.set("guide.replace", cb.checked); draw(); });
      out.push(h("label.toggle", {}, cb, "確認替換未儲存草稿"));
      ready = S.get("guide.replace", false);
    }
    out.push(h("div.btnrow", {},
      btn("帶入" + TITLES[evaluation(family)], () => stage(q), { disabled: !q }),
      btn("以清單建立專案草稿", () => { S.del("guide.replace"); changeProject(draft); }, { disabled: !ready, primary: true }),
      download("下載清單 CSV", `${platform}-選型清單.csv`, csvText, "text/csv;charset=utf-8"),
      btn("清除全部選擇", () => { Object.assign(state, { step: 0, picks: {}, base: null, extras: [], initial: {}, search: {} }); state.rev++; save(); draw(); })));
    out.push(h("p.muted", {}, "帶入方案評估時，只帶已建規格可驗算的主體、鏡頭、光源與調光器；其餘品項保留在清單與專案 BOM。"));
    body.replaceChildren(...out);
  }
  draw();
}
