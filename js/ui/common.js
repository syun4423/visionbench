// 共用顯示元件：頁首、圖解（點擊放大）、結果列表、折線圖。
import { h } from "../core/dom.js";
import { fmtNum, pyFormat } from "../core/py.js";

export const STATUS_TEXT = { ok: "可行", warn: "注意", ng: "不可行" };
const RANK = { ok: 0, warn: 1, ng: 2 };

export function pageHeader(crumb, title, desc = "") {
  return [h("div.pagehead", {}, h("div.crumb", {}, crumb), h("h1.title", {}, title), desc ? h("p.desc", {}, desc) : null)];
}

/** Material Symbols 圖示（同 Streamlit icon=":material/…:"，字型隨原版附帶） */
export const msym = (name) => (name ? h("span.msym", { "aria-hidden": "true", translate: "no" }, name) : null);
export const pill = (st) => (st ? h(`span.pill.${st}`, {}, STATUS_TEXT[st]) : null);
export const section = (text, st = null) => h("div.section", {}, text, pill(st));
export const worst = (outs) => outs.map((o) => o.status).filter(Boolean).sort((a, b) => RANK[b] - RANK[a])[0] || null;

/** 輸出值顯示文字（對應 Python Out.text） */
export function outText(o) {
  const v = typeof o.value === "number" ? (o.decimals == null ? fmtNum(o.value) : pyFormat(o.value, `,.${o.decimals}f`)) : String(o.value);
  return `${v} ${o.unit || ""}`.trim();
}

export function outRows(outs) {
  return h("div.rows", {}, outs.map((o) =>
    h("div.row", {}, h("div.l", {}, o.label, o.note ? h("small", {}, o.note) : null), h("div.v", {}, outText(o), pill(o.status)))));
}

/** SVG 字串 → 可點擊放大的按鈕。SVG 由本站程式產生（文字已跳脫），不含使用者 HTML。 */
export function figure(svg, size = "md") {
  if (!svg) return null;
  const btn = h(`button.fig${size === "sm" ? ".sm" : ""}`, { type: "button", "aria-label": "放大圖解", "aria-haspopup": "dialog", title: "點擊放大", html: svg });
  btn.addEventListener("click", () => {
    const dlg = document.querySelector("dialog.zoom");
    dlg.querySelector(".zoom-body").innerHTML = svg;
    dlg.showModal();
  });
  return btn;
}

const COLORS = ["#8fc2ff", "#ffc671", "#52d998", "#ff8585"];
const nice = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : +v.toPrecision(3) + "");

/** 簡易折線圖：data 為 {欄名: [數值…]}，x 為橫軸欄名，ys 為要畫的欄名 */
export function lineChart({ data, x, ys }) {
  const W = 560, H = 240, L = 48, R = 12, T = 10, B = 34;
  const xs = data[x], all = ys.flatMap((k) => data[k]).filter(Number.isFinite);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  let y0 = Math.min(0, ...all), y1 = Math.max(...all);
  if (y1 === y0) y1 = y0 + 1;
  const X = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  let s = "";
  for (let i = 0; i <= 4; i++) {
    const v = y0 + ((y1 - y0) * i) / 4;
    s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#293950"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="#a7bad5">${nice(v)}</text>`;
  }
  xs.forEach((v) => { s += `<text x="${X(v)}" y="${H - B + 16}" text-anchor="middle" font-size="11" fill="#a7bad5">${nice(v)}</text>`; });
  s += `<text x="${(L + W - R) / 2}" y="${H - 3}" text-anchor="middle" font-size="11" fill="#a7bad5">${x.replace(/[<&]/g, "")}</text>`;
  ys.forEach((k, i) => {
    const pts = xs.map((v, j) => [X(v), Y(data[k][j])]).filter(([, yy]) => Number.isFinite(yy)).map((p) => p.join(",")).join(" ");
    s += `<polyline points="${pts}" fill="none" stroke="${COLORS[i % 4]}" stroke-width="2"/>`;
  });
  return h("div.chart", {},
    h("div", { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="折線圖">${s}</svg>` }),
    h("div.legend", {}, ys.map((k, i) => h("span", {}, h("i", { style: `background:${COLORS[i % 4]}` }), k))));
}
