// 入口：側欄與 hash 路由（#/calculators?fid=dof）。側欄分組與順序同原版 navigation.py。
import { h, hashOf, parseHash } from "./core/dom.js";
import { S } from "./core/session.js";
import { PRODUCTS, SIDEBAR, TITLES } from "./core/nav.js";
import { pageHeader } from "./ui/common.js";

const mod = (path) => () => import(path);
const PRODUCT = mod("./pages/products.js");
export const PAGES = {
  precision: mod("./pages/precision.js"),
  calculators: mod("./pages/calculators.js"), glossary: mod("./pages/glossary.js"), quick: mod("./pages/quick.js"),
  area_eval: mod("./pages/area_eval.js"), line_eval: mod("./pages/line_eval.js"), eval_3d: mod("./pages/eval_3d.js"), eval_ai: mod("./pages/eval_ai.js"),
  products: PRODUCT, omron: PRODUCT, ...Object.fromEntries(Object.keys(PRODUCTS).map((k) => [k, PRODUCT])),
  guide_pc: mod("./pages/guide.js"), guide_kit: mod("./pages/guide.js"),
  selection_pc: mod("./pages/selection.js"), selection_kit: mod("./pages/selection.js"),
  projects: mod("./pages/projects.js"), records: mod("./pages/projects.js"), history: mod("./pages/history.js"),
  compare: mod("./pages/compare.js"), wizard: mod("./pages/wizard.js"),
  home: mod("./pages/home.js"), beginner: mod("./pages/beginner.js"), principles: mod("./pages/principles.js"), portfolio: mod("./pages/portfolio.js"), specs: mod("./pages/specs.js"),
  optics: mod("./pages/optics.js"), hardware: mod("./pages/hardware.js"), barcode: mod("./pages/barcode.js"), lighting: mod("./pages/lighting.js"),
};

const nav = document.querySelector(".sidebar nav"), side = document.querySelector(".sidebar"), app = document.getElementById("app");
// 側欄（同 navigation.py＋shell.css）：首頁列含佈景主題按鈕、案件選型、實務速算、四個可展開群組、規格對照表
const ICON = { home: "House", wizard: "ClipboardList", quick: "ScanEye", specs: "TableProperties" };
const GROUP_ICON = { 學習中心: "GraduationCap", 產品選型: "Boxes", 進階工程評估: "ScanLine", 專案管理: "FolderOpen" };
const navLink = (key, cls = "") => h("a" + cls, { href: key === "home" ? "#/" : hashOf(key), "data-key": key, "data-icon": ICON[key] || null },
  ICON[key] ? h("i.ico", { "aria-hidden": "true" }) : null, h("span", {}, key === "home" ? "首頁" : TITLES[key]));
const groupOf = (key) => SIDEBAR.find(([, keys]) => keys.includes(key) || (["omron", "guide_pc", "guide_kit"].includes(key) && keys.includes("products")))?.[0];
const groups = SIDEBAR.map(([title, keys]) => h("details.navgroup", { "data-group": title, "data-icon": GROUP_ICON[title] },
  h("summary", {}, h("i.ico", { "aria-hidden": "true" }), h("span", {}, title)), h("div.navsub", {}, keys.map((k) => navLink(k)))));
const projectNote = h("p.navnote");
const picker = h("div.vb-picker");
nav.append(h("div.navhome", {}, navLink("home", ".navtop"), picker), navLink("wizard", ".navtop.case"), navLink("quick", ".navtop.speed"), ...groups, navLink("specs", ".navtop.specs"), projectNote);

const toggle = document.querySelector(".nav-toggle");
toggle.addEventListener("click", () => { const open = document.body.classList.toggle("nav-open"); toggle.setAttribute("aria-expanded", String(open)); });
nav.addEventListener("click", (e) => { if (e.target.closest("a")) { document.body.classList.remove("nav-open"); toggle.setAttribute("aria-expanded", "false"); } });

// 佈景主題（同 picker.js：存在 localStorage，四種主題）
const THEMES = { ukiyo: "浮世繪", washi: "和紙蠟筆", notebook: "手繪文具", original: "原版深色" };
picker.innerHTML = `<button class="palette" type="button" aria-label="佈景主題" title="佈景主題" aria-haspopup="dialog"><svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.7" d="M12 2C6 2 2 6.5 2 12s4.5 10 10 10c2 0 2.7-1.5 1.6-3.1C12 16.5 13.5 15 16 15h2c6 0 5.6-13-6-13Z"/><circle cx="6.5" cy="12" r="1.5"/><circle cx="9" cy="7.5" r="1.5"/><circle cx="14" cy="6.9" r="1.5"/><circle cx="17.8" cy="10" r="1.5"/></svg></button><dialog aria-labelledby="vb-theme-title"><header><strong id="vb-theme-title">佈景主題</strong><button class="close" type="button" aria-label="關閉">×</button></header><div class="choices">${Object.entries(THEMES).map(([k, v]) => `<button type="button" value="${k}">${v}</button>`).join("")}</div></dialog>`;
{
  const tdlg = picker.querySelector("dialog"), buttons = [...tdlg.querySelectorAll("button[value]")], rootEl = document.documentElement;
  const apply = (value) => {
    const theme = Object.hasOwn(THEMES, value) ? value : "ukiyo";
    if (theme === "original") delete rootEl.dataset.vbTheme; else rootEl.dataset.vbTheme = theme;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.value === theme));
  };
  // index.html 已在首次繪製前套用偏好，深色主題不設 data-vb-theme。
  apply(rootEl.dataset.vbTheme || "original");
  picker.querySelector(".palette").onclick = () => { tdlg.showModal(); tdlg.querySelector('[aria-pressed="true"]')?.focus(); };
  tdlg.querySelector(".close").onclick = () => tdlg.close();
  tdlg.onclick = (e) => { if (e.target === tdlg) { const r = tdlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) tdlg.close(); } };
  for (const b of buttons) b.onclick = () => { apply(b.value); tdlg.close(); try { localStorage.setItem("visionbench.theme.v1", b.value); } catch { /* 僅本次 */ } };
}

const dlg = document.querySelector("dialog.zoom");
dlg.querySelector(".zoom-close").addEventListener("click", () => dlg.close());
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

function fallbackHome() {
  app.replaceChildren(...pageHeader("首頁", "VisionBench｜工業視覺評估台", "純前端版：所有計算都在你的瀏覽器裡完成，不會把輸入資料傳到伺服器。"),
    h("div.home-grid", {}, ["wizard", "quick", "products", "calculators", "glossary"].filter((k) => PAGES[k]).map((key) => h("a.card", { href: hashOf(key) }, h("b", {}, TITLES[key])))));
}

async function route() {
  const [raw, params] = parseHash();
  const path = raw === "home" ? "" : raw;
  nav.querySelectorAll("a").forEach((a) => a.removeAttribute("aria-current"));
  nav.querySelector(`a[data-key="${CSS.escape(path || "home")}"]`)?.setAttribute("aria-current", "page");
  document.title = (TITLES[path] || "首頁") + "｜VisionBench";
  const open = groupOf(path);
  groups.forEach((d) => { d.open = d.dataset.group === open; });
  const cur = S.get("mv_project");
  projectNote.hidden = !cur;
  projectNote.textContent = cur ? "目前專案　" + cur.q.name + (JSON.stringify(cur) !== JSON.stringify(S.get("mv_saved")) ? "　·　未儲存" : "") : "";
  S.set("mv_route", path || "home");
  app.classList.remove("home");
  const page = PAGES[path || "home"];
  if (!path && !page) fallbackHome();
  else if (!page) app.replaceChildren(...pageHeader("VisionBench", TITLES[path] || "找不到頁面"),
    h("div.note", {}, TITLES[path] ? "這一頁還在移植中。" : "找不到這個頁面。"), h("a.btn", { href: "#/" }, "回首頁"));
  else (await page()).render(app, params, path || "home");
  window.scrollTo(0, 0);
}

window.addEventListener("hashchange", route);
route();
