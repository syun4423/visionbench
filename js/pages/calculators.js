// 公式計算器（對應 Python views/calculators.py ＋ mvtk/ui.py render_formula_tool）
import { h, hashOf } from "../core/dom.js";
import { tex, withMath } from "../core/math.js";
import { markdown } from "../core/markdown.js";
import { ValueError } from "../core/py.js";
import { FORMULAS, defaults } from "../formulas/index.js";
import { formulaFigure } from "../figures/index.js";
import META from "../data/meta.js";
import SYMBOLS from "../data/symbols.js";
import GLOSSARY from "../data/glossary.js";
import { figure, lineChart, msym, outRows, pageHeader, section, worst } from "../ui/common.js";
import { helpIcon, numberBox } from "../ui/form.js";

const { domains: DOMAINS, domain_icon: DOMAIN_ICON, must: MUST, short: SHORT, cat_icon: CAT_ICON } = META;
const TERMS = Object.fromEntries(GLOSSARY.terms.map((t) => [t.id, t]));
const LIST = Object.values(FORMULAS);
const catName = (c) => c.split(". ").slice(-1)[0];
const domainOf = (cat) => Object.keys(DOMAINS).find((d) => DOMAINS[d].includes(cat));
const shortName = (id) => SHORT[id] || FORMULAS[id].title;

const RULE = "req_pixels_defect accuracy_rule ai_samples ai_label_cost z_repeat_tol".split(" ");
const APPROX = "dof f_for_dof camera_count ls_cameras bandwidth_area bandwidth_line transfer_time cycle_time storage ai_throughput ai_compute ai_validation_n tri_z_range tri_z_res rolling_shutter pointcloud_size grr".split(" ");
const THEORY = "focal_length fov_from_f extension_tube nyquist airy exposure_equiv inverse_square stereo_depth occlusion sl_patterns fov_angle tof_range".split(" ");

// 頁面狀態（等同 Streamlit session_state）：切換公式後回來，輸入值仍保留
const S = { dom: Object.keys(DOMAINS)[0], cat: {}, fid: {}, q: "", hit: null, tab: 0, vals: {} };

// ---------------------------------------------------------------- 符號
const GREEK = { "\\lambda": "λ", "\\theta": "θ", "\\sigma": "σ", "\\Delta": "Δ", "\\varphi": "φ", "\\phi": "φ", "\\alpha": "α", "\\mu": "μ", "\\eta": "η", "\\%": "%" };
function plainSymbol(sym) {
  for (const [k, g] of Object.entries(GREEK)) sym = sym.split(k).join(g);
  return sym.replace(/\\text/g, "").replace(/[{}\\]/g, "").trim();
}
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 欄位名稱：把符號放前面，並拿掉名稱裡重複的純文字符號（同 Python symbol_label） */
function symbolLabel(label, sym) {
  if (!sym) return [label];
  const plain = plainSymbol(sym);
  for (const tok of [...new Set([plain, plain.replace(/ /g, ""), plain.split("_")[0]])]) {
    let next = label.replace(new RegExp("(?: |(?<=）))" + reEsc(tok) + "(?=$|（| )"), "");
    if (next === label && label.startsWith(tok + "：")) next = label.slice(tok.length + 1);
    if (next !== label) { label = next; break; }
  }
  return [tex(sym), "　" + label.trim()];
}
function inputSymbol(fid, key) {
  for (const [sym, , , k] of SYMBOLS[fid]?.rows || []) {
    const keys = typeof k === "string" ? [k] : k || [];
    if (sym && keys.includes(key)) return sym;
  }
  return "";
}
function symbolTable(f) {
  const s = SYMBOLS[f.id];
  if (!s) return null;
  const labels = Object.fromEntries(f.inputs.map((v) => [v.key, v.label]));
  return h("div", {},
    h("p", {}, h("strong", {}, "怎麼讀這個公式"), "　", ...withMath(s.reading)),
    h("table.sym", {}, h("thead", {}, h("tr", {}, ["符號", "意義", "單位", "對應"].map((c) => h("th", {}, c)))),
      h("tbody", {}, s.rows.map(([sym, meaning, unit, k]) => {
        const keys = typeof k === "string" ? [k] : k || [];
        const where = keys.length ? "✏️ 輸入：" + keys.map((x) => `「${labels[x]}」`).join("、") : "🔢 計算結果";
        return h("tr", {}, h("td", {}, sym ? tex(sym) : "（公式外）"), h("td", {}, ...withMath(meaning)), h("td", {}, unit || "—"), h("td", {}, where));
      }))));
}
const equations = (f, row = false) => h(`div.eqs${row ? ".row" : ""}`, {}, f.latex.map((e) => tex(e, true)));

// ---------------------------------------------------------------- 輸入
function initVals(f, prefill = {}) {
  const vals = { ...defaults(f), ...(S.vals[f.id] || {}) };
  for (const v of f.inputs) {
    if (!(v.key in prefill)) continue;
    const raw = prefill[v.key];
    if (v.kind === "select") { const hit = v.options.find(([l]) => l === raw); if (hit) vals[v.key] = hit[1]; continue; }
    if (v.kind === "text") { vals[v.key] = String(raw); continue; }
    let x = Number(raw);
    if (!Number.isFinite(x)) continue;
    if (v.kind === "int") x = Math.trunc(x);
    if ((v.min != null && x < v.min) || (v.max != null && x > v.max)) continue;
    vals[v.key] = x;
  }
  S.vals[f.id] = vals;
  return vals;
}

function field(f, v, vals, onChange) {
  const label = h("span", {}, ...symbolLabel(v.label, inputSymbol(f.id, v.key)), v.unit && v.kind !== "select" ? `（${v.unit}）` : "", helpIcon(v.help));
  let input;
  if (v.kind === "select") {
    input = h("select", {}, v.options.map(([l, val]) => h("option", { value: l, selected: val === vals[v.key] }, l)));
    input.addEventListener("change", () => onChange(v.key, v.options.find(([l]) => l === input.value)[1], true));
  } else if (v.kind === "text") {
    input = h("textarea", {}, String(vals[v.key] ?? ""));
    input.addEventListener("input", () => onChange(v.key, input.value, true));
  } else {
    return numberBox(v.label, () => vals[v.key], (x) => onChange(v.key, x, true), {
      int: v.kind === "int", fmt: v.kind === "int" ? "%d" : v.fmt, step: v.step || (v.kind === "int" ? 1 : 0.01), min: v.min ?? undefined, max: v.max ?? undefined,
      labelEl: label, invalid: (x) => onChange(v.key, x, false) });
  }
  return h("label.field", {}, label, input);
}

// ---------------------------------------------------------------- 公式工具
function formulaTool(f, prefill) {
  const vals = initVals(f, prefill);
  const invalid = new Set();
  const symT = () => symbolTable(f);
  const figBox = h("div"), resBox = h("div.card"), chartBox = h("div");
  const teachFig = h("div", { style: "display:flex;flex-direction:column;gap:14px" });

  function update() {
    const fig = invalid.size ? null : formulaFigure(f.id, vals);
    figBox.replaceChildren(fig ? h("div.card", {}, section("圖解（隨輸入數值變化）"), figure(fig)) : "");
    const related = f.terms.map(id => TERMS[id]).find(t => t?.fig && t.fig !== fig);
    teachFig.replaceChildren(
      ...[fig && h("div.card", {}, section("圖解（跟著「計算」頁的輸入變化）"), figure(fig)),
        related && h("div.card", {}, section(`另一個例子 · ${related.zh}`), figure(related.fig, "sm"))].filter(Boolean));
    let outs = null;
    resBox.replaceChildren();
    if (invalid.size) resBox.append(section("結果"), h("div.note.warn", {}, "請先修正標示紅色的輸入欄位。"));
    else {
      try { outs = f.compute({ ...vals }); }
      catch (e) { resBox.append(section("結果"), h("div.note.err", {}, "無法計算：" + (e instanceof ValueError ? e.message : "輸入值不合理"))); }
      if(f.id==="repeatability"&&vals.data===defaults(f).data)resBox.append(h("div.note",{},"預填資料僅供練習。請貼入同一工件的重拍讀值。"));
      if (outs) resBox.append(section("結果", worst(outs)), outRows(outs));
    }
    chartBox.replaceChildren();
    if (f.chart && outs) {
      try { const c = f.chart({ ...vals }); chartBox.append(h("div.card", {}, section(c.title), lineChart(c))); }
      catch { chartBox.append(h("p.muted", {}, "圖表無法顯示")); }
    }
    // 網址帶上目前公式與輸入值，可直接分享或加書籤
    const params = { fid: f.id };
    for (const v of f.inputs) if (v.kind !== "text" && vals[v.key] !== defaults(f)[v.key])
      params[v.key] = v.kind === "select" ? v.options.find(([, x]) => x === vals[v.key])?.[0] : vals[v.key];
    history.replaceState(null, "", hashOf("calculators", params));
  }
  const onChange = (k, x, ok) => { if (ok) { invalid.delete(k); vals[k] = x; } else invalid.add(k); update(); };

  const inputs = h("div.card", {}, section("輸入"), f.inputs.map((v) => field(f, v, vals, onChange)));
  const calc = h("div", {},
    h("div.card", {}, equations(f), SYMBOLS[f.id] ? h("details.sym", { open: true }, h("summary", {}, "📖 符號說明：每個符號代表什麼、對應哪個輸入欄位"), symT()) : null),
    h("div.calc", {}, h("div", {}, inputs), h("div", {}, figBox, resBox, chartBox)));

  // 公式教學：範例值固定，圖解隨計算頁更新。
  const teach = h("div.teach", {},
    h("div", {}, markdown(f.teach), section("參數怎麼填？"),
      h("p.muted", {}, "下方數字是範例值。做自己的案件時，請換成圖面、設備規格或測試紀錄中的數字。"),
      markdown(f.parameters),
      SYMBOLS[f.id] ? h("details.sym", {}, h("summary", {}, "對照公式、符號與單位"), equations(f), symT()) : null,
      f.details ? h("details.sym", {}, h("summary", {}, "進一步了解原理與使用限制"), markdown(f.details)) : null),
    teachFig);
  const example = h("div", {},
    h("p.muted", {}, "這是固定範例。修改「計算」頁的數字，不會改變這裡的答案。"),
    markdown(f.example),
    h("div.card", {}, section("對照公式"), equations(f, true)),
    h("div.section", { style: "margin-top:14px" }, "範例數字從哪裡來？"), markdown(f.parameters),
    SYMBOLS[f.id] ? h("details.sym", {}, h("summary", {}, "查看符號與單位"), symT()) : null);
  const terms = h("div", { style: "display:flex;flex-direction:column;gap:12px" },
    f.terms.length ? f.terms.map((id) => TERMS[id]).filter(Boolean).map((t) => h("div.card", {},
      h("div.term-h", {}, t.zh), h("div.term-sub", {}, `${t.en}　／　${t.ja}`), h("p", { style: "margin:4px 0" }, t.d), figure(t.fig, "sm"))) : h("p", {}, "（無）"));

  const panes = [calc, teach, example, terms];
  const names = ["🧮 計算", "📖 公式教學", "💡 計算範例", "📚 相關名詞"];
  const body = h("div");
  const tabs = h("div.tabs", { role: "tablist" }, names.map((n, i) => h("button", {
    role: "tab", "aria-selected": String(i === S.tab), onclick: () => {
      S.tab = i; body.replaceChildren(panes[i]);
      tabs.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-selected", String(j === i)));
    },
  }, n)));
  body.append(panes[S.tab]);
  update();
  return h("div", {}, h("div.ftitle", {}, f.title), h("div.fsub", {}, `EN　${f.title_en}　｜　JA　${f.title_ja}`), tabs, body);
}

function kindNote(id) {
  if (id === "accuracy_rule") return h("div.note", {}, "選型初估 ・ 先用視野和像素數估算取樣間距。架機後，請到「重複性實測」用同一工件的多次讀值驗證。");
  if (RULE.includes(id)) return h("div.note", {}, "經驗法則 ・ 門檻用於初估，需以實際樣本和驗收標準確認。");
  if (APPROX.includes(id)) return h("div.note", {}, "近似估算 ・ 結果取決於下方模型假設，請用現場條件驗證。");
  if (THEORY.includes(id)) return h("div.note", {}, "理論公式 ・ 依理想模型計算，選型請核對實際設備規格。");
  return h("p.muted", {}, "定義與換算 ・ 請核對變數定義、輸入單位及取樣條件。");
}

// ---------------------------------------------------------------- 頁面
export function render(app, params = {}) {
  let prefill = {};
  // 公式代號用 fid（輸入欄位也可能叫 f，如焦距）；舊連結 ?f=公式代號 仍相容
  const legacy = !("fid" in params) && params.f in FORMULAS;
  if (params.fid in FORMULAS || legacy) {
    const { fid, ...rest } = params, target = legacy ? params.f : fid;
    if (legacy) delete rest.f;
    prefill = rest;
    const cat = FORMULAS[target].category, dom = domainOf(cat);
    Object.assign(S, { dom, q: "" });
    S.cat[dom] = cat; S.fid[cat] = target;
  }
  const pick = (id) => { const cat = FORMULAS[id].category; S.dom = domainOf(cat); S.cat[S.dom] = cat; S.fid[cat] = id; S.q = ""; draw(); };

  const search = h("input.search", { type: "search", value: S.q, placeholder: "輸入關鍵字搜尋全部領域，或直接用下方選單", "aria-label": "搜尋公式" });
  const area = h("div");
  search.addEventListener("input", () => { S.q = search.value; S.hit = null; draw(); });

  app.replaceChildren(
    ...pageHeader("學習中心 › 公式計算器", "🧮 公式計算器", "① 選領域 → ② 選分類 → ③ 選公式，輸入數值即時計算；每個公式都附圖解、教學與範例。"),
    h("a.quicklink", { href: "#/quick" }, msym("bolt"), "想一次估完整個案件？改用「實務速算」：一個畫面算 10 步，焦距簡化版與完整版並列"),
    h("div.starter", {}, h("div.starter-h", {}, h("strong", {}, `⭐ 新手必會 ${MUST.length} 個公式`), h("span", {}, "看完「新手入門」後，先練熟這幾個")),
      h("div.starter-btns", {}, MUST.map((id) => h("button", { type: "button", onclick: () => pick(id) }, SHORT[id] || id)))),
    h("div.label", {}, "🔎 搜尋公式（例如：景深、行頻、雙目、切圖）"), search, area);

  function chips(items, current, fmt, onPick, label) {
    return [h("div.label", {}, label), h("div.chips", { role: "group", "aria-label": label },
      items.map((it) => h("button.chip", { type: "button", "aria-pressed": String(it === current), onclick: () => onPick(it) }, fmt(it))))];
  }

  function draw() {
    let id;
    const parts = [];
    const q = S.q.trim().toLowerCase();
    if (q) {
      const hits = LIST.filter((f) => (f.title + f.title_en + f.title_ja + (SHORT[f.id] || "") + f.teach + f.details + f.parameters).toLowerCase().includes(q));
      if (!hits.length) { area.replaceChildren(h("div.note", {}, "找不到符合的公式，請換個關鍵字。")); return; }
      id = hits.some((f) => f.id === S.hit) ? S.hit : hits[0].id;
      parts.push(...chips(hits.map((f) => f.id), id, (i) => `${CAT_ICON[FORMULAS[i].category]} ${shortName(i)}`, (i) => { S.hit = i; draw(); }, `搜尋結果（${hits.length}）`));
    } else {
      const doms = Object.keys(DOMAINS);
      const count = (d) => DOMAINS[d].reduce((n, c) => n + LIST.filter((f) => f.category === c).length, 0);
      parts.push(h("div.label", {}, "① 領域"), h("div.seg", { role: "group", "aria-label": "領域" },
        doms.map((d) => h("button", { type: "button", "aria-pressed": String(d === S.dom), onclick: () => { S.dom = d; draw(); } }, `${DOMAIN_ICON[d]} ${d}（${count(d)}）`))));
      const cats = DOMAINS[S.dom];
      if (!cats.includes(S.cat[S.dom])) S.cat[S.dom] = cats[0];
      const cat = S.cat[S.dom];
      parts.push(...chips(cats, cat, (c) => `${CAT_ICON[c]} ${catName(c)}`, (c) => { S.cat[S.dom] = c; draw(); }, "② 分類"));
      const ids = LIST.filter((f) => f.category === cat).map((f) => f.id);
      if (!ids.includes(S.fid[cat])) S.fid[cat] = ids[0];
      id = S.fid[cat];
      parts.push(...chips(ids, id, shortName, (i) => { S.fid[cat] = i; draw(); }, "③ 公式"));
    }
    const f = FORMULAS[id], d = domainOf(f.category);
    parts.push(h("div.crumb", { style: "margin-top:14px" }, `目前位置：${DOMAIN_ICON[d]} ${d}　›　${CAT_ICON[f.category]} ${catName(f.category)}　›　`, h("b", {}, shortName(id))),
      h("hr.hr"), kindNote(id), formulaTool(f, prefill));
    prefill = {};
    area.replaceChildren(...parts);
  }
  draw();
}
