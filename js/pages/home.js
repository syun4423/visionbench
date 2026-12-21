// 首頁（對應 Python mvtk/visionbench home.html/home.js）：同一份版面與圖檔，放在 shadow DOM 內避免和內頁樣式互相影響。
import { go } from "../core/session.js";
import { hashOf } from "../core/dom.js";
import { GROUPS } from "../core/nav.js";
import { CSS, HTML } from "../data/home.js";
import FIGS from "../data/static_figs.js";
import GLOSSARY from "../data/glossary.js";
import META from "../data/meta.js";
import { FORMULAS } from "../formulas/index.js";
import { ITEMS } from "../selection/catalog.js";
import { brief, section } from "../selection/finder.js";
import { openItem } from "../selection/workspace.js";

let ENTRIES = null;
function entries() {
  if (ENTRIES) return ENTRIES;
  const e = [["wizard", "案件選型", "首頁", "新案件 方案推薦"], ["principles", "影像辨識原理", "學習中心", "ROI 灰階"], ["portfolio", "代理產品介紹", "學習中心", "產品線"],
    ["products", "產品選型總覽", "產品選型", "型錄 全部產品"], ["specs", "規格對照表", "參考", "規格"]];
  const alias = { lighting: "打光模擬", hardware: "PLC", fh: "主機", selection_pc: "新案件 智慧評估 PC SENTECH", selection_kit: "新案件 智慧評估 OMRON FH FHV7 FQ2", guide_pc: "選型 配件 線材 SENTECH", guide_kit: "選型 配件 線材 OMRON" };
  for (const [group, [, routes]] of Object.entries(GROUPS)) for (const [r, label] of Object.entries(routes)) e.push([r, label, group, alias[r] || ""]);
  for (const [model, item] of Object.entries(ITEMS)) {
    const extra = [brief(item), item.sensor, item.mount, item.io].filter(Boolean).join(" ");
    e.push(["product:" + model, model, item.doc + " · " + section(item), extra, item.length ?? null]);
  }
  for (const f of Object.values(FORMULAS)) e.push(["formula:" + f.id, f.title, "公式計算器", [f.id, META.short[f.id] || "", f.title_en || "", f.title_ja || ""].join(" ")]);
  for (const t of GLOSSARY.terms) e.push(["term:" + t.id, t.zh, "名詞字典", t.en + " " + t.ja]);
  return (ENTRIES = e);
}
const VALID = () => new Set(entries().map((x) => x[0]));

function destination(target) {
  if (!VALID().has(target)) return;
  const [kind, ...rest] = target.split(":"), key = rest.join(":");
  if (kind === "product" && key) openItem(key);
  else if (kind === "formula" && key) location.hash = hashOf("calculators", { fid: key });
  else if (kind === "term" && key) location.hash = hashOf("glossary", { term: key });
  else go(target);
}

let shortcut = null;
export function render(app) {
  app.classList.add("home");
  const host = document.createElement("div");
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `<style>${CSS}</style>${HTML}`;
  const root = shadow.querySelector("#vb-home");
  const syncTheme = () => { root.dataset.theme = document.documentElement.dataset.vbTheme || "original"; };
  syncTheme();
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-vb-theme"] });
  const dialog = root.querySelector("dialog"), input = root.querySelector("input"), results = root.querySelector(".hits");
  root.querySelector("kbd").textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
  const normalize = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s/_‐‑–—-]+/g, "");
  const list = entries().map(([id, label, category, aliases, length]) => ({ id, label, category, name: normalize(label), keywords: normalize(category + " " + aliases), length }));
  function search() {
    const value = input.value.trim(), query = normalize(value);
    const tokens = value.toLowerCase().normalize("NFKC").replace(/(\d)\s+(m|米|公尺)(?=\s|$)/g, "$1$2").split(/\s+/).map(normalize);
    const matches = list.filter((e) => tokens.every((t) => {
      const metres = t.match(/^(\d+(?:\.\d+)?)(m|米|公尺)$/);
      return metres ? e.length === Number(metres[1]) : e.name.includes(t) || e.keywords.includes(t);
    }));
    const rank = (e) => (e.name === query ? 0 : e.name.startsWith(query) ? 1 : e.name.includes(query) ? 2 : 3);
    matches.sort((a, b) => rank(a) - rank(b));
    results.replaceChildren();
    if (!matches.length) { results.textContent = "查無結果，請縮短型號或改用其他關鍵字。"; return; }
    for (const entry of matches.slice(0, 10)) {
      const item = document.createElement("button");
      item.dataset.route = entry.id; item.textContent = entry.label;
      const group = document.createElement("small"); group.textContent = entry.category;
      item.append(group); results.append(item);
    }
    if (query && matches.length > 10) {
      const more = document.createElement("small");
      more.textContent = "符合 " + matches.length + " 項，顯示前 10 項。可再輸入關鍵字縮小範圍。";
      results.append(more);
    }
  }
  function openSearch() { if (!dialog.open) { input.value = ""; search(); dialog.showModal(); } input.focus(); }
  const inside = (ev) => { const b = dialog.getBoundingClientRect(); return ev.clientX >= b.left && ev.clientX <= b.right && ev.clientY >= b.top && ev.clientY <= b.bottom; };
  root.onclick = (ev) => {
    const item = ev.target.closest("button");
    if (item?.dataset.route) { dialog.close(); destination(item.dataset.route); }
    else if (item?.classList.contains("search")) openSearch();
    else if (item?.classList.contains("close") || (ev.target === dialog && !inside(ev))) dialog.close();
  };
  input.oninput = search;
  dialog.onkeydown = (ev) => {
    if (ev.isComposing) return;
    const el = shadow.activeElement;
    if (ev.key === "Enter" && el === input) { ev.preventDefault(); results.querySelector("button")?.click(); }
    if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
      ev.preventDefault();
      const next = ev.key === "ArrowDown" ? (el === input ? results.firstElementChild : el?.nextElementSibling) : el?.previousElementSibling;
      (next?.matches("button") ? next : input).focus();
    }
  };
  if (shortcut) document.removeEventListener("keydown", shortcut);
  shortcut = (ev) => { if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k" && host.isConnected) { ev.preventDefault(); openSearch(); } };
  document.addEventListener("keydown", shortcut);

  // 參考資料：工業系統圖與各領域流程（對應 views/home.py 下半部）
  const ref = document.createElement("div");
  ref.className = "home-ref";
  import("./home_ref.js").then((m) => m.reference(ref, FIGS));
  app.replaceChildren(host, ref);
}
