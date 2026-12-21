// 首頁下半部：工業視覺系統圖、各領域代表圖、評估流程與公式目錄（對應 views/home.py）
import { h, hashOf } from "../core/dom.js";
import GLOSSARY from "../data/glossary.js";
import META from "../data/meta.js";
import { FORMULAS } from "../formulas/index.js";
import { figure } from "../ui/common.js";
import { kpi } from "../ui/evalkit.js";

const { domains: DOMAINS, domain_icon: ICON, short: SHORT, cat_icon: CAT_ICON } = META;
const catName = (c) => c.split(". ").slice(-1)[0];
const FLOWS = {
  "2D 視覺": [["需求確認", "尺寸、瑕疵/公差、速度、WD"], ["解析度", "瑕疵 ÷ 涵蓋像素 → mm/px"], ["鏡頭", "倍率 → 焦距、像圈"], ["景深／繞射", "高低差決定 F 值"], ["曝光", "速度決定曝光、光源"], ["頻寬／節拍", "介面與處理時間"], ["打樣驗證", "實際樣品確認"]],
  "3D 視覺": [["需求確認", "範圍、高度範圍、公差"], ["選技術", "雷射／結構光／雙目／ToF"], ["精度", "Z 解析度、XY 點距"], ["範圍與死角", "Z 範圍、遮蔽"], ["動態", "掃描或停線、節拍"], ["資料量", "點雲／深度圖"], ["打樣驗證", "缺點率、重複 30 次"]],
  "AI 視覺": [["任務型式", "分類／偵測／分割／異常"], ["資料收集", "NG 數量與天數"], ["標註", "規範與工時"], ["解析度", "縮放或切圖"], ["推論", "吞吐量與硬體"], ["驗收", "統計樣本數"], ["維運", "監控與回訓"]],
};
// Material Symbols（Apache-2.0）路徑，對應原版 expander 的 icon
const ICONS = {
  account_tree: "M22 11V3h-7v3H9V3H2v8h7V8h2v10h4v3h7v-8h-7v3h-2V8h2v3z",
  menu_book: "M21 5c-1.11-.35-2.33-.5-3.5-.5-1.95 0-4.05.4-5.5 1.5-1.45-1.1-3.55-1.5-5.5-1.5S2.45 4.9 1 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C3.1 20.45 5.05 20 6.5 20c1.95 0 4.05.4 5.5 1.5 1.35-.85 3.8-1.5 5.5-1.5 1.65 0 3.35.3 4.75 1.05.1.05.15.05.25.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-4.15.65-5.5 1.5V8c1.35-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z",
};
const iconSummary = (name, label) => h("summary", { html: `<svg class="exp-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="${ICONS[name]}"/></svg>` }, label);
const byCat = (c) => Object.values(FORMULAS).filter((f) => f.category === c);

export function reference(el, FIGS) {
  let dom = Object.keys(DOMAINS)[0];
  const pane = h("div");
  const tabs = h("div.tabs", { role: "tablist" });
  function draw() {
    tabs.replaceChildren(...Object.keys(DOMAINS).map((d) => h("button", { type: "button", role: "tab", "aria-selected": String(d === dom), onclick: () => { dom = d; draw(); } }, `${ICON[d]} ${d}`)));
    const cats = DOMAINS[dom], nF = cats.reduce((a, c) => a + byCat(c).length, 0);
    const nT = GLOSSARY.terms.filter((t) => GLOSSARY.domains[dom].includes(t.cat)).length;
    pane.replaceChildren(h("p.muted", {}, `${nF} 個公式工具、${nT} 個名詞`),
      figure(dom === "3D 視覺" ? FIGS.tech3d : dom === "AI 視覺" ? FIGS.ai_tasks : FIGS.area_vs_line),
      h("b", {}, "評估流程"),
      h("div.flowsteps", {}, FLOWS[dom].map(([t, d], i) => kpi(`STEP ${i + 1}`, t, d))),
      h("details", {}, h("summary", {}, "公式目錄 · 選擇計算工具"), h("div.grid4", {}, cats.map((c) => h("div.card", {}, h("b", {}, `${CAT_ICON[c]} ${catName(c)}`),
        ...byCat(c).map((f) => h("a.btn.tertiary", { href: hashOf("calculators", { fid: f.id }) }, SHORT[f.id] || f.title)))))),
      h("p.muted", {}, "判斷標示：🟢 可行　🟠 注意（邊界值或需與客戶確認）　🔴 不可行"));
  }
  draw();
  el.replaceChildren(
    h("details.card.iconexp", { style: "margin-top:18px" }, iconSummary("account_tree", "工業視覺系統"), h("p.muted", {}, "光源照亮工件 → 鏡頭成像到感測器 → 影像處理 → 結果回傳 PLC"), figure(FIGS.system)),
    h("details.card.iconexp", { style: "margin-top:16px" }, iconSummary("menu_book", "依領域瀏覽　·　2D、3D、AI 與公式目錄"), tabs, pane));
}
