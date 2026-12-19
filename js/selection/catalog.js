// 公司型錄（資料由 tools/export_catalog.py 從 Python 版匯出；對應 mvtk/selection/catalog.py 的查詢函式）
import { pyFormat } from "../core/py.js";
import DATA from "../data/catalog.js";

export const ITEMS = DATA.items, DOCS = DATA.docs, TABLES = DATA.tables, NAMES = DATA.names, FQ_RANGES = DATA.fq_ranges;
export const VST = { series: DATA.vst_series, source: DATA.vst_source };
export const COLOR = { true: "彩色", false: "黑白" };
const RANGES = ["wdrange", "magrange", "zoom", "wf"];

/** Python str()：整數值 float 印成 X.0 */
export function pyStr(item, key, v = item[key]) {
  if (typeof v === "number" && Number.isInteger(v) && item._floats?.includes(key)) return `${v}.0`;
  if (typeof v === "boolean") return v ? "True" : "False";
  return String(v);
}
const g = (x) => pyFormat(x, "g");

function text(item, k, v) {
  if (RANGES.includes(k)) { const [a, b] = [...v].sort((x, y) => x - y); return a === b ? g(a) : `${g(a)}–${g(b)}`; }
  if (Array.isArray(v)) return v.map(String).join("、");
  if (typeof v === "number" && (!Number.isInteger(v) || item._floats?.includes(k))) return g(v);
  return pyStr(item, k, v);
}
export const specs = (item) => Object.fromEntries(Object.entries(item).filter(([k, v]) => k in NAMES && v != null).map(([k, v]) => [NAMES[k], text(item, k, v)]));
export const web = (doc) => Boolean(DOCS[doc].web);
export const link = (item) => (web(item.doc) ? DOCS[item.doc].web.replace("{}", item.page) : "");
export function cite(item) {
  if (web(item.doc)) return `${item.doc} 官網 · ${item.series || "產品頁 " + item.page}`;
  return `${item.doc} · PDF p.${item.page}` + (item.ref ? `、${item.ref}` : "");
}
export const sourceStatus = (doc) => DOCS[doc].status;
export const trusted = (doc) => web(doc) || sourceStatus(doc) === "版本相符";
