// 單項試算共用的輸入、結果和跨頁操作（對應 Python mvtk/selection/bench.py 的 Bench 類別）。每個工具保留自己的條件副本。
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { TITLES } from "../core/nav.js";
import { pyFormat } from "../core/py.js";
import { ITEMS } from "../selection/catalog.js";
import { FAMILIES, LENSES, assess, assessOptics, cameras, evaluate, options, routeFamily } from "../selection/engine.js";
import { addComparison, checked } from "../selection/bench.js";
import { STATS, snapshot } from "../selection/projects.js";
import { changeProject, pending, pinned, readerRequest, request, stage, startTool, switchFamily, taskForCamera } from "../selection/workspace.js";
import { pageHeader } from "./common.js";
import { makeForm } from "./form.js";

const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled }, label);
export const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);

export function verdict(result) {
  const out = [];
  if (result.bad.length) out.push(note("不符合　·　" + result.bad.join(" ／ "), "err"));
  else if (!result.warn.length) out.push(note("目前輸入符合已核對的條件，仍需以樣品驗證。", "ok"));
  if (result.warn.length) out.push(note("待確認　·　" + result.warn.join(" ／ "), "warn"));
  return h("div", {}, out);
}
export const metrics = (result, keys) => h("div.metrics", {}, keys.map((k) => {
  const v = result.stats[k];
  return h("div.metric", {}, h("span", {}, STATS[k]), h("b", {}, v != null ? pyFormat(v, ".4g") : "—"));
}));

/**
 * 建立單項試算頁。draw(b) 回傳頁面主體（輸入改變時整個主體重畫，輸入欄位保留焦點的方法：
 * 只有選單類欄位重畫，數字欄位只更新結果區）。
 */
export function bench(app, route, description, build) {
  const isCode = route === "barcode";
  const title = TITLES[route];
  const initial = isCode ? readerRequest(request()) : { ...request() };
  const rev = S.get("work.rev", 0);
  if (!S.has("work." + route)) S.set("work." + route, initial);
  const q = S.get("work." + route);
  const save = () => S.set("work." + route, q);
  const results = h("div"), inputs = h("div");
  const b = {
    q, route, results,
    restart: (base) => startTool(route, null, base),
    form: makeForm(q, (k) => { save(); if (b.structural.has(k)) full(); else update(); }),
    structural: new Set(["camera", "task", "family", "lens", "controller", "light", "driver", "bus", "light_type", "code", "mark", "io", "net", "ai", "bits", "surface", "light_color"]),
    pick(k, label, values, empty = "自動選擇") { const vals = [...values]; if (!vals.includes(q[k])) q[k] = vals[0]; return b.form.select(k, label, vals, { fmt: (v) => (v !== "" ? String(v) : empty) }); },
    num(k, label, min = 0, step = 1, fmt = "%.2f") { if (!(q[k] >= min)) q[k] = Math.max(min, Number(q[k]) || 0); return b.form.num(k, label, { min, step, fmt }); },
    camera() {
      const family = routeFamily(q);
      const seg = h("div.field", {}, h("span", { title: "工業相機（SENTECH＋PC）與套裝視覺（OMRON）分開列出，鏡頭與光源共用。" }, "選型路線"),
        h("div.seg", {}, Object.keys(FAMILIES).map((f) => h("button" + (f === family ? ".on" : ""), { type: "button", onclick: () => {
          if (f === family) return;
          if (q.task === "連續線掃" && f === "套裝視覺") { alert("此路線沒有連續線掃方案，請切回工業相機。"); return; }
          b.restart(switchFamily(q, f));
        } }, f))));
      if (!q.camera) { const found = evaluate(q); q.camera = found.length ? found[0].model : cameras(family)[0]; save(); }
      const sel = h("select", {}, cameras(family).map((m) => h("option", { selected: m === q.camera }, m)));
      sel.addEventListener("change", () => { const nq = { ...q }; taskForCamera(nq, sel.value); b.restart(nq); });
      b.cam = ITEMS[q.camera];
      return h("div", {}, seg, h("label.field", {}, h("span", {}, family === "工業相機" ? "工業相機" : "相機／讀碼器"), sel));
    },
    lens: () => b.pick("lens", "鏡頭", ["", ...options(LENSES)], "自動配對／內建"),
    optical: () => assessOptics(q, ITEMS[q.camera], options(LENSES).map((k) => ITEMS[k])),
    result: () => checked(q, assess(q, ITEMS[q.camera], options(LENSES).map((k) => ITEMS[k]))),
    acquisition: () => [b.num("wd", "工作距離 WD mm", 1, 5), b.num("depth", "高度變化全距 mm", 0, 0.5), b.num("speed", "移動速度 mm/s", 0, 10), b.num("expo", "預計曝光 µs", 0.01, 10)],
    region: (code = false) => [b.num("width", code ? "含靜區寬度 mm" : "檢測寬度 mm", 0.001, 1, "%.3f"), b.num("height", code ? "含靜區高度 mm" : "檢測高度／線掃長度 mm", 0.001, 1, "%.3f"),
      b.num("margin", "定位餘量 %"), b.num("defect", code ? "最小模組 mm" : "最小特徵 mm", 0.0001, 0.01, "%.4f"), b.num("px", code ? "每模組至少 px" : "特徵至少覆蓋 px", 0.1, 0.5)],
    actions(result, nextTool = null) {
      const c = snapshot(q, result), pq = pinned(c);
      const out = [];
      if (!isCode && result.bad.length) out.push(h("details", {}, h("summary", {}, `整體方案檢查，共 ${result.bad.length} 項不符合`), h("p", {}, result.bad.join(" ／ "))));
      let replace = true;
      const make = btn("建立專案草稿", () => changeProject(c));
      if (isCode && pending()) {
        const cb = h("input", { type: "checkbox" });
        replace = false; make.disabled = true;
        cb.addEventListener("change", () => { make.disabled = !cb.checked; });
        out.push(h("label.toggle", {}, cb, "建立草稿時取代目前尚未儲存的專案"));
      }
      // 原版 st.columns(3) 並以 width="stretch" 撐滿各欄
      const third = nextTool ? btn("前往" + TITLES[nextTool], () => startTool(nextTool, null, q)) : isCode ? make : h("div");
      out.push(h("div.cols3.stretch", {}, btn("帶入方案評估", () => stage(pq), { primary: true }), btn("加入多方案比較", () => { const e = addComparison(c); if (e) alert(e); }), third));
      return h("div", {}, out);
    },
  };
  const header = [...pageHeader((isCode ? "案件評估" : "系統整合驗證") + " › " + title, title, description),
    h("div.infobar", {}, h("small.muted", {}, "獨立試算　·　" + q.name + "　·　帶入後才更新方案評估"),
      h("button.btn", { type: "button", title: "以方案評估的條件重設本頁。讀碼工具會將非讀碼案件轉為讀碼範例。", onclick: () => startTool(route, null, initial) }, "重新帶入目前評估"))];
  let update = () => {};
  function full() {
    const [form, upd] = build(b);
    inputs.replaceChildren(form);
    update = () => { try { results.replaceChildren(...[upd()].flat()); } catch (e) { results.replaceChildren(note(e.message || String(e), "err")); } };
    update();
  }
  app.replaceChildren(...header, inputs, results);
  full();
  return rev;
}
