// 名詞字典（對應 Python views/glossary.py）
import { helpIcon } from "../ui/form.js";
import { h, hashOf } from "../core/dom.js";
import GLOSSARY from "../data/glossary.js";
import META from "../data/meta.js";
import { figure, pageHeader } from "../ui/common.js";

const { domains: DOMAINS, levels: LEVELS, level_icon: LEVEL_ICON, terms: LIST } = GLOSSARY;
const TERMS = Object.fromEntries(LIST.map((t) => [t.id, t]));
const { domain_icon: DOMAIN_ICON, short: SHORT } = META;
const CAT_ICON = { "相機與感測器": "📷", "介面與觸發": "🔌", "鏡頭與光學": "🔍", "光源與打光": "💡", "影像處理": "🖼️", "量測與校正": "📐",
  "品質與驗收": "✅", "系統與專案": "⏱️", "3D 成像原理": "📐", "3D 感測器與系統": "🧊", "點雲與 3D 處理": "☁️",
  "AI 任務與模型": "🧠", "資料集與標註": "🗂️", "訓練與評估": "📊", "部署與推論": "⚡" };
const ALL = "全部";
const STARTER = Object.fromEntries("fov resolution pixel_size pixel_resolution working_distance focal_length magnification f_number dof exposure frame_rate takt_time".split(" ")
  .map((id, i) => [id, "視野 相機解析度 像素尺寸 物方解析度 工作距離 焦距 光學倍率 光圈 景深 曝光 幀率 節拍".split(" ")[i]]));
const COUNTS = Object.fromEntries(Object.values(DOMAINS).flat().map((c) => [c, LIST.filter((t) => t.cat === c).length]));

const S = { focus: null, q: "", level: ALL, view: "卡片", onlyFig: false, dom: Object.keys(DOMAINS)[0], cat: {} };

export function render(app, params = {}) {
  if (params.term in TERMS) S.focus = params.term;
  const setFocus = (id) => { S.focus = id; history.replaceState(null, "", hashOf("glossary", id ? { term: id } : {})); draw(); window.scrollTo({ top: 0, behavior: "smooth" }); };

  function card(t, showTag, isFocus = false) {
    const formulaLinks = (t.f || []).slice(0, 3).map((fid) => h("a.btn.link", { href: hashOf("calculators", { f: fid }) }, "🧮 " + (SHORT[fid] || fid)));
    return h(`div.card.term${isFocus ? ".focus" : ""}`, {},
      h("div.term-h", {}, t.zh), h("div.term-sub", {}, `🇬🇧 ${t.en}　　🇯🇵 ${t.ja}`),
      h("span.tag", {}, `${LEVEL_ICON[t.level]} ${t.level}`), showTag ? h("span.tag", {}, `${t.domain} › ${t.cat}`) : null,
      h("div", { style: "margin-top:6px" }, t.d), t.tip ? h("div.term-tip", {}, "💡 " + t.tip) : null,
      figure(t.fig, "sm"),
      h("div.acts", {}, isFocus ? null : h("button.btn.link", { type: "button", onclick: () => setFocus(t.id) }, "查看相關名詞"), formulaLinks));
  }

  const top = h("div"), list = h("div");
  const search = h("input.search", { type: "search", value: S.q, placeholder: "例如：景深、telecentric、被写界深度", "aria-label": "搜尋名詞" });
  search.addEventListener("input", () => { S.q = search.value; drawList(); });
  const seg = (items, cur, onPick, label, fmt = (x) => x, help = "") => h("div", {}, h("div.label", { style: "display:flex;align-items:center;gap:6px" }, label, helpIcon(help)),
    h("div.seg", { role: "group", "aria-label": label }, items.map((it) => h("button", { type: "button", "aria-pressed": String(it === cur()), onclick: (e) => {
      onPick(it); e.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === e.currentTarget))); drawList();
    } }, fmt(it)))));
  const figToggle = h("input", { type: "checkbox", checked: S.onlyFig });
  figToggle.addEventListener("change", () => { S.onlyFig = figToggle.checked; drawList(); });

  app.replaceChildren(
    ...pageHeader("學習中心 › 名詞字典", "📚 名詞字典", `共 ${LIST.length} 個名詞，提供中文／English／日本語對照。① 選領域 → ② 選分類瀏覽，或直接搜尋任一語言。`),
    h("b", {}, "新手必懂 12 個名詞"),
    h("div.chips", { style: "margin:6px 0 14px" }, Object.entries(STARTER).map(([id, label]) => h("button.chip", { type: "button", onclick: () => setFocus(id) }, label))),
    top,
    h("div.label", {}, "🔎 搜尋（中、英、日或定義內容）"), search,
    h("div.toolbar", {},
      seg([ALL, ...LEVELS], () => S.level, (x) => { S.level = x; }, "程度", undefined, "入門：新手先懂這些；專家：深入設計或驗證時才需要"),
      seg(["卡片", "表格"], () => S.view, (x) => { S.view = x; }, "檢視方式"),
      h("label.toggle", {}, figToggle, "只看有圖解的")),
    list);

  function draw() {
    top.replaceChildren();
    const t = TERMS[S.focus];
    if (t) {
      const related = LIST.filter((x) => x.id !== t.id && ((x.f || []).some((f) => (t.f || []).includes(f)) || x.cat === t.cat))
        .map((x, i) => [x, (x.f || []).filter((f) => (t.f || []).includes(f)).length, i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, 3).map(([x]) => x);
      top.append(h("div", { style: "display:flex;justify-content:space-between;align-items:center" }, h("div.section", {}, "📌 你要找的名詞"),
        h("button.btn", { type: "button", onclick: () => setFocus(null) }, "✕ 關閉")),
        card(t, true, true),
        h("div.chips", { style: "margin:-4px 0 16px" }, related.map((x) => h("button.chip", { type: "button", onclick: () => setFocus(x.id) }, "延伸 · " + x.zh))));
    }
    drawList();
  }

  function drawList() {
    const doms = Object.keys(DOMAINS), cats = DOMAINS[S.dom];
    if (![ALL, ...cats].includes(S.cat[S.dom])) S.cat[S.dom] = cats[0];
    const cat = S.cat[S.dom], ql = S.q.trim().toLowerCase(), cross = Boolean(ql) || S.level !== ALL;
    const items = LIST.filter((t) => (cross || (cat === ALL && cats.includes(t.cat)) || t.cat === cat)
      && (!ql || [t.zh, t.en, t.ja, t.d, t.tip].join(" ").toLowerCase().includes(ql))
      && (S.level === ALL || t.level === S.level) && (!S.onlyFig || t.fig));
    let scope = ql ? `搜尋「${S.q}」（全部領域）` : S.level !== ALL ? `${LEVEL_ICON[S.level]} ${S.level}名詞（全部領域）`
      : `${DOMAIN_ICON[S.dom]} ${S.dom} › ` + (cat === ALL ? `全部（${cats.length} 個分類）` : `${CAT_ICON[cat] || "📖"} ${cat}`);
    if (S.level !== ALL && !ql) scope += `　｜　${S.level}名詞按領域排列`;

    const domCount = (d) => DOMAINS[d].reduce((n, c) => n + COUNTS[c], 0);
    const nav = h("div", {},
      h("div.label", {}, "① 領域"),
      h("div.seg", { role: "group", "aria-label": "領域" }, doms.map((d) => h("button", { type: "button", "aria-pressed": String(d === S.dom), onclick: () => { S.dom = d; drawList(); } }, `${DOMAIN_ICON[d]} ${d}（${domCount(d)}）`))),
      h("div.label", {}, "② 分類"),
      h("div.chips", { role: "group", "aria-label": "分類" }, [ALL, ...cats].map((c) => h("button.chip", { type: "button", "aria-pressed": String(c === cat), onclick: () => { S.cat[S.dom] = c; drawList(); } },
        `${CAT_ICON[c] || "📖"} ${c}（${c === ALL ? cats.reduce((n, x) => n + COUNTS[x], 0) : COUNTS[c]}）`))));

    const head = h("div.crumb", { style: "margin:12px 0 8px" }, "目前顯示：", h("b", {}, scope), `　共 ${items.length} 筆`);
    let body;
    if (!items.length) body = h("div.note", {}, "找不到符合的名詞。");
    else if (S.view === "表格") {
      const cols = [["程度", "level"], ["領域", "domain"], ["分類", "cat"], ["中文", "zh"], ["English", "en"], ["日本語", "ja"], ["定義", "d"], ["實務重點", "tip"]];
      body = h("div.tablewrap", {}, h("table", {}, h("thead", {}, h("tr", {}, cols.map(([c]) => h("th", {}, c)))),
        h("tbody", {}, items.map((t) => h("tr", {}, cols.map(([, k]) => h("td", {}, t[k])))))));
    } else body = h("div.grid2.gap-m", {}, items.map((t) => card(t, cross || cat === ALL)));

    const csv = () => {
      const cols = ["level", "domain", "cat", "zh", "en", "ja", "d", "tip"];
      const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
      const text = "\ufeff" + ["程度,領域,分類,中文,English,日本語,定義,實務重點", ...items.map((t) => cols.map((k) => q(t[k])).join(","))].join("\r\n");
      const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "text/csv" })), download: "machine_vision_glossary.csv" });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    list.replaceChildren(nav, head, h("hr.hr"), body,
      h("p", { style: "margin-top:16px" }, h("button.btn", { type: "button", onclick: csv }, "⬇️ 下載目前列表（CSV，可用 Excel 開啟）")));
  }
  draw();
}
