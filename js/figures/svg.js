// SVG 繪圖基礎元件（對應 Python mvtk/figures/svg.py，輸出逐字相同）
import { fixed } from "../core/py.js";

export const INK = "#334155", MUTED = "#94a3b8", SOFT = "#e2e8f0", FILL = "#f1f5f9", ACC = "#2563eb", ACC_L = "#dbeafe",
  LIGHT = "#f59e0b", LIGHT_L = "#fef3c7", OK = "#16a34a", WARN = "#d97706", NG = "#dc2626", OBJ = "#cbd5e1";

const MARKERS = [["ink", INK], ["acc", ACC], ["light", LIGHT], ["ng", NG], ["ok", OK], ["muted", MUTED]]
  .map(([n, c]) => `<marker id="ah-${n}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" ` +
    `orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join("");
const COLOR_NAME = { [INK]: "ink", [ACC]: "acc", [LIGHT]: "light", [NG]: "ng", [OK]: "ok", [MUTED]: "muted" };

/** Python html.escape(s, quote=True) */
export const escape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const f1 = (x) => fixed(x, 1);
/** 預設值為 Python float（例如 1.0）的參數：整數值要印成「1.0」 */
export const fl = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
/** 帶型別的數值，讓 JS 能還原 Python 印出 int 或 float 的差別 */
export class Py { constructor(v, float) { this.v = v; this.float = float; } toString() { return this.float ? fl(this.v) : String(this.v); } }
export const asFloat = (v) => new Py(v, true);
const raw = (x) => (x instanceof Py ? String(x) : String(x));
const val = (x) => (x instanceof Py ? x.v : x);

export function svg(w, h, body, maxH = null) {
  const mh = maxH ? `max-height:${maxH}px;` : "";
  return `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" ` +
    `style="width:100%;height:auto;${mh}font-family:inherit;display:block;margin:auto">` +
    `<defs>${MARKERS}</defs>${body}</svg>`;
}

export function text(x, y, s, size = 12, anchor = "middle", color = INK, weight = 400, bg = false) {
  s = escape(s);
  let t = `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" text-anchor="${anchor}" fill="${color}" ` +
    `font-weight="${weight}" dominant-baseline="middle">${s}</text>`;
  if (bg) {
    const w = [...s].length * size * 0.62 + 8;
    const x0 = anchor === "middle" ? x - w / 2 : anchor === "start" ? x - 4 : x - w + 4;
    t = `<rect x="${f1(x0)}" y="${f1(y - size * 0.75)}" width="${f1(w)}" height="${f1(size * 1.5)}" fill="#fff" rx="3"/>` + t;
  }
  return t;
}

export function line(x1, y1, x2, y2, color = INK, w = 1.5, dash = null, arrow = null, op = asFloat(1)) {
  const d = dash ? ` stroke-dasharray="${dash}"` : "";
  let m = "";
  if (arrow) {
    const mid = `url(#ah-${COLOR_NAME[color] || "ink"})`;
    if (arrow === "end" || arrow === "both") m += ` marker-end="${mid}"`;
    if (arrow === "start" || arrow === "both") m += ` marker-start="${mid}"`;
  }
  return `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${color}" ` +
    `stroke-width="${raw(w)}" opacity="${raw(op)}"${d}${m}/>`;
}

export function rect(x, y, w, h, fill = FILL, stroke = INK, sw = 1.5, rx = 0, dash = null, op = asFloat(1)) {
  const d = dash ? ` stroke-dasharray="${dash}"` : "";
  return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(w, 0))}" height="${f1(Math.max(h, 0))}" rx="${raw(rx)}" ` +
    `fill="${fill}" stroke="${stroke}" stroke-width="${raw(sw)}" opacity="${raw(op)}"${d}/>`;
}

export function circle(cx, cy, r, fill = FILL, stroke = INK, sw = 1.5, op = asFloat(1), dash = null) {
  const d = dash ? ` stroke-dasharray="${dash}"` : "";
  return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Math.max(r, 0))}" fill="${fill}" stroke="${stroke}" ` +
    `stroke-width="${raw(sw)}" opacity="${raw(op)}"${d}/>`;
}

export function poly(points, fill = FILL, stroke = INK, sw = 1.5, op = asFloat(1), close = true) {
  const pts = points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(" ");
  const tag = close ? "polygon" : "polyline";
  return `<${tag} points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${raw(sw)}" opacity="${raw(op)}"/>`;
}

export function path(d, fill = "none", stroke = INK, sw = 1.5, op = asFloat(1), dash = null) {
  const da = dash ? ` stroke-dasharray="${dash}"` : "";
  return `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${raw(sw)}" opacity="${raw(op)}"${da}/>`;
}

export function hdim(x1, x2, y, label, color = INK, size = 12, above = true) {
  const ty = above ? y - 10 : y + 12;
  return line(x1, y - 5, x1, y + 5, color, 1) + line(x2, y - 5, x2, y + 5, color, 1) +
    line(x1, y, x2, y, color, 1.2, null, "both") + text((x1 + x2) / 2, ty, label, size, "middle", color, 400, true);
}

export function vdim(x, y1, y2, label, color = INK, size = 12, side = "right") {
  const tx = side === "right" ? x + 8 : x - 8, anchor = side === "right" ? "start" : "end";
  return line(x - 5, y1, x + 5, y1, color, 1) + line(x - 5, y2, x + 5, y2, color, 1) +
    line(x, y1, x, y2, color, 1.2, null, "both") + text(tx, (y1 + y2) / 2, label, size, anchor, color, 400, true);
}

export function camera(cx, top, w = 60, h = 40, lensW = 34, lensH = 22, label = "") {
  let s = rect(cx - w / 2, top, w, h, "#475569", INK, 1.5, 6);
  s += rect(cx - lensW / 2, top + h, lensW, lensH, "#64748b", INK, 1.5, 3);
  s += rect(cx - lensW / 2 - 3, top + h + lensH - 5, lensW + 6, 5, "#1e293b", INK, 1);
  if (label) s += text(cx, top + h / 2, label, 11, "middle", "#fff", 600);
  return s;
}

export const lightRays = (points, op = 0.9) => points.map(([x1, y1, x2, y2]) => line(x1, y1, x2, y2, LIGHT, 1.6, null, "end", op)).join("");
export const statusColor = (st) => ({ ok: OK, warn: WARN, ng: NG })[st] || ACC;
export const caption = (w, y, s, size = 11) => text(w / 2, y, s, size, "middle", MUTED);
export { val };
