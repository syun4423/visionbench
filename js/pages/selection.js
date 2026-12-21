// 方案評估（對應 Python views/selection.py）：工業相機與套裝視覺各一頁，只比同一路線的相機；鏡頭與光源共用。
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { TITLES } from "../core/nav.js";
import { pyFormat, pyRepr, pyRound } from "../core/py.js";
import { ITEMS, cite } from "../selection/catalog.js";
import { NETWORKS, OUTPUTS, addComparison, checked } from "../selection/bench.js";
import { BUS_OPTIONS, CODE_TASK, DEFAULT, LENSES, LICENSE, LINE_TASK, TASKS, alternatives, assess, cameras, evaluate, need, options, plan } from "../selection/engine.js";
import { overhead, side } from "../selection/drawing.js";
import { brandOf, startGuide } from "../selection/journey.js";
import { STATS, snapshot } from "../selection/projects.js";
import { changeProject, evaluation, openItem, request, stage, switchFamily } from "../selection/workspace.js";
import { figure, msym, pageHeader } from "../ui/common.js";
import { cols, dataTable, makeForm, tabs } from "../ui/form.js";

const g = (x) => pyFormat(x, "g");
const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled, title: o.title }, label);
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);
const TIPS = { 鏡面: "先比同軸與漫射，旋轉偏光片並記錄高光飽和區域。", 反光金屬: "改變入射方向，比對平行與垂直加工紋的刮傷對比。", 曲面: "檢查曲面中心與兩側反光，對照半球漫射及環形光。",
  霧面: "量測中心與邊緣的灰階差，避免光照不均造成誤判。", 透明: "先比較透射與斜射，再確認邊緣折射及內部散射。" };
const altCache = new Map();

export function render(app, params, route) {
  const family = route === "selection_kit" ? "套裝視覺" : "工業相機";
  const other = family === "工業相機" ? "套裝視覺" : "工業相機", kit = family === "套裝視覺";
  const title = TITLES[evaluation(family)];
  if (kit && request().task === LINE_TASK) {
    app.replaceChildren(...pageHeader("案件選型 › " + title, title), note("套裝視覺目前沒有連續線掃方案，原需求已保留。", "warn"),
      h("p", {}, h("a", { href: "#/selection_pc" }, "回到工業相機線掃方案")), h("p", {}, h("a", { href: "#/wizard" }, "另選其他需求")));
    return;
  }
  if (request().family !== family) stage(switchFamily(request(), family), false);
  const q = { ...DEFAULT, ...request() };
  if (!("position" in q)) q.position = 0.0;
  const V = S.page("selection." + family, { tab: 0, route: "全部", term: "", choose: null, offset: 0, look: null, replace: false });
  const commit = () => S.set("mv_case", { ...q });
  const replace = (changes) => { stage({ ...q, ...changes }, false); V.offset = 0; render(app, params, route); };
  const summary = h("div"), body = h("div");
  app.replaceChildren(...pageHeader("案件選型 › " + title, title,
    (kit ? "只比對 OMRON 套裝視覺：FH 控制器＋相機、FHV7 智慧相機、FQ2 智慧感測器與讀碼器。" : "只比對 SENTECH 工業相機（PC 架構：面掃、線掃）。") +
    "鏡頭（Computar、VST）與光源（3AM）為兩條路線共用。台數代表同規格的獨立視點，多機拼接請先至面掃或線掃評估分區。"), body);

  let results, r;
  q.wl ??= 550; q.coc ??= 2;   // 光學估算假設（舊草稿沒有這兩欄時補預設）
  const F = makeForm(q, (k) => {
    if (k === "bus") delete q.iface_note;
    commit();
    if (["task", "camera", "controller"].includes(k)) { if (k === "camera" && q.camera === "") q.lens = q.lens; render(app, params, route); return; }
    refresh();
  });
  const pickF = (label, k, vals, fmt) => F.select(k, label, vals.includes(q[k]) ? vals : [q[k], ...vals], { fmt });
  const pin = (label, k, groups) => pickF(label, k, ["", ...options(groups)], (m) => m || "自動選擇");
  const code = q.task === CODE_TASK, linear = q.task === LINE_TASK;

  const head = h("div.cols-bottom", { style: "grid-template-columns:1.6fr 1fr .6fr 1.1fr" }, F.text("name", "案件名稱"), pickF("檢測目的", "task", Object.keys(TASKS).filter((t) => !(kit && t === LINE_TASK))),
    btn("還原範例", () => { stage(switchFamily(DEFAULT, family), false); render(app, params, route); }),
    btn([msym("swap_horiz"), `同一需求改看${other}`], () => { if (q.task === LINE_TASK) alert("套裝視覺未提供連續線掃。已保留目前需求。"); else stage(switchFamily(q, other)); }, { title: "帶著相同的工件與節拍需求切換到另一條路線；兩邊結果不混排。" }));

  // ── 需求與設備
  const setup = () => {
    const out = q.iface_note ? [h("div.note.warn", {}, q.iface_note)] : [];
    if (code) out.push(h("div.card", {}, h("p", {}, h("b", {}, "條碼讀取評估"), "　尺寸需含靜區，最小特徵請填模組寬度。"),
      cols(pickF("碼種", "code", ["Data Matrix", "QR Code", "Code 128", "Code 39"]), pickF("標記方式", "mark", ["印刷", "DPM"])),
      h("p.muted", {}, kit ? "FQ2 p.19–25 支援 FQ-CR、S4 初選。F430 尚需開啟密碼。像素門檻是工程輸入，實際讀取率須測試。" : "PC 方案需另備解碼軟體與授權。像素門檻是工程輸入，實際讀取率須測試。"),
      btn("套用 20 mm 讀碼範例", () => replace({ width: 20.0, height: 15.0, defect: 0.25, px: 3.0, wd: 120.0, depth: 2.0, speed: 0.0, fps: 5.0, camera: kit ? "FQ2-S40050F-08M" : "",
        lens: "", global_only: false, controller: "", ai: "不指定", bus: "不限", color: "不限", io: "不限", net: "不限" }))));
    out.push(h("div.fcols.n3", {},
      h("div", {}, h("b", {}, "01　檢測範圍"), F.num("width", "檢測寬度 mm", { min: 0.001, step: 1 }), F.num("height", linear ? "取像長度 mm" : "檢測高度 mm", { min: 0.001, step: 1 }),
        F.num("position", "定位誤差 ±mm", { min: 0, step: 1 }), F.num("margin", "視野餘量 %", { min: 0, step: 1 }), F.num("defect", code ? "最小模組 mm" : "最小特徵 mm", { min: 0.0001, step: 0.01, fmt: "%.4f" }),
        F.num("px", "特徵至少覆蓋 px", { min: 0.1, step: 0.5 }), F.num("tol", "公差帶 mm，0 表示不檢查", { min: 0, step: 0.01, fmt: "%.4f" })),
      h("div", {}, h("b", {}, "02　取像與節拍"), F.num("wd", "工作距離 WD mm", { min: 1, step: 5 }), F.num("depth", "高度變化全距 mm", { min: 0, step: 0.5 }),
        F.num("speed", "移動速度 mm/s", { min: 0, step: 10 }), F.num("expo", "預計曝光 µs", { min: 0.01, step: 10 }),
        ...(linear ? [F.num("proc", "每幀處理時間 ms", { min: 0, step: 0.5 }), h("p.muted", {}, "依移速及物方取樣距離估算方形像素所需行頻。")] : [F.num("fps", "需求 fps", { min: 0.01, step: 1 }), F.num("proc", "每張處理時間 ms", { min: 0, step: 0.5 })]),
        h("details", {}, h("summary", {}, "拖影與整站節拍"),
          F.num("motion_px", "移動模糊容許 px", { min: 0.01, step: 0.1 }), F.num("wait_ms", "通訊及機構等待 ms", { min: 0, step: 1 }),
          F.int("parallel", "處理並行路數", { min: 1, max: 128, step: 1 }),
          ...(linear ? [] : [F.int("shots", "每件張數", { min: 1, step: 1 }), F.num("peak", "連拍峰值 fps（0 略過）", { min: 0, step: 1 }), F.toggle("pipeline", "取像與處理重疊")]),
          F.num("ratio", "量測能力比 n 比 1", { min: 1, step: 1 }), F.num("subpix", "次像素係數", { min: 0.01, max: 1, step: 0.05 }),
          F.num("wl", "光源波長 nm（光圈與繞射估算）", { min: 200, max: 2000, step: 10, fmt: "%.0f" }), F.num("coc", "容許模糊圈 px（景深估算）", { min: 0.1, step: 0.5 }),
          h("p.muted", {}, "單視點估算。線掃以幀長與移速換算週期。面掃以曝光和已知 PC 傳輸時間估算，實際讀出及控制器延遲須試拍。"))),
      h("div", {}, h("b", {}, "03　工件與系統"), pickF("表面", "surface", ["反光金屬", "鏡面", "曲面", "霧面", "透明"]), pickF("色彩需求", "color", ["不限", "黑白", "彩色"]),
        pickF("PLC 通訊", "net", NETWORKS), kit ? pickF("指定 FH AI 功能", "ai", ["不指定", "精細比對", "傷痕抽出", "缺陷學習"]) : null,
        F.int("count", "視點台數", { min: 1, max: 64 }), F.toggle("global_only", "排除已知捲簾快門"))));
    out.push(h("details", { open: (!kit && q.bus !== "不限") || ["camera", "lens", "controller"].some((k) => q[k]) || null }, h("summary", {}, "指定現有設備、取像介面與 I/O"),
      cols(h("div", {}, pickF(kit ? "指定相機／讀碼器" : "指定工業相機", "camera", ["", ...cameras(family)], (m) => m || "自動選擇"), pin("指定鏡頭（共用庫）", "lens", LENSES),
        kit ? pin("指定 FH 控制器", "controller", ["控制器"]) : null),
      h("div", {}, kit ? null : pickF("取像介面", "bus", BUS_OPTIONS), pickF("每像素傳輸位元數", "bits", [...new Set([8, 10, 12, 16, 24, 32, q.bits])].sort((a, b) => a - b)),
        kit ? pickF("FQ2 輸出", "io", OUTPUTS) : null)),
      btn("解除設備指定", () => replace({ camera: "", lens: "", controller: "", light: "", driver: "" }))));
    out.push(h("p.muted", {}, "處理時間按單路連續取像初篩。含傳輸、緩衝、推論及 PLC 往返的整站節拍仍需驗證。"));
    return h("div", {}, out);
  };

  const value = (k) => (r.stats[k] != null ? pyFormat(r.stats[k], ".4g") : "待核對");
  const pv = (o, k) => (Number.isInteger(o[k]) && !(o._floats || []).includes(k) ? String(o[k]) : pyRepr(o[k]));
  const dfNum = (v) => (v == null ? "" : String(pyRound(v, 4)));
  const comparisonTable = (rows) => dataTable(rows.map((e) => {
    const o = ITEMS[e.model];
    return { 方案: e.route, 相機: e.model, 類別: o.kind ?? o.color, 鏡頭: e.lens || o.mount, 控制器: e.controller || "—", 上限: o.khz ? `${pv(o, "khz")} kHz` : o.fps ? `${pv(o, "fps")} fps` : "待測",
      "整站估算 ms": dfNum(e.stats.station_ms), "可用 ms": dfNum(e.stats.budget_ms),
      結果: e.bad.length ? "排除" : e.warn.length ? "待確認" : "初篩符合", "特徵 px": e.stats.pixels ? pyRepr(Math.round(e.stats.pixels * 100) / 100) : "", 原因: [...e.bad, ...e.warn].join(" ／ ") || "待打樣", 依據: e.source };
  }));

  // ── 方案比較
  const choices = () => {
    const out = [btn("加入多方案比較", () => { const err = addComparison(snapshot(q, r)); if (err) alert(err); })];
    const groups = [...new Set(results.map((i) => i.route))];
    out.push(h("p", {}, h("b", {}, `${family}：各架構優先候選`)), h("p.muted", {}, "每台相機保留一顆優先鏡頭，先比硬性條件，再比待查項與視野利用率。指定設備會置頂，即使不符也保留原因。"),
      comparisonTable(groups.map((gr) => plan(q, results.find((x) => x.route === gr)))), h("p", {}, h("b", {}, "逐型號比較")));
    const rs = h("select", {}, ["全部", ...groups].map((x) => h("option", { selected: x === V.route }, x)));
    const term = h("input", { type: "search", value: V.term, placeholder: "例如 STC-MBS5" });
    const res = h("div");
    const redraw = () => {
      const t = V.term.toUpperCase().trim();
      const rows = results.filter((x) => (V.route === "全部" || V.route === x.route) && JSON.stringify(ITEMS[x.model]).toUpperCase().includes(t)).map((x) => plan(q, x));
      if (!rows.length) { res.replaceChildren(note("未找到對應方案。")); return; }
      if (!rows.some((x) => x.model === V.choose)) V.choose = rows[0].model;
      const sel = h("select", {}, rows.map((x) => h("option", { selected: x.model === V.choose }, x.model)));
      const why = h("p");
      const upd = () => { const s = rows.find((v) => v.model === V.choose); why.textContent = [...s.bad, ...s.warn].join(" ／ ") || "已通過規格初篩，請取樣實測。"; };
      sel.addEventListener("change", () => { V.choose = sel.value; upd(); });
      upd();
      res.replaceChildren(comparisonTable(rows), h("div.fcols.n2", {}, h("label.field", {}, h("span", {}, "選擇要檢視的方案"), sel), btn("套用方案", () => replace({ camera: V.choose }), { primary: true })), why);
    };
    rs.addEventListener("change", () => { V.route = rs.value; redraw(); });
    term.addEventListener("change", () => { V.term = term.value; redraw(); });
    redraw();
    out.push(cols(h("label.field", {}, h("span", {}, "系統架構"), rs), h("label.field", {}, h("span", {}, "查找型號或感測器"), term)), res);
    return h("div", {}, out);
  };

  // ── 架設與打光
  const kinds = [...new Set(Object.values(ITEMS).filter((v) => v.group === "光源").map((v) => v.kind))];
  const diagramForm = h("div.fcols.n3", {}, h("div", {}, pickF("打光方式", "light_type", ["自動", ...kinds]), pickF("光色", "light_color", ["自動", "白", "紅", "綠", "藍", "紅外"])),
    h("div", {}, F.num("light_height", "光源距工件 mm", { min: 1, step: 1 }), F.num("clearance", "安裝上限 mm，0 為不限", { min: 0, step: 1 })),
    h("div", {}, pin("指定光源", "light", ["光源"]), pin("指定調光器", "driver", ["調光器"])));
  const diagram = () => {
    const out = [];
    const slider = h("input", { type: "range", min: -100, max: 100, step: 5, value: V.offset });
    const res = h("div");
    const cam = ITEMS[r.model];
    const redraw = () => {
      const preview = { ...q };
      let active = r;
      const parts = [];
      if (V.offset) {
        Object.assign(preview, { wd: Math.max(1.0, q.wd + V.offset), lens: r.lens });
        active = plan(preview, assess(preview, cam, []));
        const d = active.stats;
        let m = `試算 WD ${g(preview.wd)} mm`;
        if (d.fov_x) m += `　／　寬 ${pyFormat(d.fov_x, ".1f")} mm　／　特徵 ${pyFormat(d.pixels, ".2f")} px`;
        parts.push(h("div.fcols.n2", {}, h("p", {}, m), btn("採用此距離", () => { V.offset = 0; replace({ wd: preview.wd, camera: r.model, lens: r.lens }); })));
        if (active.bad.length) parts.push(note("試移結果　" + active.bad.join("　／　"), "err"));
        else if (active.warn.length) parts.push(note("試移結果　" + active.warn.join("　／　"), "warn"));
      }
      parts.push(h("div.grid2", {}, figure(side(preview, active)), figure(overhead(preview, active))));
      res.replaceChildren(...parts);
    };
    slider.addEventListener("input", () => { V.offset = +slider.value; label.textContent = `試移相機 · WD 偏移 ${V.offset} mm（只影響下方預覽）`; redraw(); });
    const label = h("span", {}, `試移相機 · WD 偏移 ${V.offset} mm（只影響下方預覽）`);
    redraw();
    const lamp = ITEMS[r.light];
    out.push(h("label.field", {}, label, slider), res, h("p", {}, h("b", {}, "建議試打順序　"), r.prefs.join(" → ")),
      h("p.muted", {}, `目前 ${lamp.kind} · ${lamp.color}光 · ${lamp.watts} W　／　${cite(lamp)}`), note(TIPS[q.surface]),
      h("p.muted", {}, "光源尺寸依型號初篩。位置示意未模擬光強、反射材質或機構遮擋，需對照尺寸圖與實拍。"));
    return h("div", {}, out);
  };

  // ── 相容性與清單
  const check = () => {
    const out = r.warn.map((m) => h("p", {}, "• " + m));
    out.push(h("p", {}, h("b", {}, "理論計算")), h("p.muted", {}, r.basis + "。景深採 2 px 容許模糊、550 nm。頻寬按原始資料量估算。"),
      dataTable(Object.entries(STATS).filter(([k]) => r.stats[k] != null).map(([k, label]) => ({ 項目: label, 結果: value(k) }))));
    if (r.controller) {
      const ctrl = ITEMS[r.controller];
      out.push(h("p", {}, h("b", {}, r.controller), `　最多 ${ctrl.ports} 台　·　支援 ${ctrl.ai.join("、")}`));
      if (q.ai in LICENSE) out.push(note("需另購 " + LICENSE[q.ai], "warn"));
    }
    const draft = snapshot(q, r);
    out.push(h("p", {}, h("b", {}, "設備草案")), dataTable(draft.bom.map((x) => ({ 品項: x["品項"], 型號: x["型號"], 數量: x["數量"], 內部備註: x["內部備註"] }))));
    const look = h("select", {}, draft.bom.filter((x) => x["型號"] in ITEMS).map((x) => h("option", {}, x["型號"])));
    out.push(h("div.fcols.n2", {}, h("label.field", {}, h("span", {}, "回查規格"), look), btn("查看型錄", () => openItem(look.value))),
      h("p.muted", {}, "建立後可編輯 BOM、成本及實測紀錄，再儲存版本。不影響已儲存的案件。"),
      btn("繼續搭配線材與配件", () => startGuide(brandOf(r.model), Object.fromEntries(draft.bom.map((v) => [v["型號"], v["數量"]])), { ...q }, draft.bom)));
    let ready = true;
    if (S.get("mv_project")) {
      const cb = h("input", { type: "checkbox", checked: V.replace });
      const b = btn("建立專案草稿", () => changeProject(draft), { primary: true, disabled: !V.replace });
      cb.addEventListener("change", () => { V.replace = cb.checked; b.disabled = !cb.checked; });
      out.push(h("label.toggle", {}, cb, "以本次選型替換工作中的草稿，未儲存內容會被取代"), b);
      ready = false;
    }
    if (ready) out.push(btn("建立專案草稿", () => changeProject(draft), { primary: true }));
    return h("div", {}, out);
  };

  const setupPane = setup();
  const resultPane = h("div");
  const holders = [null, h("div"), h("div"), h("div")];
  const diagramPane = h("div", {}, diagramForm, holders[2]);
  const panes = [setupPane, holders[1], diagramPane, holders[3]];
  const fill = (i) => { if (i > 0) holders[i].replaceChildren(results.length ? [choices, diagram, check][i - 1]() : note("目前沒有可比較的方案。")); };
  let tabEl;
  function refresh() {
    results = evaluate(q);
    if (!kit && !q.camera && q.bus !== "不限") {
      results = results.filter((row) => !row.bad.includes("取像介面不符"));
      if (!results.length) {
        summary.replaceChildren(note(`目前型錄沒有符合「${q.bus}」的${linear ? "線掃" : "面掃"}相機。已保留指定規格，請在「需求與設備」調整取像介面或另查型錄。`, "warn"));
        fill(V.tab || 0);
        return;
      }
    }
    if (!results.length) {
      summary.replaceChildren(note(`${family}路線目前沒有適用這個檢測目的的相機。請改檢測目的，或用上方按鈕改看${other}。`, "warn"));
      resultPane.replaceChildren();
      fill(V.tab || 0);
      return;
    }
    r = checked(q, results[0]);
    const cam = ITEMS[r.model], [w] = need(q);
    const box = h("div.card.summary", {}, h("div.fcols", { style: "grid-template-columns:2fr 1fr 1fr 1fr" },
      h("div", {}, h("small.muted", {}, (q.camera ? "指定方案" : "優先檢視") + "　·　" + r.route), h("p", { style: "margin:4px 0" }, h("b", {}, r.model)),
        h("small.muted", {}, r.lens || (["內建", "自動對焦"].includes(cam.mount) ? "整合鏡頭" : "鏡頭待選"))),
      h("div.metric", {}, h("span", {}, "需求寬 mm"), h("b", {}, g(w))), h("div.metric", {}, h("span", {}, code ? "模組 px" : "特徵 px"), h("b", {}, value("pixels"))),
      h("div.metric", {}, h("span", {}, linear ? "行頻 kHz" : "景深 mm"), h("b", {}, value(linear ? "line_rate" : "dof")))));
    if (r.bad.length) {
      box.append(note("未通過　·　" + r.bad.join("　／　"), "err"));
      if (!q.camera) {
        const key = JSON.stringify(Object.entries(q).sort());
        if (!altCache.has(key)) { altCache.set(key, alternatives({ ...q })); if (altCache.size > 64) altCache.delete(altCache.keys().next().value); }
        const alts = altCache.get(key);
        if (alts.length) box.append(note("沒有單台方案通過已知規格。試算後，下列調整可以通過初篩："),
          h("ul.alts", {}, alts.map((alt) => h("li", {}, alt.text, " ", btn("套用", () => replace(alt.changes))))));
      }
    } else if (r.warn.length) box.append(note("待確認　·　" + r.warn[0] + (r.warn.length > 1 ? `　另有 ${r.warn.length - 1} 項，見相容性` : ""), "warn"));
    else box.append(note("通過已知規格初篩　·　仍需樣品試拍與整站節拍驗證", "ok"));
    box.append(h("p.muted", {}, `光源試打　${r.light}　／　${r.driver}` + (r.controller ? "　·　" + r.controller : "")));
    summary.replaceChildren(box);
    fill(V.tab || 0);
  }
  refresh();
  tabEl = tabs(["需求與設備", "方案比較", "架設與打光", "相容性與清單"], V, "tab", (i) => { fill(i); return panes[i]; });
  body.append(head, summary, tabEl);
}
