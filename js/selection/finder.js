// 依系列與規格查找型號（對應 Python mvtk/selection/finder.py）
import { pyFormat } from "../core/py.js";
import DATA from "../data/catalog.js";
import { ITEMS, pyStr } from "./catalog.js";
import { productRoute } from "./workspace.js";

export const FAMILIES = DATA.families, FORMATS = DATA.formats, HEADINGS = DATA.headings;
export const DIRECTORY = { ...DATA.directory, VST: Object.fromEntries(Object.entries(DATA.vst_series).map(([k, v]) => [v.name, Number(k)])) };
const g = (x) => pyFormat(x, "g");

const invCache = new Map();
export function inventory(route) {
  if (invCache.has(route)) return invCache.get(route);
  const docs = FAMILIES[route] || [], out = {};
  for (const [model, v] of Object.entries(ITEMS)) {
    const doc = docs.find((d) => d in (v.also || {}));
    if (doc) out[model] = { ...v, doc, page: v.also[doc] };
    else if (route === "products" || productRoute(v) === route || (route === "readers" && v.kind === "檢查＋讀碼")) out[model] = v;
  }
  invCache.set(route, out);
  return out;
}

export function section(v) {
  if (v.section) return v.section;
  if (v.group === "線材") return v.doc === "SENTECH" ? "線材與配件" : v.kind === "網路" ? v.kind + "線" : "I/O 線";
  if (v.doc === "FQ2") return v.model.split("-")[1].slice(0, v.group === "讀碼器" ? 3 : 2) + " " + v.kind;
  if (v.doc === "FHV7") return v.mount === "C" ? "C 接口相機" : "自動對焦相機";
  return v.group === "光源" ? v.kind : v.group;
}

export function brief(v) {
  const k = section(v);
  if (v.doc === "VST") {
    if (v.group === "鏡頭配件") return v.kind + (v.thread ? " · " + v.thread : "");
    const fmt = v.fmt || "像圈待確認";
    if (v.zoom && v.zoom.length) return `${g(v.zoom[0])}–${g(v.zoom[1])}× · WD ${g(v.fixedwd)} · ${fmt}`;
    if (v.mag) return `${g(v.mag)}× · WD ${g(v.fixedwd)} · ${fmt}`;
    if (v.wdrange && v.wdrange.length) return v.focal ? `f ${g(v.focal)} · WD ${g(v.wdrange[0])}–${g(v.wdrange[1])} · ${fmt}` : `WD ${g(v.wdrange[0])}–${g(v.wdrange[1])} · ${fmt}`;
    if (v.focal) return `${g(v.focal)} mm · ${v.mount} · ${fmt}`;
    return v.series || k;
  }
  if (k === "主機") return `${v.ports} 埠 · ${v.kind}`;
  if (v.length) return `${g(v.length)} m · ${v.kind}`;
  if (v.x) return [String(v.x) + " px", v.color, v.io || v.bus || v.lamp].filter(Boolean).map(String).join(" · ");
  if (v.focal) return `${g(v.focal)} mm · ${k}`;
  if (v.mag) return `${g(v.mag)}× · ${v.kind}`;
  if (v.size) return `${pyStr(v, "size")} mm · ${k} · ${v.color}`;
  if (v.mp) return `${g(v.mp)} MP · ${v.color} · ${v.mount}`;
  return "kind" in v ? v.kind : k;
}

export function facet(v) {
  if (v.doc === "VST") return v.group === "鏡頭配件" ? v.kind : v.fmt || "";
  if (v.length) return `${g(v.length)} m`;
  if (v.ports) return String(v.ports) + " 埠";
  if (v.doc === "FQ2" && v.io) return v.io;
  return v.color || v.bus || "";
}

export function facetKey(x) {
  const head = x ? x.split(/\s+/)[0] : "";
  if (FORMATS.includes(x)) return [0, FORMATS.indexOf(x), x];
  if (x.startsWith("φ")) return [0, 100 + parseFloat(x.slice(1)), x];
  if (head.replace(/\./g, "") !== "" && /^\d+$/.test(head.replace(/\./g, ""))) return [1, parseFloat(head), x];
  return [2, 0, x];
}
