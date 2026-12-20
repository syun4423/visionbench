// 案件評估共用元件：摘要（結論＋KPI＋需處理項目）、詳細結果卡、HTML 報告（對應 Python ui.py 與 report.py）
import { esc, h } from "../core/dom.js";
import { fmtNum, pyRepr } from "../core/py.js";
import { FORMULAS } from "../formulas/index.js";
import { resultStatus } from "../eval/evaluate.js";
import { areaSide, areaTop, lineFront, lineSide } from "../figures/eval_figs.js";
import { eval3dSection, eval3dSetup, evalAiData, evalAiPipeline } from "../figures/figs_3d_ai.js";
import { STATUS_TEXT, outRows, outText, pill, section } from "./common.js";
import { download, makeForm } from "./form.js";

export const EVAL_FIGS = { area: [areaSide, areaTop], line: [lineFront, lineSide], "3d": [eval3dSetup, eval3dSection], ai: [evalAiPipeline, evalAiData] };

// 候選表中 Python 為 float 的欄位（整數值也要印成 23.0）
const FLOAT_COLS = new Set(["解析度 µm/px", "橫向 µm/px", "縱向 µm/px", "所需行頻 kHz", "點距 µm", "估計 Z 精度 µm", "收集天數", "標註工時 h"]);
export const candCell = (k, v) => (typeof v === "number" && FLOAT_COLS.has(k) ? pyRepr(v) : String(v));

export function findOut(res, secPrefix, labelPrefix) {
  for (const s of res.sections) if (s.title.startsWith(secPrefix)) for (const o of s.items) if (o.label.startsWith(labelPrefix)) return o;
  return null;
}
export const findSec = (res, secPrefix) => res.sections.find((s) => s.title.startsWith(secPrefix)) || null;
export { outText };

export const kpi = (label, value, note = "", status = null) =>
  h("div.kpi", { style: `--c:var(--${status || "none"})` }, h("div.l", {}, label), h("div.v", {}, value), note ? h("div.n", {}, note) : null);

export function statusBanner(status, title, sub = "") {
  return h(`div.banner.${status}`, {}, h("div.big", {}, STATUS_TEXT[status]), h("div", {}, h("b", {}, title), h("br"), h("span.muted", {}, sub)));
}

/** kpis：[標題, 數值, 說明, 狀態] */
export function renderSummary(res, kpis) {
  const all = res.sections.flatMap((s) => s.items), st = resultStatus(res);
  const nNg = all.filter((o) => o.status === "ng").length, nWarn = all.filter((o) => o.status === "warn").length;
  const sub = { ok: "所有項目皆在可行範圍內", warn: `可行，但有 ${nWarn} 項需注意或與客戶確認`, ng: `有 ${nNg} 項不可行、${nWarn} 項需注意，請調整方案或需求` }[st];
  const issues = res.sections.flatMap((s) => s.items.filter((o) => o.status === "ng" || o.status === "warn").map((o) => [o.status, s.title.split(". ").slice(1).join(". ") || s.title, o.label, o.note]))
    .map((x, i) => [x, i]).sort((a, b) => (a[0][0] !== "ng") - (b[0][0] !== "ng") || a[1] - b[1]).map(([x]) => x);
  return h("div.summary", {}, statusBanner(st, `評估結論：${res.chosen}`, sub),
    h("div.kpis", {}, kpis.map(([l, v, n, s]) => kpi(l, v, n, s))),
    issues.length ? h("details.issues", { open: st === "ng" }, h("summary", {}, `⚠️ 需處理項目（${issues.length}）`),
      h("div.rows", {}, issues.map(([s, sec, lab, note]) => h("div.row", {}, h("div.l", {}, `${sec} › ${lab}`, h("small", {}, note)), h("div.v", {}, pill(s)))))) : null);
}

export const renderSections = (res) => h("div.grid2.gap-m", {}, res.sections.map((s) => h("div.card", {}, section(s.title, s.status), outRows(s.items))));

// ---------------------------------------------------------------- HTML 報告
const BADGE = { ok: ["可行", "ok"], warn: ["注意", "warn"], ng: ["不可行", "ng"] };
const badge = (st) => (BADGE[st] ? `<span class="badge ${BADGE[st][1]}">${BADGE[st][0]}</span>` : "");
const val = (o) => esc(typeof o.value === "number" ? fmtNum(o.value) : String(o.value)) + (o.unit ? " " + esc(o.unit) : "");
const figButton = (svg, cls) => `<button type="button" class="${esc(cls)} mv-zoomable" aria-label="放大圖解" aria-haspopup="dialog" title="點擊放大">${svg}</button>`;

const REPORT_CSS = `
:root{--ok:#1a7f4b;--warn:#b26a00;--ng:#c0392b;--line:#d9dde3;--muted:#5f6b7a;--bg:#f6f7f9}
*{box-sizing:border-box}
body{font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;margin:0;color:#1d2330;background:var(--bg);line-height:1.55}
main{max-width:980px;margin:0 auto;padding:32px 28px 60px;background:#fff}
h1{font-size:26px;margin:0 0 4px}
h2{font-size:19px;margin:32px 0 10px;padding-bottom:6px;border-bottom:2px solid #1d2330;display:flex;align-items:center;gap:10px}
.meta{color:var(--muted);font-size:14px}
table{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0}
th,td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top}
th{background:#eef1f5;font-weight:600}
td.v{font-variant-numeric:tabular-nums;white-space:nowrap}
td.note{color:var(--muted)}
.badge{display:inline-block;padding:1px 9px;border-radius:10px;font-size:12px;font-weight:600;color:#fff}
.badge.ok{background:var(--ok)}.badge.warn{background:var(--warn)}.badge.ng{background:var(--ng)}
.summary{display:flex;gap:16px;align-items:center;padding:14px 18px;border-radius:8px;margin:18px 0;border:1px solid var(--line)}
.summary.ok{background:#eaf6ef}.summary.warn{background:#fdf3e3}.summary.ng{background:#fbeaea}
.summary .big{font-size:22px;font-weight:700}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 24px}
.figbox{border:1px solid var(--line);border-radius:8px;padding:6px;break-inside:avoid}
.formula{border-left:3px solid var(--line);padding:4px 12px;margin:8px 0}
.formula b{display:block}
.disclaimer{font-size:12px;color:var(--muted);margin-top:36px;border-top:1px solid var(--line);padding-top:10px}
@media print{body{background:#fff}main{padding:0}h2{break-after:avoid}table{break-inside:avoid}}
`;

// 單檔報告用的圖解放大（與網站相同行為，只放固定程式碼，圖與使用者輸入都不進 script）
export const ZOOM_HTML = `
<style>
.mv-zoomable{display:block;width:100%;min-width:0;appearance:none;background:#fff;font:inherit;cursor:zoom-in}
.mv-zoom{box-sizing:border-box;position:fixed;inset:0;margin:auto;padding:48px 12px 12px;width:96vw;height:fit-content;border:0;border-radius:12px;background:#fff;color:#1e293b;box-shadow:0 16px 64px #0003;overflow:hidden}
.mv-zoom::backdrop{background:rgb(8 20 37 / 78%)}
.mv-zoom-close{position:absolute;top:8px;right:12px;border:0;border-radius:6px;padding:6px 12px;background:#f1f5f9;cursor:pointer}
.mv-zoom-view{max-height:calc(94vh - 60px);overflow:auto;cursor:zoom-out}
@media print{.mv-zoom,.mv-zoom::backdrop{display:none}}
</style>
<script>
document.addEventListener("click", e => {
  const b = e.target.closest(".mv-zoomable"), src = b && b.querySelector("svg");
  if (!src || document.querySelector("dialog.mv-zoom")) return;
  const d = document.createElement("dialog"); d.className = "mv-zoom";
  const c = document.createElement("button"); c.className = "mv-zoom-close"; c.textContent = "Esc　關閉 ×";
  const v = document.createElement("div"); v.className = "mv-zoom-view";
  const copy = src.cloneNode(true); copy.style.cssText = "display:block;width:100%;height:auto;min-width:600px";
  v.attachShadow({mode: "open"}).append(copy); d.append(c, v); document.body.append(d);
  d.addEventListener("click", () => d.close()); d.addEventListener("close", () => d.remove(), {once: true}); d.showModal();
});
</script>`;

const pad = (n) => String(n).padStart(2, "0");
const nowText = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };

export function renderReportHtml(res, project = "", customer = "", author = "", remark = "") {
  const kind = { area: "面掃描相機（Area scan）", line: "線掃描相機（Line scan）", "3d": "3D 視覺", ai: "AI 視覺" }[res.kind] || res.kind;
  const chosenLabel = { "3d": "建議技術", ai: "建議任務" }[res.kind] || "建議相機";
  const st = resultStatus(res);
  const summaryTxt = { ok: "各項目皆在可行範圍內", warn: "可行，但有項目需注意或與客戶確認", ng: "有項目不可行，需調整方案或需求" }[st];
  const items = (s0) => res.sections.flatMap((s) => s.items.filter((o) => o.status === s0).map((o) => `${s.title}：${o.label}`));
  const ngItems = items("ng"), warnItems = items("warn");
  const title = esc(project || "工業視覺案件評估報告");
  const out = [`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · VisionBench</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"
 onload="renderMathInElement(document.body,{delimiters:[{left:'\\\\(',right:'\\\\)',display:false}]})"></script>
<style>${REPORT_CSS}</style>${ZOOM_HTML}</head><body><main>
<h1>${title}</h1>
<div class="meta">VisionBench　｜　評估類型：${kind}　｜　客戶：${esc(customer || "-")}　｜　評估者：${esc(author || "-")}　｜　產出時間：${nowText()}</div>
<div class="summary ${st}"><div class="big">${badge(st)}</div><div><b>${summaryTxt}</b><br>
${chosenLabel}：${esc(res.chosen)}</div></div>`];
  if (ngItems.length || warnItems.length) {
    out.push("<h2>重點事項</h2><ul>", ...ngItems.map((x) => `<li>${badge("ng")} ${esc(x)}</li>`), ...warnItems.map((x) => `<li>${badge("warn")} ${esc(x)}</li>`), "</ul>");
  }
  if (res.extra && Object.keys(res.extra).length) {
    out.push("<h2>架設示意圖</h2><div class='grid'>", ...EVAL_FIGS[res.kind].map((fn) => figButton(fn(res.extra), "figbox")), "</div>");
  }
  if (remark) out.push(`<h2>備註</h2><p>${esc(remark).replace(/\n/g, "<br>")}</p>`);
  out.push("<h2>需求條件</h2><table><tr><th>項目</th><th>數值</th><th>項目</th><th>數值</th></tr>");
  const rows = [];
  for (const [k, v0] of Object.entries(res.inputs)) {
    if (["sensor_choice", "tech_choice", "task_choice"].includes(k) && !v0) continue;
    const [label, unit] = res.input_labels[k] || [k, ""];
    const v = typeof v0 === "boolean" ? (v0 ? "是" : "否") : typeof v0 === "number" ? fmtNum(v0) : v0;
    rows.push([label, `${v} ${unit}`.trim()]);
  }
  for (let i = 0; i < rows.length; i += 2) {
    const a = rows[i], b = rows[i + 1] || ["", ""];
    out.push(`<tr><td>${esc(a[0])}</td><td class='v'>${esc(a[1])}</td><td>${esc(b[0])}</td><td class='v'>${esc(b[1])}</td></tr>`);
  }
  out.push("</table>");
  const used = [];
  for (const s of res.sections) {
    out.push(`<h2>${esc(s.title)} ${badge(s.status)}</h2><table><tr><th style='width:34%'>項目</th><th style='width:24%'>結果</th><th style='width:8%'>判斷</th><th>說明</th></tr>`);
    for (const o of s.items) out.push(`<tr><td>${esc(o.label)}</td><td class='v'>${val(o)}</td><td>${badge(o.status)}</td><td class='note'>${esc(o.note || "")}</td></tr>`);
    out.push("</table>");
    for (const f of s.formulas) if (!used.includes(f)) used.push(f);
  }
  if (res.candidates.length) {
    const colsK = Object.keys(res.candidates[0]);
    out.push(`<h2>${{ "3d": "3D 技術比較", ai: "AI 任務比較" }[res.kind] || "候選相機比較"}</h2><table><tr>` + colsK.map((c) => `<th>${esc(c)}</th>`).join("") + "</tr>");
    for (const c of res.candidates) out.push("<tr>" + colsK.map((k) => `<td>${esc(candCell(k, c[k]))}</td>`).join("") + "</tr>");
    out.push("</table>");
  }
  out.push("<h2>計算依據（使用公式）</h2>");
  for (const fid of used) {
    const f = FORMULAS[fid];
    if (f) out.push(`<div class='formula'><b>${esc(f.title)}</b>${f.latex.map((x) => `\\(${esc(x)}\\)`).join("　")}</div>`);
  }
  out.push(`<div class="disclaimer">本報告為依理論公式與典型規格之初步評估，實際可行性需以客戶樣品實際取像（打樣）驗證。
相機、鏡頭規格請以各廠商型錄為準；光源效果、工件反光特性、機構振動等因素未納入計算。</div>
</main></body></html>`);
  return out.join("\n");
}

/** 匯出報告分頁：state 存案件名稱等欄位；extra 為附加元件（例如帶入公司產品選型） */
export function reportTab(res, state, defaultName, extra = null) {
  if (state.proj == null) state.proj = defaultName;
  const F = makeForm(state);
  return h("div", {},
    extra,
    h("p.muted", {}, "填寫案件資訊後下載，報告為單一 HTML 檔，可直接寄送或用瀏覽器列印成 PDF。"),
    h("div.fcols.n3", {}, F.text("proj", "案件名稱"), F.text("cust", "客戶"), F.text("auth", "評估者")),
    F.text("remark", "備註（樣品狀況、待確認事項）", { area: true }),
    download("⬇️ 下載 HTML 報告", () => `${state.proj || "report"}.html`, () => renderReportHtml(res, state.proj, state.cust, state.auth, state.remark), "text/html;charset=utf-8", true));
}
