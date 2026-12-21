// 公司產品庫與型錄查閱（對應 Python views/products.py）。SENTECH／FH／FHV7／FQ2／讀碼器／鏡頭／光源共用這一頁。
import { h } from "../core/dom.js";
import { S, go } from "../core/session.js";
import { GROUPS, ROUTE_ICONS, SHELVES, TITLES } from "../core/nav.js";
import IMAGES from "../data/images.js";
import { DOCS, ITEMS, TABLES, VST, cite, link, sourceStatus, specs, trusted, web } from "../selection/catalog.js";
import { CAM_GROUPS, LENSES, PIN, driverOptions, familyOf, lensChecks, lensFormat, options } from "../selection/engine.js";
import { DIRECTORY, FAMILIES, HEADINGS, brief, facet, facetKey, inventory, section } from "../selection/finder.js";
import { PLATFORMS } from "../selection/guide.js";
import { guideDraft, startGuide } from "../selection/journey.js";
import { compact, matches } from "../selection/product_search.js";
import { favorite, favorites, row } from "../selection/projects.js";
import { changeProject, request, startReader, startTool, useItem } from "../selection/workspace.js";
import { msym, pageHeader } from "../ui/common.js";
import { dataTable } from "../ui/form.js";

const NOTES = {
  "工業相機選型": "SENTECH 工業相機搭配 PC。相機、線材與板卡在這一區，和 OMRON 套裝分開。",
  "套裝視覺選型": "OMRON FH 控制器＋相機、FHV7 智慧相機、FQ2 智慧感測器與讀碼器，各自的線材與配件都在系列頁內。",
  "共用鏡頭與光源": "兩條路線都會用到：Computar（PDF 型錄）與 VST（官網規格）鏡頭，以及 3AM 光源與調光器。",
};
const EXAMPLES = { fh: "FH-5552、AI USB、IO 線、相機線 5m", fq2: "FQ2-S4、PNP、資料單元", fhv7: "自動對焦、FHV-LEM、直角", cameras: "IMX250、USB3、線掃",
  lights: "環形、低角度、紅外", lenses: "25mm、遠心、MPZ、VS-LDA、SV-H", readers: "CR2、二維、NPN" };
const SIZE = 8;
const note = (msg, kind = "") => h("div.note" + (kind ? "." + kind : ""), {}, msg);
const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, disabled: o.disabled, title: o.title }, label);
const pills = (values, current, onPick, fmt = (x) => x) => h("div.pills", {}, values.map((v) => h("button.pill-btn" + (v === current ? ".on" : ""), { type: "button", onclick: () => onPick(v === current ? null : v) }, fmt(v))));

/** 原廠型錄頁（預先轉好的圖檔）或官網連結 */
function manual(doc, initial) {
  const box = h("div.manual"), state = sourceStatus(doc), d = DOCS[doc];
  if (web(doc)) {
    const ser = VST.series[String(initial)] || null;
    box.append(h("p.muted", {}, `${doc} 沒有 PDF 型錄，規格取自官網產品頁（${state}）。`));
    if (ser) box.append(h("p", {}, h("b", {}, ser.name), "　" + ser.note));
    box.append(h("a.btn", { href: d.web.replace("{}", initial), target: "_blank", rel: "noopener" }, msym("open_in_new"), "開啟官網產品頁"));
    return box;
  }
  box.append(h("p.muted", {}, `${d.file || doc}　·　${d.pages} 頁　·　${state}　·　SHA-256 ${String(d.sha).slice(0, 12)}`));
  if (doc === "F430") {
    box.append(note("這份型錄受密碼保護，屬內部資料，網頁版不提供查閱；規格也尚未列入自動選型。"));
    return box;
  }
  if (!IMAGES.pages[doc]) { box.append(note(`${state}。暫停顯示這份型錄的原頁與縮圖。`, "warn")); return box; }
  let n = Math.min(Math.max(1, initial), d.pages);
  const img = h("img.page", { alt: `${doc} p.${n}`, loading: "lazy" });
  const input = h("input", { type: "number", min: 1, max: d.pages, value: n });
  const dl = h("a.btn", {}, "下載此頁影像");
  const show = () => { const src = `assets/pages/${doc}/${n}.jpg`; img.src = src; img.alt = `${doc} p.${n}`; dl.href = src; dl.download = `${doc}-p${n}.jpg`; input.value = n; };
  input.addEventListener("change", () => { const x = Math.round(+input.value); if (x >= 1 && x <= d.pages) { n = x; show(); } });
  img.addEventListener("click", () => zoomImage(img.src));
  show();
  box.append(h("div.pagebar", {}, h("label.field.inline", {}, h("span", {}, "PDF 頁碼"), input),
    btn("‹", () => { if (n > 1) { n--; show(); } }), btn("›", () => { if (n < d.pages) { n++; show(); } }),
    h("small.muted", {}, "點圖放大，按 Esc 返回。")), img, dl);
  return box;
}

function zoomImage(src) {
  const dlg = document.querySelector("dialog.zoom");
  dlg.querySelector(".zoom-body").replaceChildren(h("img", { src, style: "width:100%;height:auto" }));
  dlg.showModal();
}

// 原版 views/products.py 的分類按鈕圖示
const SECTION_ICONS = { 主機: "memory", 相機: "photo_camera", 相機線: "cable", "I/O 線與端子": "settings_input_component", "AI USB 與授權": "usb", 螢幕與連接線: "desktop_windows",
  網路與通訊: "lan", 安裝與配件: "build", 儲存裝置: "sd_card", 開發軟體: "terminal", 全部: "grid_view" };

function overview(app, route) {
  app.replaceChildren(...pageHeader("產品選型", "產品選型總覽"),
    ...(route === "products" ? SHELVES : ["套裝視覺選型"]).flatMap((name) => {
      const keys = Object.keys(GROUPS[name][1]);
      return [h("p.shelfname", {}, h("b", {}, name)), h("p.muted", {}, NOTES[name]),
        h("div.famrow", { style: `grid-template-columns:repeat(${keys.length},minmax(0,1fr))` }, keys.map((key) => h("button.btn", { type: "button", onclick: () => go(key) },
          msym(ROUTE_ICONS[key]), h("span", {}, GROUPS[name][1][key], ...(key.startsWith("guide_") ? [] : ["　", h("strong", {}, String(Object.keys(inventory(key)).length))])))))];
    }));
}

export function render(app, params, route) {
  route = route || "products";
  if (route === "products" || route === "omron") return overview(app, route);
  const pool = inventory(route);
  const series = route in FAMILIES ? [...FAMILIES[route]] : route === "readers" ? ["FQ2", "F430"] : Object.keys(DOCS);
  const shelf = SHELVES.find((g) => route in GROUPS[g][1]) || "";
  const P = S.page("catalog." + route, { mode: "產品規格", section: "全部", query: "", fav: false, facet: null, selected: null, offset: 0, last: null,
    cam: { group: "不限", bus: "不限", color: "不限", shutter: "不限", mp: 0, fps: 0 }, libdoc: null, topic: null, term: "", hit: 0, lensWd: null, lensPick: null, camPick: null, platform: null, showPdf: null });
  const target = S.get("mv_target");
  if (target) {
    S.del("mv_target");
    if (target in pool) Object.assign(P, { section: "全部", fav: false, query: target, selected: target, mode: "產品規格", facet: null });
  }
  const body = h("div");
  const modes = h("div.seg", {}, ["產品規格", "型號比較", "原廠資料"].map((m) => h("button" + (P.mode === m ? ".on" : ""), { type: "button", onclick: () => { P.mode = m; draw(); } }, m)));
  app.replaceChildren(...pageHeader("產品選型" + (shelf ? " › " + shelf : ""), TITLES[route]), modes, body);

  function draw() {
    modes.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.textContent === P.mode));
    body.replaceChildren(...(P.mode === "原廠資料" ? library() : P.mode === "型號比較" ? comparison() : catalog()));
  }

  // ── 原廠資料
  function library() {
    const out = [];
    const rows = Object.entries(DOCS).filter(([k]) => series.includes(k)).map(([k, d]) => ({ 系列: k, 檔名: d.file || "官網 " + d.web.split("/")[2], 頁數: d.pages || "—",
      狀態: sourceStatus(k), 結構化筆數: Object.values(ITEMS).filter((v) => v.doc === k).length }));
    out.push(h("details", {}, h("summary", {}, "型錄版本與來源"), dataTable(rows)));
    const term = h("input", { type: "text", value: P.term, placeholder: "輸入型號片段，包含未建成規格卡的產品" });
    const res = h("div");
    const redraw = () => {
      const t = P.term.trim().toUpperCase();
      if (t) {
        const hits = Object.entries(DOCS).filter(([k]) => series.includes(k)).flatMap(([k, d]) => d.index.map((line, i) => [k, i + 1, line]).filter(([, , line]) => line.includes(t)));
        if (!hits.length) { res.replaceChildren(note("索引無命中，請縮短關鍵字或直接選擇型錄翻頁。")); return; }
        if (P.hit >= hits.length) P.hit = 0;
        const sel = h("select", {}, hits.map(([k, p], i) => h("option", { value: i, selected: i === P.hit }, `${k}　·　p.${p}`)));
        sel.addEventListener("change", () => { P.hit = +sel.value; redraw(); });
        const [k, p] = hits[P.hit];
        res.replaceChildren(h("label.field", {}, h("span", {}, "所在頁面"), sel), h("p.muted", {}, "頁面索引只作查找。3AM 由 OCR 建索引，請以原頁為準。"), manual(k, p));
        return;
      }
      const doc = series.includes(P.libdoc) ? P.libdoc : series[0];
      const parts = [];
      if (series.length > 1) parts.push(pills(series, doc, (v) => { P.libdoc = v || doc; P.topic = null; redraw(); }));
      const topics = DIRECTORY[doc] || {};
      if (web(doc)) {
        const names = Object.keys(topics), cur = names.includes(P.topic) ? P.topic : names[0];
        const sel = h("select", {}, names.map((n) => h("option", { selected: n === cur }, n)));
        sel.addEventListener("change", () => { P.topic = sel.value; redraw(); });
        parts.push(h("label.field", {}, h("span", {}, "官網系列"), sel), manual(doc, topics[cur]));
      } else {
        if (Object.keys(topics).length) parts.push(h("p.muted", {}, "依產品翻閱原廠頁"), pills(Object.keys(topics), P.topic, (v) => { P.topic = v; redraw(); }));
        parts.push(manual(doc, topics[P.topic] || 1));
      }
      res.replaceChildren(...parts);
    };
    term.addEventListener("change", () => { P.term = term.value; P.hit = 0; redraw(); });
    redraw();
    out.push(h("label.field", {}, h("span", {}, "全文型號索引"), term), res);
    return out;
  }

  // ── 型號比較
  function comparison() {
    const all = S.get("compare", []);
    const selected = all.filter((m) => m in pool).slice(0, 4);
    const res = h("div");
    const add = h("select", {}, h("option", { value: "" }, "＋ 加入型號…"), Object.keys(pool).filter((m) => !selected.includes(m)).map((m) => h("option", { value: m }, m)));
    add.addEventListener("change", () => {
      if (!add.value) return;
      if (selected.length >= 4) { alert("最多比較四項，請先移除一項。"); return; }
      S.set("compare", [...all, add.value]); draw();
    });
    const chips = h("div.pills", {}, selected.map((m) => h("button.pill-btn.on", { type: "button", title: "移除", onclick: () => { S.set("compare", all.filter((x) => x !== m)); draw(); } }, m + " ✕")));
    if (selected.length) {
      const fields = Object.fromEntries(selected.map((m) => [m, { 出處: cite(pool[m]), 分類: section(pool[m]), ...specs(ITEMS[m]) }]));
      const keys = [...new Set(Object.values(fields).flatMap((d) => Object.keys(d)))];
      res.append(dataTable(keys.map((k) => ({ 規格: k, ...Object.fromEntries(selected.map((m) => [m, fields[m][k] ?? "—"])) }))),
        h("div.btnrow", {}, selected.filter((m) => ITEMS[m].group in PIN).map((m) => btn("帶入 " + m, () => useItem(m)))));
    } else res.append(note("可從規格頁加入比較，或直接在上方選擇型號。"));
    return [h("div.field", {}, h("span", {}, "比較清單 · 最多四項"), chips, add), res];
  }

  // ── 產品規格
  function choose(k) { Object.assign(P, { section: k, query: "", fav: false, facet: null, selected: null, offset: 0 }); draw(); }

  function catalog() {
    const out = [];
    const current = P.section;
    if (route in HEADINGS) {
      const counts = { 全部: Object.keys(pool).length };
      for (const v of Object.values(pool)) counts[section(v)] = (counts[section(v)] || 0) + 1;
      const labels = ["全部", ...HEADINGS[route]];
      if (route === "readers") labels.push("F430 型錄"); else if (route in FAMILIES) labels.push("型錄目錄");
      const cols = labels.length > 6 ? 4 : labels.length;
      out.push(h("div.shelfbtns", { style: `grid-template-columns:repeat(${cols},minmax(0,1fr))` }, labels.map((k) => h("button.btn" + (k === current ? ".primary" : ""), { type: "button", onclick: () => choose(k) },
        msym(k === "型錄目錄" ? "menu_book" : SECTION_ICONS[k]), h("span", {}, k, ...(counts[k] ? ["　", h("strong", {}, String(counts[k]))] : []))))));
      if (current === "型錄目錄") {
        const docs = FAMILIES[route], doc = docs.includes(P.libdoc) ? P.libdoc : docs[0], topics = DIRECTORY[doc];
        if (docs.length > 1) out.push(pills(docs, doc, (v) => { P.libdoc = v || doc; draw(); }));
        out.push(h("p.muted", {}, web(doc) ? "依系列開啟官網產品頁" : "依品項開啟原廠頁面，包含尚未建立規格卡的產品"),
          pills(Object.keys(topics), P.topic, (v) => { P.topic = v; draw(); }), manual(doc, topics[P.topic] ?? Object.values(topics)[0]));
        return out;
      }
      if (current === "F430 型錄") { out.push(manual("F430", 1)); return out; }
    }
    const fav = favorites();
    const q = h("input", { type: "search", value: P.query, placeholder: "搜尋 " + current + "　例如 " + (EXAMPLES[route] || "FH-5552、IO 線、IMX250") });
    q.addEventListener("change", () => { P.query = q.value; draw(); });
    const star = h("input", { type: "checkbox", checked: P.fav });
    star.addEventListener("change", () => { P.fav = star.checked; draw(); });
    out.push(h("div.searchbar", {}, q, h("label.check", {}, star, "只看收藏"), btn("清除", () => choose("全部"))));
    let group = Object.entries(pool).filter(([, v]) => current === "全部" || section(v) === current);
    if (current !== "全部") {
      const facets = [...new Set(group.map(([, v]) => facet(v)).filter(Boolean))].sort((a, b) => cmpKey(facetKey(a), facetKey(b)));
      if (facets.length > 1 && facets.length <= 10) out.push(pills(facets, P.facet, (v) => { P.facet = v; draw(); }));
      else P.facet = null;
    }
    if (route === "cameras") {
      const F = P.cam, fields = [["group", "類型"], ["bus", "介面"], ["color", "色彩"], ["shutter", "快門"]];
      const box = h("details", { open: Object.values(F).some((v) => v && v !== "不限") || null }, h("summary", {}, "依相機規格選型"));
      const selects = fields.map(([f, label]) => {
        const vals = ["不限", ...[...new Set(Object.values(pool).map((v) => v[f]).filter(Boolean))].sort()];
        const s = h("select", {}, vals.map((v) => h("option", { selected: v === F[f] }, v)));
        s.addEventListener("change", () => { F[f] = s.value; P.cam = F; draw(); });
        return h("label.field", {}, h("span", {}, label), s);
      });
      const numIn = (f, label) => { const i = h("input", { type: "number", min: 0, step: 1, value: F[f] }); i.addEventListener("change", () => { F[f] = Math.max(0, +i.value || 0); P.cam = F; draw(); }); return h("label.field", {}, h("span", {}, label), i); };
      box.append(btn("重設相機篩選", () => { P.cam = { group: "不限", bus: "不限", color: "不限", shutter: "不限", mp: 0, fps: 0 }; draw(); }), h("div.fcols.n4", {}, selects), h("div.fcols.n2", {}, numIn("mp", "最低畫素 MP（面掃）"), numIn("fps", "最低幀率 fps")));
      out.push(box);
      for (const [f] of fields) if (F[f] !== "不限") group = group.filter(([, v]) => v[f] === F[f]);
      group = group.filter(([, v]) => (!F.mp || (v.x || 0) * (v.y || 0) >= F.mp * 1e6) && (!F.fps || (v.fps || 0) >= F.fps));
    }
    const query = P.query.trim();
    let results = group.filter(([m, v]) => (!P.fav || fav.has(m)) && (!P.facet || facet(v) === P.facet) && matches(v, query)).map(([m]) => m);
    if (query) {
      const cq = compact(query), key = (m) => [compact(m) !== cq, !compact(m).startsWith(cq)];
      results = results.map((m, i) => [key(m), i, m]).sort((a, b) => cmpKey(a[0], b[0]) || a[1] - b[1]).map((x) => x[2]);
    }
    if (!results.length) {
      out.push(note("目前條件查無型號。可按「清除」回到全部，或切換至「原廠資料」翻閱型錄。"));
      if (query && !P.fav) {
        const cq = compact(query);
        const hits = series.flatMap((k) => DOCS[k].index.map((line, i) => [k, i + 1, line])).filter(([, , line]) => cq && compact(line).includes(cq));
        if (hits.length) {
          if (P.hit >= hits.length) P.hit = 0;
          out.push(h("p.muted", {}, "以下是原廠頁面索引命中，含未建成規格卡的型號。3AM 的文字辨識結果需核對原頁。"),
            pills(hits.map((_, i) => i), P.hit, (v) => { P.hit = v ?? P.hit; draw(); }, (i) => `${hits[i][0]} · p.${hits[i][1]}`), manual(hits[P.hit][0], hits[P.hit][1]));
        }
      }
      return out;
    }
    const search = JSON.stringify([current, P.facet, query, P.fav]);
    if (P.last !== search) { P.offset = 0; P.last = search; }
    if (P.offset >= results.length) P.offset = 0;
    const chunk = results.slice(P.offset, P.offset + SIZE);
    const model = chunk.includes(P.selected) ? P.selected : chunk[0];
    const move = (start) => { P.offset = start; P.selected = null; draw(); };
    const listing = h("div.listing", {},
      h("div.listhead", {}, h("span", {}, h("b", {}, current), `　${P.offset + 1}–${P.offset + chunk.length} / ${results.length}`),
        btn("‹", () => move(Math.max(0, P.offset - SIZE)), { disabled: P.offset === 0, title: "上一頁" }),
        btn("›", () => move(P.offset + SIZE), { disabled: P.offset + SIZE >= results.length, title: "下一頁" })),
      h("div.rows", {}, chunk.map((m) => h("button.rowbtn" + (m === model ? ".on" : ""), { type: "button", onclick: () => { P.selected = m; draw(); } },
        fav.has(m) ? "★ " : "", h("strong", {}, m), "　" + (route === "products" ? pool[m].doc + " · " : "") + brief(pool[m])))));
    out.push(h("div.catgrid", {}, listing, details(model, fav)));
    const item = pool[model];
    if (item.group in PIN && !["內建", "自動對焦"].includes(item.mount) && item.group !== "控制器") out.push(accessories(model, item));
    if (!web(item.doc)) {
      const show = P.showPdf === model ? true : P.showPdf === "!" + model ? false : item.group === "原頁查型";
      const t = h("input", { type: "checkbox", checked: show });
      const box = h("div", {}, show ? manual(item.doc, item.page) : null);
      t.addEventListener("change", () => { P.showPdf = (t.checked ? "" : "!") + model; box.replaceChildren(...(t.checked ? [manual(item.doc, item.page)] : [])); });
      out.push(h("label.toggle", {}, t, "查看原廠規格頁"), box);
    }
    return out;
  }

  function details(model, fav) {
    const item = pool[model], doc = item.doc, status = sourceStatus(doc);
    const card = h("div.card.detail", {}, h("div.cat-eyebrow", {}, `${section(item)}　/　${cite(item)}`), h("div.cat-name", {}, model));
    if (!trusted(doc)) card.append(note(status + "，目前規格為建檔時的版本。", "warn"));
    const photo = IMAGES.photos[model];
    if (photo) card.append(h("img.photo", { src: "assets/photos/" + photo, alt: model + " 外觀", onclick: (e) => zoomImage(e.target.src) }));
    card.append(h("div.cat-spec", {}, Object.entries(specs(item)).flatMap(([k, v]) => [h("div", {}, k), h("div", {}, v)])));
    if (item.group === "原頁查型") card.append(h("p.muted", {}, "此型號可查原頁和加入 BOM，未參與自動選型。"));
    else if (["特殊鏡頭", "SWIR 鏡頭"].includes(item.group)) card.append(h("p.muted", {}, "倍率與 WD 連動、專用波段或特殊用途，未參與自動選型，請依原廠資料設定後以固定倍率試算。"));
    if (web(doc)) card.append(h("a.btn.wide", { href: link(item), target: "_blank", rel: "noopener" }, msym("open_in_new"), "官網產品頁"));
    if (item.group in PIN) {
      const tool = { camera: doc !== "SENTECH" ? "hardware" : "optics", lens: "optics", light: "lighting", driver: "lighting", controller: "hardware" }[PIN[item.group]];
      card.append(h("div.fcols.n2", {}, btn(route === "readers" ? "帶入條碼評估" : "帶入方案評估", () => (route === "readers" ? startReader(model) : useItem(model)), { primary: true }),
        btn(TITLES[tool], () => startTool(tool, model))));
    }
    const available = Object.values(PLATFORMS).flatMap((fam) => Object.entries(fam).filter(([, make]) => make().some((s) => model in s.pool())).map(([p]) => p));
    if (available.length) {
      if (!available.includes(P.platform)) P.platform = available[0];
      const sel = available.length > 1 ? h("select", {}, available.map((p) => h("option", { selected: p === P.platform }, p))) : null;
      sel?.addEventListener("change", () => { P.platform = sel.value; });
      card.append(...(sel ? [h("label.field", {}, h("span", {}, "搭配平台"), sel)] : []), btn("繼續搭配選型 →", () => startGuide(P.platform.split(" ")[0], { [model]: 1 })));
    }
    const project = S.get("mv_project");
    if (!project) card.append(btn("直接建立單品 BOM", () => {
      const single = guideDraft(null, [row(section(item), model, 1, cite(item))], [], null);
      single.q.name = "單品採購 · " + model;
      changeProject(single);
    }));
    else {
      const exists = project.bom.some((r) => r["型號"] === model);
      card.append(btn(exists ? "已在目前 BOM" : "加入目前專案 BOM", () => {
        project.bom.push(row(section(item), model, 1, cite(item) + " · 手動選配，需複核相容性"));
        S.set("mv_project", project); S.set("mv_edit", S.get("mv_edit", 0) + 1); draw();
      }, { disabled: exists }));
    }
    const selected = S.get("compare", []);
    card.append(h("div.fcols.n2", {}, btn(fav.has(model) ? "取消收藏" : "☆ 收藏", () => { favorite(model, !fav.has(model)); draw(); }),
      btn(selected.includes(model) ? "移出比較" : "加入比較", () => {
        if (selected.includes(model)) S.set("compare", selected.filter((m) => m !== model));
        else if (selected.filter((m) => m in pool).length < 4) S.set("compare", [...selected, model]);
        else alert("最多比較四項，請先從比較清單移除一項。");
        draw();
      })));
    if (model in TABLES.wd) {
      const rows = Object.fromEntries(Object.entries(TABLES.wd[model]).map(([k, v]) => [k, [0, ...v]]));
      Object.assign(rows, TABLES.extensions[model] || {});
      card.append(h("details", {}, h("summary", {}, `原廠視野表 · ${lensFormat(model)} · p.${TABLES.lens_page[model]}`),
        dataTable(Object.entries(rows).map(([k, [e, m, x, y]]) => ({ "WD mm": parseInt(k, 10), "接圈 mm": e, 倍率: m, "寬 mm": x, "高 mm": y })))));
    }
    return card;
  }

  function accessories(model, item) {
    const box = h("details", {}, h("summary", {}, "適用配件與搭配"));
    if (CAM_GROUPS.includes(item.group)) {
      if (P.lensWd == null) P.lensWd = request().wd;
      const wdIn = h("input", { type: "number", min: 1, step: 1, value: P.lensWd });
      const res = h("div");
      const redraw = () => {
        const valid = options(LENSES).filter((k) => !lensChecks(item, ITEMS[k], P.lensWd).length);
        if (!valid.length) { res.replaceChildren(note("目前鏡頭庫沒有符合的項目。", "warn")); return; }
        if (!valid.includes(P.lensPick)) P.lensPick = valid[0];
        const sel = h("select", {}, valid.map((k) => h("option", { selected: k === P.lensPick }, k)));
        sel.addEventListener("change", () => { P.lensPick = sel.value; });
        res.replaceChildren(h("label.field", {}, h("span", {}, "鏡頭候選"), sel), btn("相機與鏡頭一起帶入", () => { Object.assign(request(), { lens: P.lensPick, wd: P.lensWd }); S.save(); useItem(model); }));
      };
      wdIn.addEventListener("change", () => { if (+wdIn.value >= 1) { P.lensWd = +wdIn.value; redraw(); } });
      redraw();
      box.append(h("label.field", {}, h("span", {}, "工作距離 mm"), wdIn), h("p.muted", {}, "初篩接口、像圈及對焦距離，含有接圈數據的組合。特定機構與光學品質須另驗證。"), res);
    }
    if (item.ctrl) box.append(h("p", {}, h("b", {}, "配對調光器　"), driverOptions(item).join("、")));
    if (item.group === "調光器") box.append(h("p", {}, h("b", {}, "直接配對的光源　"),
      Object.entries(ITEMS).filter(([, v]) => v.ctrl && driverOptions(v).includes(model)).map(([m]) => m).join("、") || "請依通道數核對 p.55–56"));
    if (LENSES.includes(item.group)) {
      const wd = "fixedwd" in item ? item.fixedwd : Math.max(item.minwd ?? 0, request().wd);
      const found = options(CAM_GROUPS).filter((k) => !lensChecks(ITEMS[k], item, wd).length && ITEMS[k].pitch);
      if (found.length) {
        if (!found.includes(P.camPick)) P.camPick = found[0];
        const sel = h("select", {}, found.map((k) => h("option", { value: k, selected: k === P.camPick }, `${k}　·　${familyOf(ITEMS[k])}`)));
        sel.addEventListener("change", () => { P.camPick = sel.value; });
        box.append(h("label.field", {}, h("span", {}, "接口與像圈符合的相機"), sel), btn("帶入搭配及參考 WD", () => { Object.assign(request(), { lens: model, wd: Number(wd) }); S.save(); useItem(P.camPick); }));
      }
    }
    return box;
  }

  draw();
}

function cmpKey(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = typeof a[i] === "boolean" ? +a[i] : a[i], y = typeof b[i] === "boolean" ? +b[i] : b[i];
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return a.length - b.length;
}
